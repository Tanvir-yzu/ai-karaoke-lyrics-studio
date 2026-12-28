use super::*;
use tauri::ipc::{InvokeBody, Request};
use tokio::process::Child;
async fn run(cmd: &mut Command) -> R<Vec<u8>> {
    let out = cmd
        .output()
        .await
        .map_err(|e| format!("Cannot launch FFmpeg or FFprobe. {e}"))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr)
            .chars()
            .take(700)
            .collect());
    }
    Ok(out.stdout)
}
fn ff(s: &Studio) -> Command {
    let mut c = s.binary("ffmpeg");
    c.args(["-v", "error", "-nostdin", "-y"]);
    c
}
const FORMATS: &str =
    "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,ogg,aac,flac,mp3,wav,avi,png_pipe,jpeg_pipe,webp_pipe";
fn input(s: &Studio, path: &Path) -> Command {
    let mut c = ff(s);
    c.args([
        "-protocol_whitelist",
        "file",
        "-format_whitelist",
        FORMATS,
        "-i",
    ])
    .arg(path);
    c
}
pub(super) async fn probe(s: &Studio, path: &Path) -> R<V> {
    let b = run(s
        .binary("ffprobe")
        .args([
            "-v",
            "error",
            "-protocol_whitelist",
            "file",
            "-format_whitelist",
            FORMATS,
            "-of",
            "json",
            "-show_format",
            "-show_streams",
        ])
        .arg(path))
    .await?;
    serde_json::from_slice(&b).map_err(err)
}
pub async fn duration(s: &Studio, path: &Path) -> R<f64> {
    probe(s, path).await?["format"]["duration"]
        .as_str()
        .ok_or("Missing duration")?
        .parse()
        .map_err(err)
}
pub async fn audio_upload(s: &Studio, path: &Path, offset: u64) -> R<Vec<u8>> {
    run(ff(s)
        .args([
            "-protocol_whitelist",
            "file",
            "-f",
            "wav",
            "-ss",
            &offset.to_string(),
            "-t",
            "600",
            "-i",
        ])
        .arg(path)
        .args([
            "-ac", "1", "-ar", "16000", "-b:a", "64k", "-f", "mp3", "pipe:1",
        ]))
    .await
}
async fn convert(s: &Studio, path: &Path, dest: &Path, args: &[&str]) -> R<()> {
    if dest.is_file() {
        return Ok(());
    }
    let tmp = dest.with_file_name(format!(
        "{}.{}",
        id(),
        dest.extension().unwrap().to_string_lossy()
    ));
    let result = run(input(s, path).args(args).arg(&tmp)).await;
    if result.is_err() && tmp.exists() {
        fs::remove_file(&tmp).map_err(err)?;
    }
    result?;
    fs::rename(tmp, dest).map_err(err)
}
#[tauri::command]
pub async fn import_media(s: State<'_, Studio>, drop_files: bool) -> R<Vec<V>> {
    let work = prepare_media(s.clone(), drop_files);
    tokio::select! { result=work=>result,_=s.cloud_stop.notified()=>Err("Cancelled".into())}
}
async fn prepare_media(s: State<'_, Studio>, drop_files: bool) -> R<Vec<V>> {
    const EXTENSIONS: &[&str] = &[
        "mp3", "wav", "flac", "aac", "m4a", "ogg", "mp4", "mov", "mkv", "webm", "avi", "png",
        "jpg", "jpeg", "webp",
    ];
    let paths = if let Some(d) = smoke() {
        vec![d.join("中文.wav"), d.join("night.mp4")]
    } else if drop_files {
        std::mem::take(&mut *s.dropped.lock().map_err(err)?)
    } else {
        rfd::AsyncFileDialog::new()
            .add_filter("Media", EXTENSIONS)
            .pick_files()
            .await
            .unwrap_or_default()
            .into_iter()
            .map(|p| p.path().to_owned())
            .collect()
    };
    prepare(&s, paths, EXTENSIONS).await
}
pub(super) async fn prepare(s: &Studio, paths: Vec<PathBuf>, extensions: &[&str]) -> R<Vec<V>> {
    let mut assets = vec![];
    for path in paths {
        let ext = path
            .extension()
            .unwrap_or_default()
            .to_string_lossy()
            .to_lowercase();
        if !extensions.contains(&ext.as_str()) || !path.is_file() {
            return Err("Unsupported media".into());
        }
        let file = path.clone();
        let key = tokio::task::spawn_blocking(move || -> R<String> {
            use sha2::{Digest, Sha256};
            let mut h = Sha256::new();
            std::io::copy(&mut fs::File::open(file).map_err(err)?, &mut h).map_err(err)?;
            Ok(format!("{:x}", h.finalize()))
        })
        .await
        .map_err(err)??;
        let dir = s.folder(&key)?;
        fs::create_dir_all(&dir).map_err(err)?;
        let info = probe(s, &path).await?;
        let streams = info["streams"].as_array().ok_or("Missing streams")?;
        let audio = streams.iter().find(|a| a["codec_type"] == "audio");
        let video = streams
            .iter()
            .find(|a| a["codec_type"] == "video" && a["disposition"]["attached_pic"] != 1);
        let image = ["jpg", "jpeg", "png", "webp"].contains(&ext.as_str());
        let mut duration = info["format"]["duration"]
            .as_str()
            .and_then(|x| x.parse::<f64>().ok())
            .unwrap_or_default();
        if !image && !(0.01..=14400.).contains(&duration) {
            return Err("Choose media up to four hours".into());
        }
        let wav = dir.join("audio.wav");
        let mut peaks = Vec::new();
        let report = |step: &str| -> R<()> {
            s.db.lock().map_err(err)?.execute("UPDATE jobs SET progress=?,updated=unixepoch() WHERE kind='import' AND state='running'",[step]).map_err(err)?;
            Ok(())
        };
        if audio.is_some() {
            report("Extracting stereo WAV")?;
            convert(
                s,
                &path,
                &wav,
                &["-vn", "-ac", "2", "-ar", "44100", "-c:a", "pcm_s16le"],
            )
            .await?;
            duration = probe(s, &wav).await?["format"]["duration"]
                .as_str()
                .ok_or("No audio duration")?
                .parse()
                .map_err(err)?;
            report("Measuring waveform")?;
            let bytes =
                run(input(s, &wav).args(["-ac", "1", "-ar", "1000", "-f", "s16le", "pipe:1"]))
                    .await?;
            for part in bytes.chunks(2 * (bytes.len() / 8000).max(1)) {
                peaks.push(
                    part.as_chunks::<2>()
                        .0
                        .iter()
                        .map(|b| i16::from_le_bytes([b[0], b[1]]).unsigned_abs())
                        .max()
                        .unwrap_or(0),
                )
            }
        }
        let thumb = dir.join("thumb.jpg");
        let src = if video.is_some() {
            report("Preparing proxy")?;
            let src = dir.join(if image { "image.jpg" } else { "preview.mp4" });
            if image {
                convert(s, &path, &src, &["-frames:v", "1", "-q:v", "2"]).await?
            } else {
                convert(
                    s,
                    &path,
                    &src,
                    &[
                        "-an",
                        "-vf",
                        "scale='min(1920,iw)':-2,pad=ceil(iw/2)*2:ceil(ih/2)*2",
                        "-c:v",
                        "libx264",
                        "-pix_fmt",
                        "yuv420p",
                        "-g",
                        "30",
                        "-preset",
                        "veryfast",
                        "-crf",
                        "17",
                    ],
                )
                .await?
            }
            report("Preparing thumbnail")?;
            convert(s, &src, &thumb, &["-frames:v", "1", "-vf", "scale=360:-2"]).await?;
            src
        } else {
            wav
        };
        assets.push(json!({"id":key,"name":path.file_name().unwrap().to_string_lossy(),"dir":dir,"thumb":thumb,"src":src,"audio":audio,"video":video,"peaks":peaks,"format":info["format"],"duration":(duration*1e6).round() as u64,"kind":if image{"image"}else if video.is_some(){"video"}else{"audio"}}));
    }
    Ok(assets)
}
const CODECS: [&str; 5] = ["libx264", "h264_nvenc", "h264_qsv", "h264_amf", "libx265"];
#[tauri::command]
pub async fn encoders(s: State<'_, Studio>) -> R<Vec<String>> {
    let mut found = vec![];
    for name in CODECS {
        if run(ff(&s).args([
            "-f",
            "lavfi",
            "-i",
            "color=size=720x1280:rate=30",
            "-frames:v",
            "3",
            "-c:v",
            name,
            "-f",
            "null",
            "-",
        ]))
        .await
        .is_ok()
        {
            found.push(name.to_owned())
        }
    }
    Ok(found)
}
#[derive(serde::Deserialize)]
pub struct Export {
    #[serde(default)]
    clips: Vec<mix::Clip>,
    asset: String,
    width: u32,
    height: u32,
    fps: u32,
    encoder: String,
    bitrate: u32,
}
pub struct Render {
    child: Child,
    path: PathBuf,
    temp: PathBuf,
    count: u32,
    config: Export,
}
#[tauri::command]
pub async fn begin(s: State<'_, Studio>, mut config: Export) -> R<bool> {
    let clips = std::mem::take(&mut config.clips);
    let c = &config;
    if !CODECS.contains(&c.encoder.as_str())
        || ![24, 25, 30, 60].contains(&c.fps)
        || !(1..=100).contains(&c.bitrate)
        || [c.width, c.height]
            .iter()
            .any(|x| !(128..=3840).contains(x) || x % 2 != 0)
    {
        return Err("Invalid preset".into());
    }
    let audio = mix::mix(s.clone(), c.asset.clone(), clips).await?;
    if !audio.exists() {
        return Err("Missing audio".into());
    }
    let dir = if let Some(d) = smoke() {
        d
    } else {
        let Some(d) = rfd::AsyncFileDialog::new()
            .set_title("Choose export folder")
            .pick_folder()
            .await
        else {
            return Ok(false);
        };
        d.path().to_owned()
    };
    let mut slot = s.render.lock().await;
    if slot.is_some() {
        return Err("Export busy".into());
    }
    let token = id();
    let path = dir.join(format!("Karaoke-{token}.mp4"));
    let temp = dir.join(format!(".{token}.partial.mp4"));
    let child = ff(&s)
        .args([
            "-f",
            "image2pipe",
            "-framerate",
            &c.fps.to_string(),
            "-vcodec",
            "mjpeg",
            "-i",
            "pipe:0",
            "-protocol_whitelist",
            "file",
            "-f",
            "wav",
            "-i",
        ])
        .arg(audio)
        .args([
            "-map",
            "0:v",
            "-map",
            "1:a",
            "-pix_fmt",
            "yuv420p",
            "-c:v",
            &c.encoder,
            "-b:v",
            &format!("{}M", c.bitrate),
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-movflags",
            "+faststart",
            "-shortest",
        ])
        .arg(&temp)
        .stdin(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(err)?;
    *slot = Some(Render {
        child,
        path,
        temp,
        count: 0,
        config,
    });
    Ok(true)
}
#[tauri::command]
pub async fn frame(s: State<'_, Studio>, request: Request<'_>) -> R<()> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected binary frame".into());
    };
    if bytes.len() > 32_000_000 || !bytes.starts_with(&[255, 216]) {
        return Err("Invalid frame".into());
    }
    let mut slot = s.render.lock().await;
    let r = slot.as_mut().ok_or("No export")?;
    r.child
        .stdin
        .as_mut()
        .ok_or("Closed encoder")?
        .write_all(bytes)
        .await
        .map_err(err)?;
    r.count += 1;
    Ok(())
}
#[tauri::command]
pub async fn finish(s: State<'_, Studio>, abort: bool) -> R<V> {
    let mut r = s.render.lock().await.take().ok_or("No export")?;
    if abort {
        let _ = r.child.kill().await;
    }
    let result = async {
        let out = r.child.wait_with_output().await.map_err(err)?;
        if abort {
            return Ok(V::Null);
        }
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr)
                .chars()
                .take(500)
                .collect());
        }
        let info = probe(&s, &r.temp).await?;
        let streams = info["streams"].as_array().ok_or("No output")?;
        let len: f64 = info["format"]["duration"]
            .as_str()
            .unwrap_or("0")
            .parse()
            .map_err(err)?;
        let c = &r.config;
        if !streams.iter().any(|x| x["codec_type"] == "audio")
            || !streams.iter().any(|x| {
                x["width"] == c.width
                    && x["height"] == c.height
                    && x["r_frame_rate"] == format!("{}/1", c.fps)
            })
            || (len - r.count as f64 / c.fps as f64).abs() > 0.12
        {
            return Err("Stream or duration check failed".into());
        }
        fs::rename(&r.temp, &r.path).map_err(err)?;
        let detail = json!({"path":r.path,"seconds":len,"frames":r.count});
        s.record("export", &detail)?;
        Ok(detail)
    }
    .await;
    if r.temp.exists() {
        fs::remove_file(&r.temp).map_err(err)?
    }
    result
}
