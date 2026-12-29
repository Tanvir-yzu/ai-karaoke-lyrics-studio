use super::*;
use tauri_plugin_updater::{Update, UpdaterExt};
use tokio::sync::{RwLock, RwLockReadGuard};

const VERSION: &str = env!("CARGO_PKG_VERSION");
const BLOCKED: &str = "Waiting for Active Jobs";
static OPERATIONS: RwLock<()> = RwLock::const_new(());
static UPDATE: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
static STOP: Mutex<Option<tokio::sync::oneshot::Sender<()>>> = Mutex::new(None);

pub fn operation() -> R<RwLockReadGuard<'static, ()>> {
    OPERATIONS
        .try_read()
        .map_err(|_| "Update installation in progress".into())
}
pub fn init(db: &Connection) -> R<()> {
    db.execute_batch(
        "CREATE TABLE IF NOT EXISTS update_history(
        id INTEGER PRIMARY KEY,previous TEXT,target TEXT,installed TEXT,notes TEXT,
        state TEXT,error TEXT,created INTEGER DEFAULT(unixepoch()));",
    )
    .map_err(err)?;
    reconcile(db, VERSION)
}
fn reconcile(db: &Connection, current: &str) -> R<()> {
    db.execute("UPDATE update_history SET state=CASE WHEN target=?1 THEN 'Updated' ELSE 'Installation Failed' END,
        installed=?1,created=unixepoch(),error=CASE WHEN target=?1 THEN '' ELSE 'Expected version did not start. Check installed version before retry.' END
        WHERE state IN ('Installing','Restart Required')",[current]).map_err(err)?;
    Ok(())
}
fn record(db: &Connection, raw: &V, state: &str, error: &str) -> R<()> {
    db.execute(
        "INSERT INTO update_history(previous,target,notes,state,error) VALUES(?,?,?,?,?)",
        params![
            VERSION,
            raw["version"].as_str().unwrap_or(""),
            raw["notes"]
                .as_str()
                .unwrap_or("")
                .chars()
                .take(12000)
                .collect::<String>(),
            state,
            error
        ],
    )
    .map_err(err)?;
    Ok(())
}
fn ensure_idle(db: &Connection) -> R<()> {
    let active:bool=db.query_row("SELECT EXISTS(SELECT 1 FROM jobs WHERE state IN ('queued','running','waiting','cancelling')) OR EXISTS(SELECT 1 FROM publish_jobs WHERE state IN ('Preparing Upload','Uploading','Upload Stalled','Waiting for Network','Publishing','Validating Media'))",[],|r|r.get(0)).map_err(err)?;
    if active {
        return Err(BLOCKED.into());
    }
    Ok(())
}
pub(crate) fn available(path: &Path) -> R<u64> {
    use windows::{core::HSTRING, Win32::Storage::FileSystem::GetDiskFreeSpaceExW};
    let mut free = 0;
    // SAFETY: path and writable counter live for the entire call.
    unsafe {
        GetDiskFreeSpaceExW(
            &HSTRING::from(path.as_os_str()),
            Some(&mut free),
            None,
            None,
        )
    }
    .map_err(err)?;
    Ok(free)
}
fn prerelease(v: &semver::Version) -> bool {
    matches!(v.pre.as_str().split_once('.'),Some(("beta"|"rc", n)) if n.parse::<u16>().is_ok())
}
fn allowed(raw: &V, beta: bool) -> bool {
    let Some(version) = raw["version"].as_str() else {
        return false;
    };
    let Some(url) = raw["platforms"]["windows-x86_64"]["url"].as_str() else {
        return false;
    };
    security::allowed_release(version,url) || (beta && semver::Version::parse(version).is_ok_and(|v|prerelease(&v) && v.build.is_empty() && v>semver::Version::parse(VERSION).unwrap()) &&
        url==format!("https://github.com/Tanvir-yzu/ai-karaoke-lyrics-studio/releases/download/v{version}/KaraFlow_{version}_x64-setup.exe"))
}
async fn beta_check(app: &AppHandle) -> R<V> {
    let url =
        "https://api.github.com/repos/Tanvir-yzu/ai-karaoke-lyrics-studio/releases?per_page=30";
    let releases = network::client(url, false)
        .await?
        .get(url)
        .header("User-Agent", "KaraFlow-AI")
        .send()
        .await
        .map_err(err)?
        .error_for_status()
        .map_err(err)?
        .json::<Vec<V>>()
        .await
        .map_err(err)?;
    let newest = releases
        .iter()
        .filter(|r| r["draft"] == false)
        .filter_map(|r| {
            let tag = r["tag_name"].as_str()?.strip_prefix('v')?;
            let version = semver::Version::parse(tag).ok()?;
            if !version.build.is_empty()
                || !(prerelease(&version) || version.pre.is_empty() && r["prerelease"] == false)
            {
                return None;
            }
            Some(version)
        })
        .max();
    let Some(v) = newest.filter(|v| v > &semver::Version::parse(VERSION).unwrap()) else {
        return Ok(V::Null);
    };
    let endpoint = format!(
        "https://github.com/Tanvir-yzu/ai-karaoke-lyrics-studio/releases/download/v{v}/latest.json"
    );
    let updater = app
        .updater_builder()
        .endpoints(vec![endpoint.parse().map_err(err)?])
        .map_err(err)?
        .timeout(Duration::from_secs(35))
        .configure_client(|c| c.https_only(true))
        .build()
        .map_err(err)?;
    let update = updater
        .check()
        .await
        .map_err(err)?
        .ok_or("Invalid channel release")?;
    if update.version != v.to_string() || !allowed(&update.raw_json, true) {
        return Err("Invalid beta manifest".into());
    }
    Ok(update.raw_json)
}
fn candidate(app: &AppHandle, raw: &V) -> R<Update> {
    let update = app
        .updater_builder()
        .configure_client(|c| c.https_only(true))
        .restart_after_install(true)
        .build()
        .map_err(err)?
        .restore_update(raw.clone())
        .map_err(|_| "Invalid update manifest")?
        .ok_or("Release is not newer")?;
    if !allowed(raw, true)
        || update.signature.is_empty()
        || raw["platforms"]["windows-x86_64"]["signature"] != update.signature
        || raw["version"] != update.version
        || raw["platforms"]["windows-x86_64"]["url"] != update.download_url.as_str()
    {
        return Err("Unexpected update version, platform or URL".into());
    }
    Ok(update)
}
fn phase(app: &AppHandle, state: &str) {
    let _ = app.emit("update-phase", state);
}
async fn download(app: &AppHandle, update: &Update) -> R<Vec<u8>> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    *STOP.lock().map_err(err)? = Some(tx);
    let mut received = 0u64;
    let mut last = std::time::Instant::now();
    let task = update.download(
        |n, total| {
            received += n as u64;
            if last.elapsed().as_millis() > 200 || total == Some(received) {
                let _ = app.emit(
                    "update-progress",
                    json!({"received":received,"total":total}),
                );
                last = std::time::Instant::now();
            }
        },
        || phase(app, "Verifying"),
    );
    let result = tokio::select! {
        r=task=>r.map_err(|e|{
            let reason=e.to_string().to_ascii_lowercase();
            if ["signature","minisign","public key","signed version","base64"].iter().any(|s|reason.contains(s)){
                "Verification Failed".to_string()
            }else{"Download Failed. Check network and release assets, then retry.".to_string()}
        }),
        _=rx=>Err("Download cancelled".into())
    };
    STOP.lock().map_err(err)?.take();
    result
}
async fn check_windows(path: &Path) -> R<()> {
    if option_env!("KF_BUILD_MODE") == Some("Production")
        && !security::trusted(&security::signature(path).await?)
    {
        return Err("Verification Failed. Windows publisher check failed.".into());
    }
    Ok(())
}
fn db(s: &Studio) -> R<std::sync::MutexGuard<'_, Connection>> {
    s.db.lock().map_err(err)
}
async fn run(s: &Studio, app: &AppHandle, action: &str, raw: &V) -> R<V> {
    let update = candidate(app, raw)?;
    let folder = s.root.join("updates");
    fs::create_dir_all(&folder).map_err(err)?;
    let path = folder.join("candidate.exe");
    if action == "download" {
        let size = raw["size"].as_u64().unwrap_or(512 * 1024 * 1024);
        if size > 2_000_000_000 || available(&folder)? < size + 512 * 1024 * 1024 {
            return Err("Insufficient disk space or unsupported package size".into());
        }
        let data = download(app, &update).await?;
        let temp = tempfile::Builder::new()
            .suffix(".exe")
            .tempfile_in(&folder)
            .map_err(err)?;
        std::io::Write::write_all(&mut temp.as_file(), &data).map_err(err)?;
        temp.as_file().sync_all().map_err(err)?;
        check_windows(temp.path()).await?;
        temp.persist(&path).map_err(err)?;
        fs::write(folder.join("manifest.json"), raw.to_string()).map_err(err)?;
        record(&*db(s)?, raw, "Ready to Install", "")?;
        return Ok(V::Null);
    }
    if !matches!(action, "install" | "cached") {
        return Err("Unknown update operation".into());
    }
    if fs::metadata(&path).map_err(err)?.len() > 2_000_000_000 {
        return Err("Invalid update size".into());
    }
    let bytes = fs::read(&path).map_err(err)?;
    update.verify(&bytes).map_err(|_| "Verification Failed")?;
    check_windows(&path).await?;
    if action == "cached" {
        return Ok(raw.clone());
    }
    if available(&std::env::temp_dir())? < bytes.len() as u64 + 256 * 1024 * 1024
        || available(&s.resources)? < 2 * 1024 * 1024 * 1024
    {
        return Err("Insufficient disk space for installation".into());
    }
    let _exclusive = OPERATIONS.try_write().map_err(|_| BLOCKED)?;
    if s.render.try_lock().map_err(|_| BLOCKED)?.is_some()
        || s.cancel.lock().map_err(err)?.is_some()
    {
        return Err(BLOCKED.into());
    }
    {
        let conn = db(s)?;
        ensure_idle(&conn)?;
        record(&conn, raw, "Installing", "")?;
        let busy: i64 = conn
            .query_row("PRAGMA wal_checkpoint(FULL)", [], |r| r.get(0))
            .map_err(err)?;
        if busy != 0 {
            return Err("SQLite checkpoint busy".into());
        }
    }
    phase(app, "Installing");
    db(s)?
        .execute(
            "UPDATE update_history SET state='Restart Required' WHERE state='Installing'",
            [],
        )
        .map_err(err)?;
    update
        .install(bytes)
        .map_err(|_| "Installation Failed. Installer launch failed.")?;
    Ok(V::Null)
}
#[tauri::command]
pub async fn application_update(
    s: State<'_, Studio>,
    app: AppHandle,
    action: String,
    data: V,
) -> R<V> {
    match action.as_str(){
        "cancel"=>{if let Some(tx)=STOP.lock().map_err(err)?.take(){let _=tx.send(());}return Ok(V::Null)},
        "history"=>return publish_queue::list(&*db(&s)?,"SELECT json_object('previous',previous,'target',target,'installed',installed,'notes',notes,'state',state,'error',error,'date',created) FROM update_history ORDER BY id DESC LIMIT 100"),
        _=>{}
    }
    let _guard = UPDATE
        .try_lock()
        .map_err(|_| "Another update is in progress")?;
    if action == "beta" {
        return beta_check(&app).await;
    }
    let beta = data["beta"] == true;
    let raw = if action == "cached" {
        let file = s.root.join("updates/manifest.json");
        if !file.exists() {
            return Ok(V::Null);
        }
        let value: V = serde_json::from_slice(&fs::read(file).map_err(err)?).map_err(err)?;
        if !allowed(&value, beta) || candidate(&app, &value).is_err() {
            return Ok(V::Null);
        }
        value
    } else {
        data["manifest"].clone()
    };
    if !allowed(&raw, beta) {
        return Err("Invalid manifest or update channel".into());
    }
    if action == "install" {
        candidate(&app, &raw)?;
        if rfd::AsyncMessageDialog::new()
            .set_title("KaraFlow AI")
            .set_description(format!(
                "Install {} and restart? Your current project has been saved.",
                raw["version"].as_str().unwrap_or_default()
            ))
            .set_buttons(rfd::MessageButtons::YesNo)
            .show()
            .await
            != rfd::MessageDialogResult::Yes
        {
            return Err("Installation cancelled".into());
        }
    }
    let result = run(&s, &app, &action, &raw).await;
    if let Err(e) = &result {
        let conn = db(&s)?;
        let state = if e == BLOCKED {
            BLOCKED
        } else if e.contains("Verification Failed") {
            "Verification Failed"
        } else if action == "install" {
            "Installation Failed"
        } else {
            "Download Failed"
        };
        if action == "install" {
            conn.execute(
                "DELETE FROM update_history WHERE state IN ('Installing','Restart Required') AND target=?",
                [raw["version"].as_str()],
            )
            .map_err(err)?;
        }
        record(&conn, &raw, state, e)?;
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn startup_requires_exact_version_and_preserves_projects() {
        let db = Connection::open_in_memory().unwrap();
        migrate(&db).unwrap();
        db.execute("INSERT INTO projects VALUES ('project','Demo','{}',1)", [])
            .unwrap();
        record(&db, &json!({"version":"9.1.0"}), "Installing", "").unwrap();
        record(&db, &json!({"version":"9.0.0"}), "Installing", "").unwrap();
        reconcile(&db, "9.1.0").unwrap();
        for (target, result) in [("9.1.0", "Updated"), ("9.0.0", "Installation Failed")] {
            let state: String = db
                .query_row(
                    "SELECT state FROM update_history WHERE target=?",
                    [target],
                    |r| r.get(0),
                )
                .unwrap();
            assert_eq!(state, result)
        }
        assert_eq!(
            db.query_row("SELECT name FROM projects", [], |r| r.get::<_, String>(0))
                .unwrap(),
            "Demo"
        );
    }
    #[test]
    fn running_jobs_defer_install() {
        let db = Connection::open_in_memory().unwrap();
        migrate(&db).unwrap();
        ensure_idle(&db).unwrap();
        db.execute(
            "INSERT INTO jobs(id,project,kind,state) VALUES('j','p','render','running')",
            [],
        )
        .unwrap();
        assert!(ensure_idle(&db).is_err());
    }
    #[test]
    fn lock_excludes_new_writes_and_duplicate_updates() {
        let lock = RwLock::new(());
        let read = lock.try_read().unwrap();
        assert!(lock.try_write().is_err());
        drop(read);
        let _w = lock.try_write().unwrap();
        assert!(lock.try_read().is_err());
        assert!(lock.try_write().is_err());
    }
}
