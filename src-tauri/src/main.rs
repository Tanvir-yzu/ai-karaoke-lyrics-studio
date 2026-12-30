#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod archive;
mod billing;
mod cloud;
mod jobs;
mod master;
mod media;
mod mix;
mod motion;
mod narration;
mod network;
mod publish_queue;
mod publisher;
mod recovery;
mod security;
mod social;
mod updates;
use rusqlite::{params, Connection};
use serde_json::{json, Value as V};
use std::{
    fs,
    path::{Path, PathBuf},
    process::Stdio,
    sync::Mutex,
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    process::Command,
};
use uuid::Uuid;
type R<T> = Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn id() -> String {
    Uuid::new_v4().to_string()
}
fn hash(input: impl AsRef<[u8]>) -> String {
    use sha2::{Digest, Sha256};
    format!("{:x}", Sha256::digest(input))
}
struct Studio {
    _ownership: Option<fs::File>,
    cloud_stop: tokio::sync::Notify,
    social_slot: tokio::sync::Mutex<()>,
    mix_slot: tokio::sync::Mutex<()>,
    cloud_slot: tokio::sync::Mutex<Option<cloud::TranslationRun>>,
    root: PathBuf,
    resources: PathBuf,
    db: Mutex<Connection>,
    render: tokio::sync::Mutex<Option<media::Render>>,
    cancel: Mutex<Option<tokio::sync::oneshot::Sender<()>>>,
    dropped: Mutex<Vec<PathBuf>>,
    warm: Mutex<Option<(String, tokio::process::Child)>>,
}
impl Studio {
    fn folder(&self, key: &str) -> R<PathBuf> {
        if key.len() != 64 || !key.bytes().all(|c| c.is_ascii_hexdigit()) {
            return Err("Invalid asset".into());
        }
        Ok(self.root.join("media").join(key))
    }
    fn binary(&self, name: &str) -> Command {
        let p = self.resources.join(format!("bin/{name}.exe"));
        let mut c = if p.exists() {
            Command::new(p)
        } else {
            Command::new(name)
        };
        c.kill_on_drop(true).creation_flags(0x08000000);
        c
    }
    fn record(&self, kind: &str, detail: &V) -> R<()> {
        self.db
            .lock()
            .map_err(err)?
            .execute(
                "INSERT INTO history(kind,detail) VALUES(?,?)",
                params![kind, detail.to_string()],
            )
            .map_err(err)?;
        Ok(())
    }
    fn cached(&self, key: &str) -> R<Option<V>> {
        use rusqlite::OptionalExtension;
        self.db
            .lock()
            .map_err(err)?
            .query_row("SELECT value FROM cache WHERE key=?", [key], |r| {
                r.get::<_, String>(0)
            })
            .optional()
            .map_err(err)?
            .map(|s| serde_json::from_str(&s).map_err(err))
            .transpose()
    }
    fn cache(&self, key: &str, value: &V) -> R<()> {
        self.db
            .lock()
            .map_err(err)?
            .execute(
                "INSERT OR REPLACE INTO cache VALUES(?,?)",
                params![key, value.to_string()],
            )
            .map_err(err)?;
        Ok(())
    }
}
fn migrate(db: &Connection) -> R<()> {
    let version: i64 = db
        .query_row("PRAGMA user_version", [], |r| r.get(0))
        .map_err(err)?;
    if version > 5 {
        return Err("Database requires a newer version".into());
    }
    db.execute_batch("PRAGMA journal_mode=WAL;PRAGMA foreign_keys=ON;")
        .map_err(err)?;
    if version < 1 {
        db.execute_batch(include_str!("../migrations/001.sql"))
            .map_err(err)?
    }
    if version < 2 {
        db.execute_batch(include_str!("../migrations/002.sql"))
            .map_err(err)?
    }
    if version < 3 {
        db.execute_batch(include_str!("../migrations/003.sql"))
            .map_err(err)?
    }
    if version < 4 {
        db.execute_batch(include_str!("../migrations/004.sql"))
            .map_err(err)?;
    }
    if version < 5 {
        db.execute_batch(include_str!("../migrations/005.sql"))
            .map_err(err)?;
    }
    updates::init(db)?;
    publish_queue::recover(db)?;
    social::init(db)?;
    jobs::recover(db)
}
#[tauri::command]
fn project(s: State<Studio>, action: String, data: V) -> R<V> {
    let _operation = crate::updates::operation()?;
    let mut db = s.db.lock().map_err(err)?;
    let key = data["id"].as_str().unwrap_or("");
    match action.as_str() {
        #[cfg(debug_assertions)]
        "motion_report" if smoke().is_some()=>{eprintln!("Motion test {data}");Ok(V::Null)}
        "mix_preview"|"mix_cleanup"=>recovery::mixes(&s,&db,data,action=="mix_cleanup"),
        "studio_status" => {
            let renders = db.query_row("SELECT count(*) FROM jobs WHERE kind IN ('render','motion_render') AND state IN ('queued','running','cancelling')", [], |r| r.get::<_,u64>(0)).map_err(err)?;
            Ok(json!({"free":updates::available(&s.root).ok(),"renders":renders}))
        }
        "cache_info" => db.query_row("SELECT count(*),COALESCE(sum(length(CAST(value AS BLOB))),0) FROM cache WHERE key!='policy-v1'",[],|r| Ok(json!({"count":r.get::<_,u64>(0)?,"bytes":r.get::<_,u64>(1)?}))).map_err(err),
        "clear_results" => {
            if rfd::MessageDialog::new().set_title("Clear cached AI results?").set_description("Removes cached responses including paid results. Saved project captions, models, media and budget settings are retained. Repeating cloud actions may incur charges.").set_buttons(rfd::MessageButtons::YesNo).show()!=rfd::MessageDialogResult::Yes{return Err("Cancelled".into())}
            Ok(json!(db.execute("DELETE FROM cache WHERE key!='policy-v1'",[]).map_err(err)?))
        }
        "list" | "history" | "revisions" => {
            let sql=match action.as_str(){"list"=>"SELECT json_object('id',id,'name',name,'updated',updated) FROM projects WHERE ? IS NOT NULL ORDER BY updated DESC,rowid DESC","history"=>"SELECT json_object('kind',kind,'detail',json(detail),'created',created) FROM history WHERE ? IS NOT NULL ORDER BY rowid DESC",_=>"SELECT data FROM revisions WHERE id=? ORDER BY rowid DESC LIMIT 10"};
            let mut stmt = db.prepare(sql).map_err(err)?;
            let values = stmt
                .query_map([key], |r| r.get::<_, String>(0))
                .map_err(err)?
                .map(|v| serde_json::from_str(&v.map_err(err)?).map_err(err))
                .collect::<R<Vec<V>>>()?;
            Ok(V::Array(values))
        }
        "open" => serde_json::from_str(
            &db.query_row("SELECT data FROM projects WHERE id=?", [key], |r| {
                r.get::<_, String>(0)
            })
            .map_err(err)?,
        )
        .map_err(err),
        "delete" => {
            db.execute("DELETE FROM projects WHERE id=?", [key])
                .map_err(err)?;
            Ok(V::Null)
        }
        "save" => {
            Uuid::parse_str(key).map_err(err)?;
            let name = data["name"].as_str().ok_or("Name missing")?;
            let raw = data.to_string();
            if raw.len() > 32_000_000 || data["version"] != 1 {
                return Err("Unsupported or oversized project".into());
            }
            let tx = db.transaction().map_err(err)?;
            tx.execute(
                "INSERT INTO revisions SELECT id,data FROM projects WHERE id=? AND data<>?",
                params![key, raw],
            )
            .map_err(err)?;
            tx.execute("DELETE FROM revisions WHERE id=? AND rowid NOT IN (SELECT rowid FROM revisions WHERE id=? ORDER BY rowid DESC LIMIT 10)",[key,key]).map_err(err)?;
            tx.execute("INSERT INTO projects VALUES(?,?,?,unixepoch()) ON CONFLICT(id) DO UPDATE SET name=excluded.name,data=excluded.data,updated=excluded.updated",params![key,name,raw]).map_err(err)?;
            tx.commit().map_err(err)?;
            Ok(V::Null)
        }
        _ => Err("Unknown project operation".into()),
    }
}
#[tauri::command]
fn cancel(s: State<Studio>) -> R<()> {
    let _operation = crate::updates::operation()?;
    s.cloud_stop.notify_waiters();
    if let Some(tx) = s.cancel.lock().map_err(err)?.take() {
        let _ = tx.send(());
    }
    Ok(())
}
#[tauri::command]
async fn worker(app: AppHandle, s: State<'_, Studio>, command: String, mut params: V) -> R<V> {
    let _operation = crate::updates::operation()?;
    if !matches!(
        command.as_str(),
        "provider"
            | "line"
            | "match"
            | "pinyin"
            | "transcribe"
            | "align"
            | "status"
            | "test_cuda"
            | "test_alignment_cuda"
            | "install"
            | "download"
            | "import_model"
            | "remove_model"
            | "verify_model"
            | "separate"
    ) {
        return Err("Unknown command".into());
    }
    params
        .as_object_mut()
        .ok_or("Invalid parameters")?
        .remove("audio");
    if matches!(command.as_str(), "transcribe" | "align" | "separate") {
        let dir = s.folder(params["asset"].as_str().ok_or("Choose audio")?)?;
        let src = if params["vocals"] == true {
            "vocals.wav"
        } else {
            "audio.wav"
        };
        let audio = dir.join(src);
        if !audio.exists() {
            return Err("Missing audio. Import again or disable vocal isolation.".into());
        }
        params["audio"] = json!(audio);
    }
    if command == "import_model" {
        for (key, title) in [
            ("source", "Select trusted CTranslate2 model folder"),
            ("destination", "Choose storage for the managed copy"),
        ] {
            let dir = rfd::AsyncFileDialog::new()
                .set_title(title)
                .pick_folder()
                .await
                .ok_or("Cancelled")?;
            params[key] = json!(dir.path());
        }
    }
    if command == "remove_model"
        && rfd::AsyncMessageDialog::new()
            .set_title("Remove imported model")
            .set_description(format!(
                "Delete the managed copy for {}? The original folder will be preserved.",
                params["model"]
            ))
            .set_buttons(rfd::MessageButtons::YesNo)
            .show()
            .await
            != rfd::MessageDialogResult::Yes
    {
        return Err("Cancelled".into());
    }
    let revision = params["model"]
        .as_str()
        .filter(|m| m.len() < 40 && m.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-'))
        .and_then(|m| {
            let folder = s.root.join("models");
            fs::read_to_string(folder.join(format!("{m}.local")))
                .or_else(|_| fs::read_to_string(folder.join(format!("{m}.revision"))))
                .ok()
        })
        .unwrap_or_default();
    let version = if command == "align" {
        "v4"
    } else if command == "transcribe" {
        "v5"
    } else {
        "v3"
    };
    let key = hash(format!("{version}/{command}/{revision}/{params}"));
    let cache = matches!(command.as_str(), "transcribe" | "align" | "pinyin");
    if cache {
        if let Some(result) = s.cached(&key)? {
            return Ok(result);
        }
    }
    let (tx, rx) = tokio::sync::oneshot::channel();
    {
        let mut active = s.cancel.lock().map_err(err)?;
        if active.is_some() {
            return Err("Worker busy".into());
        }
        *active = Some(tx);
    }
    let run = async {
        let dev = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap();
        let py = if cfg!(debug_assertions) {
            dev.join("venv/Scripts/python.exe")
        } else {
            s.resources.join("python/python.exe")
        };
        let script = if cfg!(debug_assertions) {
            dev.join("ai-engine/worker.py")
        } else {
            s.resources.join("engine/worker.py")
        };
        let job = id();
        let payload = json!({"version":1,"id":job,"job":job,"command":command,"params":params});
        let mut c = Command::new(py);
        for key in [
            "OPENAI_API_KEY",
            "GEMINI_API_KEY",
            "GOOGLE_API_KEY",
            "DEEPSEEK_API_KEY",
            "HF_TOKEN",
        ] {
            c.env_remove(key);
        }
        c.env("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")
            .env("HF_HUB_DISABLE_TELEMETRY", "1")
            .env("DO_NOT_TRACK", "1")
            .creation_flags(0x08000000)
            .kill_on_drop(true)
            .args(["-I", "-X", "utf8"])
            .arg(script)
            .env("STUDIO_DATA", &s.root)
            .env(
                "PATH",
                std::env::join_paths(std::iter::once(s.resources.join("bin")).chain(
                    std::env::split_paths(&std::env::var_os("PATH").unwrap_or_default()),
                ))
                .map_err(err)?,
            )
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit());
        // Retain only a successful local transcription. Dropping a checked-out
        // child on cancellation or protocol error terminates it via kill_on_drop.
        let reuse = command == "transcribe" && params["reuse"] == true;
        if reuse {
            c.arg("--reuse");
        }
        let warm = s.warm.lock().map_err(err)?.take();
        let mut child = match warm {
            Some((_, mut child)) if reuse => {
                if child.try_wait().map_err(err)?.is_none() {
                    child
                } else {
                    c.spawn().map_err(err)?
                }
            }
            _ => c
                .spawn()
                .map_err(|e| format!("Python runtime unavailable. Run setup. {e}"))?,
        };
        child
            .stdin
            .as_mut()
            .unwrap()
            .write_all(format!("{payload}\n").as_bytes())
            .await
            .map_err(err)?;
        let mut reader = BufReader::new(child.stdout.take().unwrap()).lines();
        while let Some(line) = reader.next_line().await.map_err(err)? {
            let msg: V = serde_json::from_str(&line).map_err(err)?;
            if msg["version"] != 1 || msg["id"] != job {
                return Err("Invalid worker protocol".into());
            }
            if let Some(e) = msg.get("error") {
                return Err(format!("{}: {}", e["kind"], e["message"]));
            }
            if let Some(result) = msg.get("result") {
                if cache {
                    s.cache(&key, result)?
                }
                if reuse {
                    child.stdout = Some(reader.into_inner().into_inner());
                    *s.warm.lock().map_err(err)? = Some((job.clone(), child));
                    let handle = app.clone();
                    tauri::async_runtime::spawn(async move {
                        tokio::time::sleep(Duration::from_secs(90)).await;
                        let state = handle.state::<Studio>();
                        if let Ok(mut slot) = state.warm.lock() {
                            if slot.as_ref().is_some_and(|(key, _)| key == &job) {
                                slot.take();
                            }
                        };
                    });
                }
                return Ok(result.clone());
            }
            app.emit("progress", &msg["progress"]).map_err(err)?;
        }
        Err(format!(
            "AI worker stopped ({})",
            child.wait().await.map_err(err)?
        ))
    };
    let result = tokio::select! {r=run=>r,_=rx=>Err("Cancelled".into()),_=tokio::time::sleep(Duration::from_secs(7200))=>Err("Worker timed out".into())};
    s.cancel.lock().map_err(err)?.take();
    result
}
#[tauri::command]
async fn save_thumbnail(data: String) -> R<bool> {
    use base64::Engine;
    use std::io::Write;
    let _operation = crate::updates::operation()?;
    if data.len() > 8_000_000 {
        return Err("Thumbnail too large".into());
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data)
        .map_err(err)?;
    if !bytes.starts_with(&[255, 216, 255]) || !bytes.ends_with(&[255, 217]) {
        return Err("Expected JPEG".into());
    }
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_file_name("thumbnail.jpg")
        .add_filter("JPEG", &["jpg"])
        .save_file()
        .await
    else {
        return Ok(false);
    };
    fs::OpenOptions::new()
        .create_new(true)
        .write(true)
        .open(file.path().with_extension("jpg"))
        .map_err(err)?
        .write_all(&bytes)
        .map_err(err)?;
    Ok(true)
}
#[tauri::command]
async fn write_lyrics(ext: String, content: String) -> R<()> {
    let _operation = crate::updates::operation()?;
    if !["lrc", "txt", "ass", "json", "csv", "srt"].contains(&ext.as_str())
        || content.len() > 32000000
    {
        return Err("Invalid subtitles".into());
    }
    if let Some(file) = rfd::AsyncFileDialog::new()
        .set_file_name(format!("lyrics.{ext}"))
        .add_filter("Subtitles", &[&ext])
        .save_file()
        .await
    {
        let mut path = file.path().to_owned();
        path.set_extension(ext);
        use std::io::Write;
        fs::OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(path)
            .map_err(err)?
            .write_all(content.as_bytes())
            .map_err(err)?;
    }
    Ok(())
}
fn smoke() -> Option<PathBuf> {
    #[cfg(debug_assertions)]
    if std::env::var("STUDIO_SMOKE").as_deref() == Ok("1") {
        return Some(
            Path::new(env!("CARGO_MANIFEST_DIR"))
                .parent()
                .unwrap()
                .join(".local"),
        );
    }
    None
}
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let root = app.path().app_local_data_dir()?;
            fs::create_dir_all(root.join("media"))?;
            let ownership = if smoke().is_none() {
                let lock = fs::File::options()
                    .create(true)
                    .truncate(false)
                    .write(true)
                    .read(true)
                    .open(root.join("studio.lock"))?;
                lock.try_lock().map_err(|_| {
                    std::io::Error::other(
                        "Studio already owns this workspace. Close the other window first.",
                    )
                })?;
                Some(lock)
            } else {
                None
            };
            let db = if smoke().is_some() {
                Connection::open_in_memory()?
            } else {
                Connection::open(root.join("studio.sqlite"))?
            };
            migrate(&db).map_err(std::io::Error::other)?;
            app.manage(Studio {
                _ownership: ownership,
                root,
                cloud_stop: Default::default(),
                social_slot: Default::default(),
                mix_slot: Default::default(),
                cloud_slot: Default::default(),
                resources: app.path().resource_dir()?,
                db: Mutex::new(db),
                render: Default::default(),
                cancel: Default::default(),
                dropped: Default::default(),
                warm: Default::default(),
            });
            publisher::start(app.handle().clone());
            Ok(())
        })
        .on_page_load(|w, p| {
            #[cfg(debug_assertions)]
            if smoke().is_some() && p.event() == tauri::webview::PageLoadEvent::Finished {
                let test = if std::env::var("STUDIO_MOTION").as_deref() == Ok("1") {
                    "motion-native"
                } else if std::env::var("STUDIO_SONG").as_deref() == Ok("1") {
                    "song-native"
                } else {
                    "native"
                };
                let mode = if std::env::var("STUDIO_MULTILINGUAL").as_deref() == Ok("1") {
                    if std::env::var("STUDIO_PREVIEW").as_deref() == Ok("1") {
                        "location.hash='review';"
                    } else {
                        "location.hash='multilingual';"
                    }
                } else {
                    ""
                };
                w.eval(format!(
                    "{mode}import('/tests/{test}.ts').catch(e=>document.body.innerText=String(e))"
                ))
                .expect("smoke");
            }
            let _ = (w, p);
        })
        .on_window_event(|w, e| {
            if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = e {
                if let Ok(mut d) = w.state::<Studio>().dropped.lock() {
                    *d = paths.clone();
                    let _ = w.emit("files", ());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            publisher::publisher,
            security::software_security,
            updates::application_update,
            write_lyrics,
            save_thumbnail,
            project,
            worker,
            cancel,
            motion::motion_voice,
            narration::realtime_voice,
            motion::motion_runtime,
            motion::hyperframes,
            media::import_media,
            media::import_audio,
            media::export_audio,
            social::social,
            mix::mix,
            media::begin,
            media::frame,
            media::finish,
            media::encoders,
            media::levels,
            jobs::job,
            archive::archive,
            billing::budget,
            cloud::translation_run,
            cloud::gateway
        ])
        .run(tauri::generate_context!())
        .expect("Cannot launch studio")
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn migration() {
        let db = Connection::open_in_memory().unwrap();
        migrate(&db).unwrap();
        migrate(&db).unwrap();
        assert_eq!(
            db.query_row("PRAGMA user_version", [], |r| r.get::<_, i32>(0))
                .unwrap(),
            5
        )
    }
}
