use super::*;
use base64::{engine::general_purpose::STANDARD, Engine};
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;

const CLI: &str = "node_modules/hyperframes/bin/hyperframes.mjs";
fn runtime(root: &Path) -> R<V> {
    let dir = root.join("hyperframes-0.10.82");
    let lock = fs::read_to_string(dir.join("package-lock.json"))
        .map_err(|_| "Install HyperFrames 0.10.82 or select Native")?;
    if lock.replace("\r\n", "\n")
        != include_str!("../../scripts/hyperframes/package-lock.json").replace("\r\n", "\n")
    {
        return Err("Unexpected HyperFrames dependency lock".into());
    }
    let raw = fs::read(dir.join("runtime.json"))
        .map_err(|_| "Install HyperFrames 0.10.82 or select Native")?;
    let manifest: V = serde_json::from_slice(&raw).map_err(err)?;
    let files = manifest["files"]
        .as_object()
        .ok_or("Invalid runtime manifest")?;
    let mut check = vec![dir.join("node_modules")];
    for key in ["node", "chrome", "ffmpeg", "ffprobe"] {
        check.push(PathBuf::from(
            manifest[key].as_str().ok_or("Missing runtime binary")?,
        ));
    }
    let mut count = 0;
    while let Some(path) = check.pop() {
        if !path.is_absolute() || path.is_symlink() {
            return Err("Unsafe runtime path".into());
        }
        if path.is_dir() {
            for e in fs::read_dir(path).map_err(err)? {
                check.push(e.map_err(err)?.path())
            }
        } else {
            let expected = files
                .get(path.to_str().ok_or("Invalid filename")?)
                .ok_or("Unexpected runtime file")?;
            let mut digest = Sha256::new();
            std::io::copy(&mut fs::File::open(&path).map_err(err)?, &mut digest).map_err(err)?;
            if *expected != format!("{:x}", digest.finalize()) {
                return Err(format!(
                    "Runtime changed: {}. Reinstall or select Native",
                    path.display()
                ));
            }
            count += 1;
        }
    }
    if files.len() != count || !dir.join(CLI).is_file() {
        return Err("Incomplete HyperFrames installation".into());
    }
    Ok(manifest)
}
#[tauri::command]
pub async fn motion_runtime(s: State<'_, Studio>) -> R<String> {
    let root = s.root.clone();
    tokio::task::spawn_blocking(move || runtime(&root))
        .await
        .map_err(err)??;
    Ok("HyperFrames 0.10.82 verified".into())
}
fn markup(data: &V, images: &str, w: u64, h: u64, fps: u64, seconds: f64) -> String {
    include_str!("motion.html")
        .replace("@W@", &w.to_string())
        .replace("@H@", &h.to_string())
        .replace("@D@", &seconds.to_string())
        .replace("@FPS@", &fps.to_string())
        .replace("@IMAGES@", images)
        .replace(
            "@PAINT@",
            &include_str!("../../src/motionPaint.js").replace("export function", "function"),
        )
        .replace("@DATA@", &STANDARD.encode(data.to_string()))
}
fn clean(c: &mut Command, temp: &Path) {
    c.env_clear()
        .creation_flags(0x08000000)
        .kill_on_drop(true)
        .current_dir(temp);
    for key in [
        "SystemRoot",
        "WINDIR",
        "ProgramFiles",
        "ProgramFiles(x86)",
        "ComSpec",
        "PATHEXT",
    ] {
        if let Some(v) = std::env::var_os(key) {
            c.env(key, v);
        }
    }
    for key in [
        "HOME",
        "USERPROFILE",
        "APPDATA",
        "LOCALAPPDATA",
        "TEMP",
        "TMP",
    ] {
        c.env(key, temp);
    }
}
#[tauri::command]
pub async fn motion_voice(s: State<'_, Studio>, text: String, seconds: u64) -> R<V> {
    let _op = updates::operation()?;
    let temp = tempfile::tempdir().map_err(err)?;
    let dest = temp.path().join("narration.wav");
    let mut c = if text.is_empty() {
        if !(1..=3600).contains(&seconds) {
            return Err("Choose 1 to 3600 seconds".into());
        }
        let mut c = s.binary("ffmpeg");
        c.args([
            "-nostdin",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "anullsrc=r=44100:cl=stereo",
            "-t",
            &seconds.to_string(),
        ])
        .arg(&dest);
        c
    } else {
        if text.len() > 16000 {
            return Err("Shorten the script to 16 KB".into());
        }
        let mut c = Command::new(
            PathBuf::from(std::env::var_os("SystemRoot").ok_or("Windows required")?)
                .join("System32/WindowsPowerShell/v1.0/powershell.exe"),
        );
        clean(&mut c, temp.path());
        fs::write(temp.path().join("script.txt"), text).map_err(err)?;
        c.args(["-NoProfile","-NonInteractive","-Command",r#"$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Speech; $v=New-Object System.Speech.Synthesis.SpeechSynthesizer; $v.SetOutputToWaveFile("$PWD\narration.wav"); $v.Speak([IO.File]::ReadAllText("$PWD\script.txt")); $v.Dispose()"#]);
        c
    };
    let work = async {
        if !c.output().await.map_err(err)?.status.success() {
            return Err("Cannot create narration. Check Windows speech voices or FFmpeg".into());
        }
        media::prepare(&s, vec![dest], &["wav"])
            .await?
            .pop()
            .ok_or("Missing narration".into())
    };
    tokio::select! {r=work=>r,_=s.cloud_stop.notified()=>Err("Cancelled".into()),_=tokio::time::sleep(Duration::from_secs(180))=>Err("Narration timed out".into())}
}

#[tauri::command]
pub async fn hyperframes(
    s: State<'_, Studio>,
    app: AppHandle,
    plan: V,
    peaks: Vec<u16>,
    onsets: Vec<u64>,
    clips: Vec<mix::Clip>,
) -> R<String> {
    let _op = updates::operation()?;
    let _slot = s.render.try_lock().map_err(|_| "Render busy")?;
    if _slot.is_some() {
        return Err("Render busy".into());
    }
    let work = async {
        let fps = plan["fps"]
            .as_u64()
            .filter(|n| matches!(n, 24 | 25 | 30 | 60))
            .ok_or("Invalid frame rate")?;
        let short = plan["resolution"]
            .as_u64()
            .filter(|n| matches!(n, 720 | 1080 | 2160))
            .ok_or("Invalid resolution")?;
        let long = short * 16 / 9;
        let (w, h) = match plan["ratio"].as_str() {
            Some("16:9") => (long, short),
            Some("9:16") => (short, long),
            Some("1:1") => (short, short),
            _ => return Err("Invalid aspect".into()),
        };
        let ms = plan["durationMs"]
            .as_u64()
            .filter(|n| (100..=3600000).contains(n))
            .ok_or("Invalid duration")?;
        if plan["version"] != 1
            || plan.to_string().len() > 4_000_000
            || peaks.len() > 8001
            || onsets.len() > 20000
        {
            return Err("Invalid or oversized composition".into());
        }
        let asset = plan["audio"].as_str().ok_or("Missing audio")?;
        let audio = mix::render(&s, asset.to_owned(), clips, None).await?;
        let duration = media::duration(&s, &audio).await?;
        if (duration * 1000. - ms as f64).abs() > 1. {
            return Err("Audio duration mismatch".into());
        }
        let frames = ((duration * 1e6).round() as u64 * fps).div_ceil(1_000_000);
        if frames > 216000 {
            return Err("Limit HyperFrames exports to 216000 frames".into());
        }
        let dir = if let Some(d) = smoke() {
            d
        } else {
            let Some(out) = rfd::AsyncFileDialog::new()
                .set_title("Choose motion export folder")
                .pick_folder()
                .await
            else {
                return Ok(String::new());
            };
            out.path().to_owned()
        };
        let needed = ms * 4000 + 32_000_000;
        if updates::available(&dir)? < needed || updates::available(&std::env::temp_dir())? < needed
        {
            return Err("Insufficient free space for motion export".into());
        }
        let emit = |msg: &str| {
            let _ = app.emit("motion_progress", msg);
        };
        emit("Verifying HyperFrames installation");
        let root = s.root.clone();
        let rt = tokio::select! {r=tokio::task::spawn_blocking(move || runtime(&root))=>r.map_err(err)??,_=s.cloud_stop.notified()=>return Err("Cancelled".into())};
        let temp = tempfile::Builder::new()
            .prefix("karaflow-motion-")
            .tempdir()
            .map_err(err)?;
        let project = temp.path().join("composition");
        fs::create_dir(&project).map_err(err)?;
        let mut ids = BTreeSet::new();
        let mut end = 0;
        for scene in plan["scenes"].as_array().ok_or("No scenes")? {
            let next = scene["endMs"].as_u64().ok_or("Missing scene boundary")?;
            if scene["startMs"] != end || next <= end || next > ms {
                return Err("Invalid scene boundary".into());
            }
            end = next;
            for v in scene["assetIds"].as_array().ok_or("Missing assets")? {
                ids.insert(v.as_str().ok_or("Invalid image ID")?);
            }
        }
        if end != ms || ids.len() > 100 {
            return Err("Check coverage and image count".into());
        }
        let mut images = String::new();
        for key in ids {
            fs::copy(
                s.folder(key)?.join("image.jpg"),
                project.join(format!("{key}.jpg")),
            )
            .map_err(err)?;
            images += &format!(r#"<img hidden id="{key}" src="{key}.jpg">"#);
        }
        let page = markup(
            &json!([plan, peaks, onsets]),
            &images,
            w,
            h,
            fps,
            frames as f64 / fps as f64,
        );
        fs::write(project.join("index.html"), page).map_err(err)?;
        let visual = temp.path().join("video.mp4");
        let guard = temp.path().join("offline.cjs");
        fs::write(&guard, include_str!("motion-network.cjs")).map_err(err)?;
        let mut c = Command::new(rt["node"].as_str().unwrap());
        clean(&mut c, temp.path());
        // Chrome on Windows cannot bootstrap the sandbox under a fabricated USERPROFILE.
        // Puppeteer still creates a fresh --user-data-dir under the temporary root.
        for key in [
            "USERPROFILE",
            "SystemDrive",
            "PROCESSOR_ARCHITECTURE",
            "NUMBER_OF_PROCESSORS",
        ] {
            if let Some(v) = std::env::var_os(key) {
                c.env(key, v);
            }
        }
        let mut paths =
            vec![PathBuf::from(std::env::var_os("SystemRoot").unwrap()).join("System32")];
        for k in ["node", "ffmpeg", "ffprobe"] {
            paths.push(
                Path::new(rt[k].as_str().unwrap())
                    .parent()
                    .ok_or("Invalid runtime")?
                    .to_owned(),
            )
        }
        c.env("PATH", std::env::join_paths(paths).map_err(err)?)
            .env("HYPERFRAMES_BROWSER_PATH", rt["chrome"].as_str().unwrap())
            .env("HYPERFRAMES_CHROME_SANDBOX", "1")
            .env("HYPERFRAMES_NO_TELEMETRY", "1")
            .env("HYPERFRAMES_NO_UPDATE_CHECK", "1")
            .env("DO_NOT_TRACK", "1")
            .env("HTTP_PROXY", "http://127.0.0.1:1")
            .env("HTTPS_PROXY", "http://127.0.0.1:1")
            .env("NO_PROXY", "localhost,127.0.0.1")
            .env("NODE_USE_ENV_PROXY", "1")
            .arg("--max-old-space-size=2048")
            .arg("--require")
            .arg(guard)
            .arg(s.root.join("hyperframes-0.10.82").join(CLI))
            .arg("render")
            .arg(&project)
            .args([
                "--no-browser-gpu",
                "--workers",
                "1",
                "--refuse-outside-files",
                "--no-best-effort",
                "--fps",
                &fps.to_string(),
                "-o",
            ])
            .arg(&visual);
        let log = temp.path().join("render.log");
        let file = fs::File::create(&log).map_err(err)?;
        c.stdout(file.try_clone().map_err(err)?).stderr(file);
        emit("Rendering local HTML composition");
        let mut child = c.spawn().map_err(err)?;
        drop(c); // release the parent's copies of both log handles
        let pid = child.id().ok_or("Cannot track renderer")?;
        let watch = async {
            loop {
                tokio::time::sleep(Duration::from_millis(500)).await;
                if let Ok(data) = fs::read_to_string(&log) {
                    if let Some(value) = data.lines().rev().find_map(|line| {
                        line.strip_prefix("@hf-progress ")
                            .and_then(|v| serde_json::from_str::<V>(v).ok())
                    }) {
                        if let Some(pct) = value["pct"].as_u64() {
                            emit(&format!("HyperFrames {pct}%"))
                        }
                    }
                }
            }
        };
        let status = tokio::select! {
            _ = watch => unreachable!(),
            result = child.wait() => result.map_err(err)?,
            _ = s.cloud_stop.notified() => {
                return stop_render(pid,&mut child,temp,"Cancelled").await
            },
            _ = tokio::time::sleep(Duration::from_secs(1800)) => {
                return stop_render(pid,&mut child,temp,"HyperFrames timed out").await
            }
        };
        if !status.success() {
            let bytes = fs::read(log).map_err(err)?;
            return Err(format!(
                "HyperFrames failed: {}",
                String::from_utf8_lossy(&bytes[bytes.len().saturating_sub(1200)..])
            ));
        }
        emit("Muxing original audio");
        let out = tempfile::Builder::new()
            .suffix(".mp4")
            .tempfile_in(&dir)
            .map_err(err)?
            .into_temp_path();
        let result = s
            .binary("ffmpeg")
            .args([
                "-v",
                "error",
                "-y",
                "-nostdin",
                "-protocol_whitelist",
                "file",
                "-i",
            ])
            .arg(visual)
            .args(["-i"])
            .arg(audio)
            .args([
                "-map",
                "0:v",
                "-map",
                "1:a",
                "-c:v",
                "copy",
                "-c:a",
                "aac",
                "-b:a",
                "192k",
                "-movflags",
                "+faststart",
            ])
            .arg(&out)
            .output()
            .await
            .map_err(err)?;
        if !result.status.success() {
            return Err("Could not mux narration".into());
        }
        let info = media::probe(&s, &out).await?;
        let streams = info["streams"].as_array().ok_or("Missing streams")?;
        if !streams.iter().any(|x| x["codec_type"] == "audio")
            || !streams.iter().any(|x| {
                x["width"] == w
                    && x["height"] == h
                    && x["nb_frames"].as_str().and_then(|n| n.parse::<u64>().ok()) == Some(frames)
                    && x["r_frame_rate"] == format!("{fps}/1")
            })
            || (media::duration(&s, &out).await? - duration).abs() > 0.08
        {
            return Err("HyperFrames verification failed".into());
        }
        let path = dir.join(format!("Motion-{}.mp4", id()));
        out.persist_noclobber(&path).map_err(err)?;
        s.record(
            "export",
            &json!({"path":path,"seconds":duration,"frames":frames}),
        )?;
        Ok(path.to_string_lossy().into_owned())
    };
    work.await
}
async fn stop_render(
    pid: u32,
    child: &mut tokio::process::Child,
    temp: tempfile::TempDir,
    reason: &str,
) -> R<String> {
    kill_tree(pid).await;
    let _ = child.kill().await;
    // Chrome and FFmpeg can retain profile and pipe files briefly on Windows.
    tokio::time::sleep(Duration::from_millis(1000)).await;
    let at = temp.path().display().to_string();
    temp.close()
        .map_err(|e| format!("{reason}. Temporary project cleanup failed at {at}: {e}"))?;
    Err(reason.into())
}
async fn kill_tree(pid: u32) {
    let _ = Command::new(
        PathBuf::from(std::env::var_os("SystemRoot").unwrap_or_default())
            .join("System32/taskkill.exe"),
    )
    .creation_flags(0x08000000)
    .args(["/PID", &pid.to_string(), "/T", "/F"])
    .output()
    .await;
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn no_dynamic_code() {
        let html = markup(
            &json!({"text":"</script><script>evil()"}),
            "",
            1280,
            720,
            30,
            1.,
        );
        assert!(!html.contains("evil()"));
        assert!(html.contains("default-src 'none'"));
    }
    #[test]
    fn clean_environment() {
        let dir = tempfile::tempdir().unwrap();
        let mut cmd = Command::new("node");
        clean(&mut cmd, dir.path());
        for (key, _) in cmd.as_std().get_envs() {
            let name = key.to_string_lossy().to_uppercase();
            assert!(![
                "OPENAI_API_KEY",
                "DEEPSEEK_API_KEY",
                "HF_TOKEN",
                "NODE_OPTIONS",
                "TAURI_ENV_PLATFORM"
            ]
            .contains(&name.as_str()));
        }
    }
    #[test]
    fn missing_runtime() {
        assert!(runtime(tempfile::tempdir().unwrap().path()).is_err())
    }
}
