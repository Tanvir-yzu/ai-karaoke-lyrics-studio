use super::*;
use windows::{
    core::HSTRING,
    Data::Xml::Dom::XmlDocument,
    Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX},
    UI::Notifications::{ToastNotification, ToastNotificationManager},
};

pub(super) struct Entry {
    pub key: String,
    actor: Option<String>,
    pub stop: Option<tokio::sync::oneshot::Sender<()>>,
}
pub(super) static ACTIVE: Mutex<Vec<Entry>> = Mutex::new(Vec::new());
pub(super) struct Lease(String);
impl Drop for Lease {
    fn drop(&mut self) {
        if let Ok(mut active) = ACTIVE.lock() {
            active.retain(|x| x.key != self.0)
        }
    }
}
pub(super) fn limit(conn: &Connection) -> R<i64> {
    conn.query_row("SELECT workers FROM publisher_settings", [], |r| r.get(0))
        .map_err(err)
}
fn capacity(requested: i64) -> usize {
    let cores = std::thread::available_parallelism().map_or(1, usize::from);
    let mut mem = MEMORYSTATUSEX {
        dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };
    // SAFETY: initialized structure with the required size and unique writable pointer.
    if unsafe { GlobalMemoryStatusEx(&mut mem) }.is_err() {
        return 1;
    }
    (requested.clamp(1, 4) as usize)
        .min((cores / 2).max(1))
        .min(((mem.ullAvailPhys >> 30) as usize).max(1))
}
pub(super) fn reserve(
    s: &Studio,
    key: &str,
    worker: bool,
) -> R<(Lease, tokio::sync::oneshot::Receiver<()>)> {
    let mut entries = ACTIVE.lock().map_err(err)?;
    if entries.iter().any(|x| x.key == key) {
        return Err("This job is busy".into());
    }
    let actor = if worker {
        let conn = db(s)?;
        let j = q::job(&conn, key)?;
        let dest = format!(
            "{}-{}",
            j["platform"],
            if j["actor"] == "" {
                &j["account"]
            } else {
                &j["actor"]
            }
        );
        if entries.iter().filter(|x| x.actor.is_some()).count() >= capacity(limit(&conn)?)
            || entries.iter().any(|x| x.actor.as_ref() == Some(&dest))
        {
            return Err("Destination or worker busy. Try again shortly.".into());
        }
        Some(dest)
    } else {
        None
    };
    let (tx, rx) = tokio::sync::oneshot::channel();
    entries.push(Entry {
        key: key.into(),
        actor,
        stop: Some(tx),
    });
    Ok((Lease(key.into()), rx))
}

pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(4)).await;
            let studio = app.state::<Studio>();
            let Ok(V::Array(rows)) = db(&studio).and_then(|conn| q::pending(&conn)) else {
                continue;
            };
            for row in rows {
                let Some(key) = row["id"].as_str() else {
                    continue;
                };
                let Ok((lease, rx)) = reserve(&studio, key, true) else {
                    continue;
                };
                let handle = app.clone();
                tauri::async_runtime::spawn(async move {
                    let _lease = lease;
                    let Ok(_operation) = crate::updates::operation() else {
                        return;
                    };
                    let s = handle.state::<Studio>();
                    if let Err(e) = execute(&s, &handle, "drain", &row, rx).await {
                        // A failed preflight must not loop, including missing/changed files.
                        if let Ok(conn) = db(&s) {
                            let key = row["id"].as_str().unwrap();
                            if q::job(&conn, key).is_ok_and(|j| {
                                j["state"] == "Queued"
                                    && j["progress"]["approved"] == true
                                    && j["paused"] == 0
                            }) {
                                let _ = q::transition(&conn, key, "Failed", &e);
                                let _ = handle.emit("publisher-notice", e);
                            }
                        }
                    }
                });
            }
        }
    });
}

pub(super) fn watch(app: AppHandle, key: String, pid: u32) -> R<()> {
    use windows::Win32::{
        Foundation::CloseHandle,
        System::Threading::{OpenProcess, WaitForSingleObject, INFINITE, PROCESS_ACCESS_RIGHTS},
    };
    db(&app.state::<Studio>())?
        .execute(
            "UPDATE publish_jobs SET progress=json_set(progress,'$.watch',?) WHERE id=?",
            params![pid, key],
        )
        .map_err(err)?;
    std::thread::spawn(move || {
        // SAFETY: request synchronization only and close the owned handle exactly once.
        unsafe {
            if let Ok(handle) = OpenProcess(PROCESS_ACCESS_RIGHTS(0x00100000), false, pid) {
                WaitForSingleObject(handle, INFINITE);
                let _ = CloseHandle(handle);
            }
        }
        let s = app.state::<Studio>();
        if let Ok(conn) = db(&s) {
            if q::browser_exit(&conn, &key, pid).unwrap_or(false) {
                let _ = app.emit(
                    "publisher-notice",
                    "Browser closed or handed off. Check the site before continuing.",
                );
            }
        };
    });
    Ok(())
}

pub(super) fn toast(message: &str) -> R<V> {
    let text: String = message.chars().take(240).collect();
    let xml = XmlDocument::new().map_err(err)?;
    xml.LoadXml(&HSTRING::from(format!(r#"<toast><visual><binding template="ToastGeneric"><text>KaraFlow</text><text>{}</text></binding></visual></toast>"#,text.replace('&',"&amp;").replace('<',"&lt;").replace('>',"&gt;")))).map_err(err)?;
    let toast = ToastNotification::CreateToastNotification(&xml).map_err(err)?;
    ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from("studio.karaoke.lyrics"))
        .map_err(err)?
        .Show(&toast)
        .map_err(err)?;
    Ok(V::Null)
}
