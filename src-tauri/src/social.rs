use super::*;
use rusqlite::OptionalExtension;

pub fn init(db: &Connection) -> R<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS downloads(id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, entry TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS download_settings(folder TEXT NOT NULL);
 UPDATE downloads SET entry=json_set(entry,'$.status','Interrupted') WHERE json_extract(entry,'$.status')='Running';").map_err(err)
}
fn folder(s: &Studio) -> R<PathBuf> {
    Ok(s.db
        .lock()
        .map_err(err)?
        .query_row("SELECT folder FROM download_settings LIMIT 1", [], |r| {
            r.get::<_, String>(0)
        })
        .optional()
        .map_err(err)?
        .map(PathBuf::from)
        .unwrap_or_else(|| s.root.join("downloads")))
}
fn title(raw: &str) -> String {
    raw.chars()
        .filter(|c| !c.is_control() && !"<>:\"/\\|?*".contains(*c))
        .take(48)
        .collect::<String>()
        .trim_matches([' ', '.'])
        .to_owned()
}
fn row(db: &Connection, key: &str) -> R<V> {
    let data: String = db
        .query_row("SELECT entry FROM downloads WHERE id=?", [key], |r| {
            r.get(0)
        })
        .map_err(err)?;
    serde_json::from_str(&data).map_err(err)
}
fn existing(db: &Connection, fp: &str) -> R<Option<V>> {
    let key:Option<String>=db.query_row("SELECT id FROM downloads WHERE fingerprint=? AND json_extract(entry,'$.status')='Ready' ORDER BY rowid DESC LIMIT 1",[fp],|r|r.get(0)).optional().map_err(err)?;
    key.map(|k| row(db, &k)).transpose()
}
fn notify(app: Option<&AppHandle>, msg: V) {
    if let Some(app) = app {
        let _ = app.emit("transfer", msg);
    }
}
async fn sidecar(s: &Studio, app: Option<&AppHandle>, data: &V, dir: &Path) -> R<V> {
    let dev = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap();
    let (py, script) = if cfg!(debug_assertions) {
        (
            dev.join("venv/Scripts/python.exe"),
            dev.join("ai-engine/social.py"),
        )
    } else {
        (
            s.resources.join("python/python.exe"),
            s.resources.join("engine/social.py"),
        )
    };
    let mut cmd = Command::new(py);
    cmd.env_clear();
    for key in [
        "SystemRoot",
        "WINDIR",
        "TEMP",
        "TMP",
        "LOCALAPPDATA",
        "USERPROFILE",
    ] {
        if let Some(v) = std::env::var_os(key) {
            cmd.env(key, v);
        }
    }
    let mut child = cmd
        .current_dir(&s.root)
        .kill_on_drop(true)
        .creation_flags(0x08000000)
        .args(["-I", "-B", "-X", "utf8"])
        .arg(script)
        .arg(&s.root)
        .arg(dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(err)?;
    child
        .stdin
        .take()
        .unwrap()
        .write_all(data.to_string().as_bytes())
        .await
        .map_err(err)?;
    let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
    while let Some(line) = lines.next_line().await.map_err(err)? {
        if line.len() > 1_000_000 {
            return Err("Oversized metadata".into());
        }
        let msg: V = serde_json::from_str(&line).map_err(err)?;
        if let Some(e) = msg["error"].as_str() {
            return Err(e.into());
        }
        if let Some(value) = msg.get("result") {
            if child.wait().await.map_err(err)?.success() {
                return Ok(value.clone());
            }
            break;
        }
        notify(app, msg);
    }
    Err("Downloader stopped. Check the installed runtime.".into())
}
fn streams(info: &V) -> R<(bool, bool)> {
    let streams = info["streams"].as_array().ok_or("Invalid media")?;
    let mut a = false;
    let mut v = false;
    for x in streams {
        if x["codec_type"] == "audio" {
            a = true
        }
        if x["codec_type"] == "video" && x["disposition"]["attached_pic"] != 1 {
            let size = x["width"]
                .as_u64()
                .unwrap_or(0)
                .saturating_mul(x["height"].as_u64().unwrap_or(0));
            if !(1..=16_777_216).contains(&size) {
                return Err("Unsupported frame dimensions".into());
            }
            v = true;
        }
    }
    let duration = info["format"]["duration"]
        .as_str()
        .and_then(|x| x.parse::<f64>().ok())
        .unwrap_or_default();
    if !(0.01..=14400.).contains(&duration) || !(a || v) {
        return Err("Invalid stream or duration over four hours".into());
    }
    Ok((a, v))
}
async fn acquire(s: &Studio, app: Option<&AppHandle>, data: &V, base: &Path, key: &str) -> R<V> {
    let dir = tempfile::Builder::new()
        .prefix(".karaflow-")
        .tempdir_in(base)
        .map_err(err)?;
    let temp = dir.path();
    let mut meta = sidecar(s, app, data, temp).await?;
    if data["action"] == "analyze" && temp.join("sample").exists() {
        if let Ok(i) = media::probe(s, &temp.join("sample")).await {
            use base64::Engine;
            if let Ok(frame) = s
                .binary("ffmpeg")
                .args([
                    "-v",
                    "error",
                    "-nostdin",
                    "-protocol_whitelist",
                    "file",
                    "-format_whitelist",
                    "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm",
                    "-i",
                ])
                .arg(temp.join("sample"))
                .args([
                    "-frames:v",
                    "1",
                    "-vf",
                    "scale=320:180:force_original_aspect_ratio=decrease",
                    "-c:v",
                    "mjpeg",
                    "-f",
                    "image2pipe",
                    "pipe:1",
                ])
                .output()
                .await
            {
                if frame.status.success() && !frame.stdout.is_empty() && frame.stdout.len() < 200000
                {
                    meta["thumbnail"] = json!(format!(
                        "data:image/jpeg;base64,{}",
                        base64::engine::general_purpose::STANDARD.encode(frame.stdout)
                    ));
                }
            }
            let list = i["streams"].as_array().ok_or("Missing streams")?;
            meta["duration"] = json!(i["format"]["duration"]
                .as_str()
                .and_then(|x| x.parse::<f64>().ok()));
            meta["formats"]=V::Array(list.iter().map(|f|json!({"height":f["height"],"ext":i["format"]["format_name"],"vcodec":if f["codec_type"]=="video"{f["codec_name"].clone()}else{V::Null},"acodec":if f["codec_type"]=="audio"{f["codec_name"].clone()}else{V::Null}})).collect());
        }
    }
    if data["action"] != "download" {
        return Ok(meta);
    }
    let mode = data["mode"].as_str().unwrap_or("");
    let ext = data["ext"].as_str().unwrap_or("");
    if !matches!(
        (mode, ext),
        ("audio", "wav" | "mp3") | ("both" | "video", "mp4" | "webm")
    ) {
        return Err("Invalid output".into());
    }
    notify(app, json!({"stage":"Validating input streams"}));
    let mut cmd = s.binary("ffmpeg");
    cmd.args([
        "-hide_banner",
        "-loglevel",
        "error",
        "-xerror",
        "-nostdin",
        "-n",
    ]);
    let separate = meta["streams"] == 2;
    for n in 0..=usize::from(separate) {
        let file = temp.join(n.to_string());
        let i = media::probe(s, &file).await?;
        let (audio, video) = streams(&i)?;
        if n == 0
            && (!video
                || (data["quality"].as_u64().unwrap_or(0) > 0
                    && mode != "audio"
                    && !i["streams"]
                        .as_array()
                        .unwrap()
                        .iter()
                        .any(|f| f["height"] == data["quality"])))
            && mode != "audio"
        {
            return Err("Video resolution unavailable. Analyze again.".into());
        }
        if mode != "video" && (n == 1 || !separate) && !audio {
            return Err("Missing audio. Choose video only.".into());
        }
        cmd.args([
            "-protocol_whitelist",
            "file",
            "-format_whitelist",
            "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,ogg,aac,mp3,wav",
            "-i",
        ])
        .arg(file);
    }
    if mode != "audio" {
        cmd.args(["-map", "0:v:0", "-c:v"]);
        if ext == "webm" {
            cmd.args(["libvpx-vp9", "-deadline", "realtime", "-cpu-used", "5"]);
        } else {
            cmd.args(["libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p"]);
        }
    }
    if mode != "video" {
        cmd.args([
            "-map",
            if separate { "1:a:0" } else { "0:a:0" },
            "-c:a",
            match ext {
                "wav" => "pcm_s16le",
                "mp3" => "libmp3lame",
                "webm" => "libopus",
                _ => "aac",
            },
        ]);
    }
    let output = temp.join(format!(
        "KF-{}-{}.{}",
        title(data["title"].as_str().unwrap_or("Media")),
        &key[..8],
        ext
    ));
    notify(
        app,
        json!({"stage":"Encoding and merging selected streams"}),
    );
    let status = cmd
        .args(["-threads", "4", "-map_metadata", "-1", "-fs", "2147483648"])
        .arg(&output)
        .stderr(Stdio::null())
        .status()
        .await
        .map_err(err)?;
    let bytes = fs::metadata(&output)
        .map_err(|_| "FFmpeg could not create the output")?
        .len();
    if !status.success()
        || bytes >= 2_147_000_000
        || streams(&media::probe(s, &output).await?)? != (mode != "video", mode != "audio")
    {
        return Err("Incomplete or invalid output".into());
    }
    notify(app, json!({"stage":"Indexing media and building preview"}));
    let asset = media::prepare(s, vec![output.clone()], &[ext])
        .await?
        .remove(0);
    let dest = base.join(output.file_name().unwrap());
    if dest.exists() {
        return Err("Destination already exists".into());
    }
    fs::rename(&output, &dest).map_err(err)?;
    Ok(json!({"asset":asset,"path":dest,"bytes":bytes}))
}

#[tauri::command]
pub async fn social(s: State<'_, Studio>, app: AppHandle, action: String, mut data: V) -> R<V> {
    let _operation = crate::updates::operation()?;
    let key = data["id"].as_str().unwrap_or("");
    match action.as_str() {
        "list" => {
            let db = s.db.lock().map_err(err)?;
            let mut stmt = db
                .prepare("SELECT entry FROM downloads ORDER BY rowid DESC LIMIT 100")
                .map_err(err)?;
            let list = stmt
                .query_map([], |r| r.get::<_, String>(0))
                .map_err(err)?
                .map(|v| serde_json::from_str::<V>(&v.map_err(err)?).map_err(err))
                .collect::<R<Vec<V>>>()?;
            return Ok(json!(list));
        }
        "remove" => {
            s.db.lock().map_err(err)?.execute("DELETE FROM downloads WHERE id=? AND json_extract(entry,'$.status')!='Running'",[key]).map_err(err)?;
            return Ok(V::Null);
        }
        "show" | "play" => {
            let item = row(&*s.db.lock().map_err(err)?, key)?;
            let path = PathBuf::from(item["path"].as_str().ok_or("Missing download")?);
            if !path.is_file()
                || !matches!(
                    path.extension().and_then(|x| x.to_str()),
                    Some("mp4" | "webm" | "mp3" | "wav")
                )
            {
                return Err("Download unavailable".into());
            }
            let mut c = Command::new(
                PathBuf::from(std::env::var_os("SystemRoot").ok_or("Windows missing")?)
                    .join("explorer.exe"),
            );
            if action == "show" {
                c.arg("/select,");
            }
            c.arg(path).spawn().map_err(err)?;
            return Ok(V::Null);
        }
        "folder" | "reset" => {
            let dir = if action == "folder" {
                rfd::AsyncFileDialog::new()
                    .pick_folder()
                    .await
                    .ok_or("Cancelled")?
                    .path()
                    .to_owned()
            } else {
                s.root.join("downloads")
            };
            if dir.starts_with(&s.resources) || dir.to_string_lossy().starts_with(r"\\") {
                return Err("Select a local folder outside the application.".into());
            }
            s.db.lock()
                .map_err(err)?
                .execute(
                    "INSERT OR REPLACE INTO download_settings(rowid,folder) VALUES(1,?)",
                    [dir.to_string_lossy()],
                )
                .map_err(err)?;
            return Ok(json!(dir));
        }
        "analyze" | "download" | "status" | "check" | "update" => (),
        _ => return Err("Unsupported action".into()),
    }
    let _slot = s.social_slot.try_lock().map_err(|_| "Downloader busy")?;
    if !data.is_object() || data.to_string().len() > 16000 {
        return Err("Invalid request".into());
    }
    data["action"] = json!(action);
    let download = action == "download";
    if download && data["permission"] != true {
        return Err("Permission required".into());
    }
    let key = id();
    let mut base = s.root.clone();
    let mut entry = V::Null;
    if download {
        let project = Uuid::parse_str(data["project"].as_str().unwrap_or(""))
            .map_err(err)?
            .to_string();
        base = folder(&s)?.join(&project);
        let fp = hash(
            json!([
                project,
                data["url"],
                data["mode"],
                data["quality"],
                data["ext"]
            ])
            .to_string(),
        );
        let db = s.db.lock().map_err(err)?;
        if let Some(mut prior) = existing(&db, &fp)? {
            if Path::new(prior["path"].as_str().unwrap_or("")).is_file()
                && Path::new(prior["asset"]["src"].as_str().unwrap_or("")).is_file()
            {
                prior["duplicate"] = json!(true);
                return Ok(prior);
            }
        }
        entry = json!({"id":key,"project":project,"name":data["name"],"title":data["title"],"platform":data["platform"],"mode":data["mode"],"quality":data["quality"],"ext":data["ext"],"status":"Running"});
        db.execute(
            "INSERT INTO downloads VALUES(?,?,?)",
            params![key, fp, entry.to_string()],
        )
        .map_err(err)?;
    }
    let work = async {
        fs::create_dir_all(&base).map_err(err)?;
        let mut output = acquire(&s, Some(&app), &data, &base, &key).await?;
        if action == "status" {
            output["folder"] = json!(folder(&s)?);
            let v = s
                .binary("ffmpeg")
                .arg("-version")
                .output()
                .await
                .map_err(err)?;
            output["ffmpeg"] = json!(String::from_utf8_lossy(&v.stdout).split_whitespace().nth(2));
        }
        Ok(output)
    };
    let result = tokio::select! {r=tokio::time::timeout(Duration::from_secs(if download{7200}else{90}),work)=>r.unwrap_or_else(|_|Err("Timed out".into())),_=s.cloud_stop.notified()=>Err("Cancelled".into())};
    if !download {
        return result;
    }
    match &result {
        Ok(v) => {
            entry["status"] = json!("Ready");
            for k in ["asset", "bytes", "path"] {
                entry[k] = v[k].clone()
            }
        }
        Err(e) => entry["status"] = json!(e),
    }
    s.db.lock()
        .map_err(err)?
        .execute(
            "UPDATE downloads SET entry=? WHERE id=?",
            params![entry.to_string(), key],
        )
        .map_err(err)?;
    result.map(|_| entry)
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    #[test]
    fn history_and_safe_names() {
        let db = Connection::open_in_memory().unwrap();
        init(&db).unwrap();
        db.execute(
            "INSERT INTO downloads VALUES('key','abc',?)",
            [json!({"status":"Running"}).to_string()],
        )
        .unwrap();
        init(&db).unwrap();
        assert_eq!(row(&db, "key").unwrap()["status"], "Interrupted");
        assert!(existing(&db, "abc").unwrap().is_none());
        db.execute(
            "UPDATE downloads SET entry=?",
            [json!({"status":"Ready"}).to_string()],
        )
        .unwrap();
        assert!(existing(&db, "abc").unwrap().is_some());
        assert_eq!(title("../星空:夜?*"), "星空夜");
        assert!(streams(&json!({"streams":[]})).is_err());
    }
    pub(crate) fn studio(root: &Path) -> Studio {
        let db = Connection::open_in_memory().unwrap();
        migrate(&db).unwrap();
        Studio {
            _ownership: None,
            warm: Default::default(),
            root: root.to_owned(),
            resources: Path::new(env!("CARGO_MANIFEST_DIR"))
                .parent()
                .unwrap()
                .join(".local/resources"),
            db: Mutex::new(db),
            cloud_stop: Default::default(),
            social_slot: Default::default(),
            mix_slot: Default::default(),
            cloud_slot: Default::default(),
            render: Default::default(),
            cancel: Default::default(),
            dropped: Default::default(),
        }
    }
    #[tokio::test]
    async fn reject_wrong_platform_and_cancel() {
        let dir = tempfile::tempdir().unwrap();
        let s = studio(dir.path());
        let request = json!({"action":"analyze","url":"https://youtube.com/watch?v=test","permission":true,"platform":"Instagram"});
        let result = acquire(&s, None, &request, dir.path(), &id()).await;
        assert!(result.unwrap_err().contains("Confirm platform"));
        let key = id();
        let work = acquire(&s, None, &request, dir.path(), &key);
        tokio::select! {biased;_ = work=>panic!("process finished before cancellation"), _=tokio::time::sleep(Duration::from_millis(1))=>{}}
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 0);
    }
    #[tokio::test]
    #[ignore = "Downloads the CC0 MDN flower example over HTTPS"]
    async fn live_cc0() {
        let dir = tempfile::tempdir().unwrap();
        let s = studio(dir.path());
        let mut req = json!({"action":"analyze","url":"https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4","platform":"Direct","permission":true,"mode":"both","quality":0,"ext":"mp4","title":"花"});
        let info = acquire(&s, None, &req, dir.path(), &id()).await.unwrap();
        assert!(info["formats"].as_array().is_some_and(|x| !x.is_empty()));
        req["action"] = json!("download");
        let out = acquire(&s, None, &req, dir.path(), &id()).await.unwrap();
        assert_eq!(out["asset"]["kind"], "video");
        assert!(out["asset"]["audio"].is_object());
        assert!(Path::new(out["asset"]["src"].as_str().unwrap()).is_file());
        println!("Validated {} bytes", out["bytes"]);
    }
}
