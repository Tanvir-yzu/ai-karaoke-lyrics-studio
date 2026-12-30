use super::*;
use publish_queue::{self as q, field, uuid};
use sha2::{Digest, Sha256};
static SLOT: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
mod background;
pub use background::start;
use background::{reserve, ACTIVE};
fn db(s: &Studio) -> R<std::sync::MutexGuard<'_, Connection>> {
    s.db.lock().map_err(err)
}
async fn approve(message: String) -> R<()> {
    if rfd::AsyncMessageDialog::new()
        .set_title("KaraFlow • Review required")
        .set_description(&message)
        .set_buttons(rfd::MessageButtons::YesNo)
        .show()
        .await
        == rfd::MessageDialogResult::Yes
    {
        Ok(())
    } else {
        Err("Approval declined".into())
    }
}
async fn digest(path: PathBuf) -> R<String> {
    tokio::task::spawn_blocking(move || {
        let mut f = fs::File::open(path).map_err(err)?;
        if !f.metadata().map_err(err)?.is_file() {
            return Err("Expected regular file".into());
        }
        let mut h = Sha256::new();
        std::io::copy(&mut f, &mut h).map_err(err)?;
        Ok(format!("{:x}", h.finalize()))
    })
    .await
    .map_err(err)?
}
fn clip(s: &Studio, key: &str) -> R<V> {
    let raw = db(s)?
        .query_row(
            "SELECT info FROM publish_media WHERE id=?",
            [key],
            q::json_row,
        )
        .map_err(err)?;
    serde_json::from_str(&raw).map_err(err)
}
async fn register(s: &Studio, app: &AppHandle, path: PathBuf) -> R<V> {
    if !path
        .extension()
        .is_some_and(|x| x.eq_ignore_ascii_case("mp4"))
    {
        return Err("Select an MP4 file".into());
    }
    let probe = media::probe(s, &path).await?;
    let streams = probe["streams"].as_array().ok_or("Invalid file")?;
    let video = streams
        .iter()
        .find(|x| x["codec_type"] == "video")
        .ok_or("Missing video")?;
    let audio = streams
        .iter()
        .find(|x| x["codec_type"] == "audio")
        .ok_or("Missing audio")?;
    let seconds = field(&probe["format"], "duration")?
        .parse::<f64>()
        .map_err(err)?;
    if !(0.01..=43200.).contains(&seconds)
        || !field(&probe["format"], "format_name")?.contains("mp4")
    {
        return Err("Invalid MP4 or duration".into());
    }
    let hash = digest(path.clone()).await?;
    let folder = s.folder(&hash)?;
    fs::create_dir_all(&folder).map_err(err)?;
    let thumb = folder.join("publisher.jpg");
    if !s
        .binary("ffmpeg")
        .args(["-v", "error", "-y", "-protocol_whitelist", "file", "-i"])
        .arg(&path)
        .args(["-frames:v", "1", "-vf", "scale=480:-2"])
        .arg(&thumb)
        .status()
        .await
        .map_err(err)?
        .success()
    {
        return Err("Cannot decode preview".into());
    }
    let mut info = json!({"id":id(),"path":path,"bytes":path.metadata().map_err(err)?.len(),"thumb":thumb,"digest":hash,"seconds":seconds,"width":video["width"],"height":video["height"],"video":video["codec_name"],"audio":audio["codec_name"],"fps":video["avg_frame_rate"]});
    app.asset_protocol_scope().allow_file(&path).map_err(err)?;
    info["id"]=json!(db(s)?.query_row("INSERT INTO publish_media(id,path,digest,info) VALUES(?,?,?,?) ON CONFLICT(path,digest) DO UPDATE SET info=json_set(excluded.info,'$.id',publish_media.id) RETURNING id",params![info["id"].as_str(),path.to_str(),hash,info.to_string()],q::json_row).map_err(err)?);
    Ok(info)
}
fn progress(s: &Studio, key: &str, p: &V) -> R<()> {
    let db = db(s)?;
    q::update(&db, key, field(p, "stage")?, "", p)
}
async fn rpc(s: &Studio, app: &AppHandle, method: &str, p: V) -> R<V> {
    let base = if cfg!(debug_assertions) {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../.local/resources")
    } else {
        s.resources.clone()
    };
    let script = if cfg!(debug_assertions) {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../ai-engine/publisher.py")
    } else {
        base.join("engine/publisher.py")
    };
    let root = s.root.join("publisher");
    fs::create_dir_all(&root).map_err(err)?;
    let mut cmd = Command::new(base.join("python/python.exe"));
    cmd.env_clear()
        .env("KARAFLOW_PUBLISH", &root)
        .current_dir(&root);
    for k in [
        "SystemRoot",
        "WINDIR",
        "USERPROFILE",
        "APPDATA",
        "LOCALAPPDATA",
        "PROGRAMFILES",
        "PROGRAMFILES(X86)",
        "TEMP",
        "TMP",
        "ProgramW6432",
        "COMSPEC",
    ] {
        if let Some(v) = std::env::var_os(k) {
            cmd.env(k, v);
        }
    }
    cmd.env(
        "PATH",
        PathBuf::from(std::env::var_os("SystemRoot").unwrap_or_default()).join("System32"),
    );
    let mut child = cmd
        .args(["-I", "-B", "-X", "utf8"])
        .arg(script)
        .creation_flags(0x08000000)
        .kill_on_drop(true)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(err)?;
    let key = p["job"]["id"].as_str().unwrap_or("");
    let ticket = id();
    child
        .stdin
        .take()
        .unwrap()
        .write_all(
            json!({"jsonrpc":"2.0","id":ticket,"method":method,"params":p})
                .to_string()
                .as_bytes(),
        )
        .await
        .map_err(err)?;
    let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
    loop {
        let line = match tokio::time::timeout(
            Duration::from_secs(p["warning"].as_u64().unwrap_or(90).clamp(10, 3600)),
            lines.next_line(),
        )
        .await
        {
            Ok(r) => r
                .map_err(err)?
                .ok_or("Publishing worker stopped. Check dependencies.")?,
            Err(_) => {
                if method == "upload" && q::job(&*db(s)?, key)?["state"] == "Uploading" {
                    let _ = app.emit("publisher-notice", "Upload stalled. Waiting for server.");
                    q::transition(
                        &*db(s)?,
                        key,
                        "Upload Stalled",
                        "No recent progress report. Waiting for server.",
                    )?;
                }
                continue;
            }
        };
        let v: V = serde_json::from_str(&line).map_err(err)?;
        if v["id"] != ticket || v["jsonrpc"] != "2.0" {
            return Err("Invalid worker response".into());
        }
        if let Some(msg) = v["error"]["message"].as_str() {
            return Err(msg.to_string());
        }
        if let Some(result) = v.get("result") {
            return Ok(result.clone());
        }
        if v["method"] == "progress" {
            if !key.is_empty() {
                progress(s, key, &v["params"])?;
                if v["params"]["stage"] == "Waiting for Network"
                    || v["params"]["stage"] == "Processing Video"
                    || v["params"]["sent"] == 0
                {
                    let _ = app.emit("publisher-notice", &v["params"]["stage"]);
                }
            }
            let _ = app.emit("publisher-progress", &v["params"]);
        }
    }
}
async fn execute(
    s: &Studio,
    app: &AppHandle,
    action: &str,
    data: &V,
    rx: tokio::sync::oneshot::Receiver<()>,
) -> R<V> {
    let key = uuid(data, "id")?;
    let j = q::job(&*db(s)?, &key)?;
    let a = q::account(&*db(s)?, field(&j, "account")?)?;
    let state = field(&j, "state")?;
    let api = a["mode"] == "API" || (a["mode"] == "Smart" && a["remote"] != "");
    if j["actor"] != a["remote"] || j["platform"] != a["platform"] || j["mode"] != a["mode"] {
        return Err("Destination changed".into());
    }
    if j["paused"] == 1 {
        return Err("Resume the queue entry first".into());
    }
    let media = clip(s, field(&j, "media")?)?;
    let path = PathBuf::from(field(&media, "path")?);
    let b = &j["body"];
    let target = format!(
        "{} • {} • {}\n{}\n{}\nVisibility {} • {}\n{}",
        field(&a, "platform")?,
        field(&a, "label")?,
        field(&a, "remote").unwrap_or("manual"),
        path.display(),
        b["title"].as_str().unwrap_or_default(),
        field(b, "privacy")?,
        b["audience"],
        j["due"]
            .as_i64()
            .map_or("Immediate".into(), |t| format!("Schedule UTC epoch {t}"))
    );
    if action == "verifyPost"
        && matches!(
            state,
            "Waiting for User Review" | "Verification Required" | "Scheduled"
        )
    {
        let remote = field(data, "reference")?;
        if remote.len() > 300 || remote.chars().any(char::is_whitespace) {
            return Err("Enter the post ID or link".into());
        }
        approve(format!("I checked the live post on the correct account and confirm it was published.\n{target}\n{remote}")).await?;
        q::update(
            &*db(s)?,
            &key,
            "Published",
            "",
            &json!({"url":remote,"evidence":"User verified","watch":null}),
        )?;
        return Ok(V::Null);
    }
    if action == "authorize" && state == "Queued" && api {
        approve(format!("Allow one background transfer and processing checks while KaraFlow runs, including after restart? Starts when due or as resources permit. Publication needs separate approval.\n{target}\n{}\n{}\n{}\nI approve this media and metadata.",b["caption"],b["description"],b["hashtags"])).await?;
        q::authorize(&*db(s)?, &key, data)?;
        return Ok(V::Null);
    }
    let background = action == "drain";
    let resume = action == "resumeUpload"
        && state == "Verification Required"
        && j["platform"] == "YouTube"
        && j["remote"] == "";
    let method = match action {
        "drain"
            if api
                && state == "Queued"
                && j["progress"]["approved"] == true
                && j["due"].as_i64().is_none_or(|t| t <= q::now()) =>
        {
            "upload"
        }
        "drain" if api && state == "Processing Video" && j["progress"]["monitor"] == 1 => "status",
        "readback"
            if api
                && matches!(state, "Verification Required" | "Scheduled")
                && j["remote"] != ""
                && q::submitted(&*db(s)?, &key)?
                && j["platform"] != "Facebook" =>
        {
            "readback"
        }
        "resumeUpload" if resume && api => "upload",
        "upload" if api && state == "Queued" => "upload",
        "assist" if a["mode"] == "Browser Automation" && state == "Queued" => "automate",
        "assist" if !api && state == "Queued" => "launch",
        "publish" if api && state == "Ready to Publish" => "publish",
        "status"
            if api
                && (state == "Processing Video"
                    || (state == "Verification Required"
                        && j["remote"] != ""
                        && !q::submitted(&*db(s)?, &key)?)) =>
        {
            "status"
        }
        _ => return Err("Review the current queue state".into()),
    };
    use std::os::windows::fs::OpenOptionsExt;
    let _locked = if matches!(method, "upload" | "automate") {
        Some(
            fs::OpenOptions::new()
                .read(true)
                .share_mode(1)
                .open(&path)
                .map_err(err)?,
        )
    } else {
        None
    };
    let scheduled = j["due"].as_i64().is_some_and(|t| t > q::now());
    let initial = match method {
        "launch" | "upload" | "automate" => {
            if method == "automate" && scheduled {
                return Err("Wait for the reminder or clear the scheduled time before starting browser automation.".into());
            }
            if method == "upload" && (media["video"] != "h264" || media["audio"] != "aac") {
                return Err("Convert to H.264 / AAC first".into());
            }
            // The browser worker asks for approval once the signed-in page is visible.
            if !background && method != "automate" {
                approve(format!("{}\n{target}\nI have reviewed the content and have permission to share this media.",if api{"Transfer media and metadata to this account and monitor processing, including after restart?"}else{"Open the official site for manual posting? Check the signed-in account."})).await?;
            }
            if digest(path.clone()).await? != j["digest"] {
                return Err("Video changed. Re-import before sharing.".into());
            }
            q::transition(&*db(s)?, &key, "Validating Media", "")?;
            if api {
                "Preparing Upload"
            } else {
                "Waiting for Browser"
            }
        }
        "publish" => {
            if scheduled {
                let delay = j["due"].as_i64().unwrap_or_default() - q::now();
                if j["platform"] == "Instagram" || b["privacy"] != "public" {
                    return Err("Wait for the reminder time before approving this post.".into());
                }
                if j["platform"] == "Facebook" && !(601..29 * 86400).contains(&delay) {
                    return Err(
                        "Review the Page scheduling window or wait for the reminder.".into(),
                    );
                }
            }
            approve(format!("Apply visibility or publish now? A future approved schedule can go live without further prompts.\n{target}\n{}\n{}\n{}\nI confirm rights and approve this exact post.",b["caption"],b["description"],b["hashtags"])).await?;
            "Publishing"
        }
        "readback" => state,
        _ => "Processing Video",
    };
    q::transition(&*db(s)?, &key, initial, "")?;
    let data = if background { &j["progress"] } else { data };
    if matches!(method, "status" | "upload") {
        db(s)?.execute("UPDATE publish_jobs SET progress=json_set(progress,'$.monitor',1,'$.poll',unixepoch()+60) WHERE id=?",[&key]).map_err(err)?;
    }
    let payload = json!({"media":media,"job":j,"account":a,"file":path,"resume":resume,"scheduled":scheduled,"single":true,"warning":data["warning"],"timeout":data["timeout"].as_u64().unwrap_or(900).clamp(60,7200),"retry":data["retry"].as_u64().unwrap_or(3).min(6)});
    let outcome = tokio::select! {value=rpc(s,app,method,payload)=>value,_=rx=>Err("Stopped locally. Check the platform for uploaded data.".into())};

    match outcome {
        Ok(result) => {
            if api {
                progress(s, &key, &result)?;
                if result["stage"] != "Processing Video" {
                    let _ = app.emit("publisher-notice", &result["stage"]);
                }
            } else {
                q::transition(
                    &*db(s)?,
                    &key,
                    "Waiting for User Review",
                    if method == "automate" {
                        "Check the post on the site before confirming publication."
                    } else {
                        "Check the signed-in account in the browser."
                    },
                )?;
                if let Some(pid) = result["pid"].as_u64() {
                    background::watch(app.clone(), key, pid as u32)?;
                }
            }
            Ok(result)
        }
        Err(e) => {
            let current = q::job(&*db(s)?, &key)?;
            let next = if method == "automate" && current["progress"]["browserTransfer"] == true {
                "Verification Required"
            } else if method == "publish" && e.starts_with("Before submission:") {
                "Processing Video"
            } else if resume && current["state"] == "Preparing Upload" {
                "Verification Required"
            } else if method == "readback" {
                state
            } else if !api || current["state"] == "Preparing Upload" {
                "Failed"
            } else if current["state"] == "Processing Video" && e.starts_with("Connection or file")
            {
                "Processing Video"
            } else {
                "Verification Required"
            };
            if method == "publish" && next == "Processing Video" {
                db(s)?.execute("UPDATE publish_jobs SET progress=json_set(progress,'$.monitor',0) WHERE id=?",[&key]).map_err(err)?;
            } else if next == "Processing Video" {
                db(s)?.execute("UPDATE publish_jobs SET progress=json_set(progress,'$.poll',unixepoch()+120) WHERE id=?",[&key]).map_err(err)?;
            }
            q::transition(&*db(s)?, &key, next, &e)?;
            let _ = app.emit("publisher-notice", format!("{next} - {e}"));
            Err(e)
        }
    }
}
#[tauri::command]
pub async fn publisher(s: State<'_, Studio>, app: AppHandle, action: String, data: V) -> R<V> {
    let _operation = crate::updates::operation()?;
    let s = &*s;
    let act = action.as_str();
    match act {
        "notify" => return background::toast(field(&data, "message")?),
        "workers" => {
            let limit = data["count"].as_i64().unwrap_or(1).clamp(1, 4);
            db(s)?
                .execute("UPDATE publisher_settings SET workers=?", [limit])
                .map_err(err)?;
            return Ok(json!(limit));
        }
        "reviewMedia" => {
            let m = clip(s, &uuid(&data, "id")?)?;
            let path = PathBuf::from(field(&m, "path")?);
            if digest(path.clone()).await? != m["digest"] {
                return Err("Media changed".into());
            }
            app.asset_protocol_scope().allow_file(&path).map_err(err)?;
            return Ok(m);
        }
        "openSite" => {
            return rpc(
                s,
                &app,
                "launch",
                json!({"account":{"platform":field(&data,"platform")?,"browser":"Default"}}),
            )
            .await
        }
        "list" => {
            let conn = db(s)?;
            return Ok(
                json!({"workers":background::limit(&conn)?,"accounts":q::accounts(&conn)?,"jobs":q::jobs(&conn)?,"exports":q::list(&conn,"SELECT json_quote(json_extract(detail,'$.path')) FROM history WHERE kind='export' ORDER BY rowid DESC LIMIT 30")?}),
            );
        }
        "cancel" => {
            if let Some(entry) = ACTIVE
                .lock()
                .map_err(err)?
                .iter_mut()
                .find(|x| data["id"] == x.key)
            {
                if let Some(stop) = entry.stop.take() {
                    let _ = stop.send(());
                }
            }
            return Ok(V::Null);
        }

        "pick" | "export" | "media" | "convert" | "folder" => {
            let path=match act{
"pick"=>rfd::AsyncFileDialog::new().add_filter("MP4",&["mp4"]).pick_file().await.ok_or("Selection cancelled")?.path().to_owned(),
"export"=>PathBuf::from(db(s)?.query_row("SELECT json_extract(detail,'$.path') FROM history WHERE kind='export' AND json_extract(detail,'$.path')=?",[field(&data,"path")?],q::json_row).map_err(err)?),
_=>PathBuf::from(field(&clip(s,&uuid(&data,"id")?)?,"path")?)};
            if act == "folder" {
                Command::new(
                    PathBuf::from(std::env::var_os("SystemRoot").ok_or("Windows unavailable")?)
                        .join("explorer.exe"),
                )
                .arg("/select,")
                .arg(path)
                .spawn()
                .map_err(err)?;
                return Ok(V::Null);
            }
            if act == "convert" {
                let size = match field(&data, "size")? {
                    "square" => "1080:1080",
                    "wide" => "1920:1080",
                    _ => "1080:1920",
                };
                let out = s.root.join("media").join(format!("{}.mp4", id()));
                let vf=format!("scale={size}:force_original_aspect_ratio=decrease,pad={size}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30");
                if !s
                    .binary("ffmpeg")
                    .args([
                        "-nostdin",
                        "-v",
                        "error",
                        "-protocol_whitelist",
                        "file",
                        "-i",
                    ])
                    .arg(path)
                    .args([
                        "-vf",
                        &vf,
                        "-c:v",
                        "libx264",
                        "-pix_fmt",
                        "yuv420p",
                        "-c:a",
                        "aac",
                        "-movflags",
                        "+faststart",
                    ])
                    .arg(&out)
                    .status()
                    .await
                    .map_err(err)?
                    .success()
                {
                    return Err("Conversion failed".into());
                }
                return register(s, &app, out).await;
            }
            return register(s, &app, path).await;
        }
        _ => {}
    }
    if act == "stopInstall" {
        fs::write(s.root.join("publisher/stop-install"), b"stop").map_err(err)?;
        return Ok(V::Null);
    }
    if matches!(
        act,
        "upload"
            | "authorize"
            | "assist"
            | "resumeUpload"
            | "publish"
            | "status"
            | "verifyPost"
            | "readback"
    ) {
        let (_lease, rx) = reserve(s, &uuid(&data, "id")?, act != "authorize")?;
        return execute(s, &app, act, &data, rx).await;
    }
    let _guard = SLOT
        .try_lock()
        .map_err(|_| "Wait for the current publishing operation")?;
    match act {
        "enqueue" => q::enqueue(&*db(s)?, &data),
        "openPost" => {
            let key = uuid(&data, "id")?;
            let url = db(s)?
                .query_row(
                    "SELECT url FROM publish_jobs WHERE id=? AND state='Published'",
                    [key],
                    q::json_row,
                )
                .map_err(err)?;
            rpc(s, &app, "openPost", json!({"url":url})).await
        }
        "control" => {
            let (_lease, _rx) = reserve(s, &uuid(&data, "id")?, false)?;
            if data["op"] == "cancel" {
                let job = q::job(&*db(s)?, &uuid(&data, "id")?)?;
                if !matches!(job["state"].as_str(), Some("Draft" | "Queued" | "Failed")) {
                    approve("Cancel tracking locally? This cannot cancel a remote schedule or delete an upload. Check the platform before continuing.".into()).await?;
                }
            }
            if data["op"] == "remove" {
                approve("Remove this local history entry and its duplicate check?".into()).await?;
            }
            q::control(&*db(s)?, &data)
        }
        "diagnostics" | "install" => {
            if act == "install" {
                fs::create_dir_all(s.root.join("publisher")).map_err(err)?;
                fs::write(s.root.join("publisher/stop-install"), b"").map_err(err)?;
                approve("Download and install approximately 332 MB of Chrome for Testing from Google for this user?".into()).await?;
            }
            rpc(s, &app, act, json!({"probe":true})).await
        }
        "add" | "reconnect" => {
            let a = if act == "add" {
                let platform = field(&data, "platform")?;
                let mode = field(&data, "mode")?;
                let browser = field(&data, "browser")?;
                let label = field(&data, "label")?.trim();
                if !q::PLATFORMS.contains(&platform)
                    || !q::MODES.contains(&mode)
                    || (mode == "Browser Automation" && browser == "Default")
                    || !matches!(
                        browser,
                        "Default" | "Chrome" | "Brave" | "Edge" | "Chromium"
                    )
                    || label.is_empty()
                    || label.len() > 120
                {
                    return Err("Check account details".into());
                }
                json!({"id":id(),"platform":platform,"mode":mode,"label":label,"browser":browser})
            } else {
                q::account(&*db(s)?, &uuid(&data, "id")?)?
            };
            let identity = if a["mode"] == "API"
                || (a["mode"] == "Smart"
                    && ((act == "add" && data["api"] == true)
                        || a["remote"].as_str().is_some_and(|x| !x.is_empty())))
            {
                let file = rfd::AsyncFileDialog::new()
                    .set_title("Choose Google Desktop OAuth configuration or Meta credential JSON")
                    .add_filter("JSON", &["json"])
                    .pick_file()
                    .await
                    .ok_or("Cancelled")?;
                rpc(s, &app, "connect", json!({"account":a,"file":file.path()})).await?
            } else {
                json!({})
            };
            db(s)?.execute("INSERT INTO publish_accounts(id,platform,label,mode,remote,browser) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET label=excluded.label",params![a["id"].as_str(),a["platform"].as_str(),identity["label"].as_str().or(a["label"].as_str()),a["mode"].as_str(),identity["remote"].as_str().unwrap_or(""),a["browser"].as_str()]).map_err(err)?;
            Ok(a["id"].clone())
        }
        "launch" | "verify" | "disconnect" => {
            let key = uuid(&data, "id")?;
            let account = q::account(&*db(s)?, &key)?;
            if act == "disconnect" {
                approve("Disconnect and remove local API credentials? Browser data and history remain. Sign out separately.".into()).await?;
                if db(s)?.query_row("SELECT count(*) FROM publish_jobs WHERE account=? AND state NOT IN ('Published','Failed','Cancelled')",[&key],|r|r.get::<_,i64>(0)).map_err(err)?>0{return Err("Resolve outstanding jobs first".into())}
                rpc(s, &app, act, json!({"account":account})).await?;
                db(s)?
                    .execute("DELETE FROM publish_accounts WHERE id=?", [key])
                    .map_err(err)?;
                return Ok(V::Null);
            }
            rpc(s, &app, act, json!({"account":account})).await
        }
        _ => Err("Unsupported publishing operation".into()),
    }
}
