use super::*;
#[derive(serde::Deserialize, serde::Serialize)]
pub struct Clip {
    asset: String,
    kind: String,
    start: u64,
    end: u64,
    offset: u64,
    volume: u32,
    #[serde(default)]
    fade: u64,
}
fn filters(clips: &[Clip]) -> R<String> {
    if clips.is_empty() || clips.len() > 128 {
        return Err("Invalid mix".into());
    }
    let mut spec = String::new();
    let mut labels = String::new();
    for (i, c) in clips.iter().enumerate() {
        if c.end <= c.start || c.end > 14_400_000_000 || c.offset > 14_400_000_000 || c.volume > 200
        {
            return Err("Invalid clip".into());
        }
        let start = c.offset as f64 / 1e6;
        let duration = (c.end - c.start) as f64 / 1e6;
        if c.fade > (c.end - c.start) / 2 {
            return Err("Fade exceeds clip".into());
        }
        let d = c.fade as f64 / 1e6;
        let fade = if c.fade == 0 {
            String::new()
        } else {
            format!("afade=t=in:d={d},afade=t=out:st={}:d={d},", duration - d)
        };
        let gain = c.volume as f64 / 100.;
        let samples = (c.start * 44100 + 500000) / 1000000;
        spec+=&format!("[{}:a]atrim=start={start}:duration={duration},asetpts=PTS-STARTPTS,volume={gain},{fade}adelay={samples}S:all=1[c{i}];",i+1);
        labels += &format!("[c{i}]")
    }
    Ok(format!(
        "{spec}[0:a]volume=0[clock];[clock]{labels}amix=inputs={}:duration=first:normalize=0[out]",
        clips.len() + 1
    ))
}
#[tauri::command]
pub async fn mix(
    s: State<'_, Studio>,
    asset: String,
    clips: Vec<Clip>,
    master: Option<master::Master>,
) -> R<PathBuf> {
    let _operation = crate::updates::operation()?;
    let work = render(&s, asset, clips, master);
    tokio::select! {r=work=>r,_=s.cloud_stop.notified()=>Err("Cancelled".into())}
}
pub async fn render(
    s: &Studio,
    asset: String,
    clips: Vec<Clip>,
    master: Option<master::Master>,
) -> R<PathBuf> {
    let file = match master.as_ref().map(|m| m.stem.as_str()) {
        None | Some("audio") => "audio.wav",
        Some("vocals") => "vocals.wav",
        Some("instrumental") => "instrumental.wav",
        _ => return Err("Invalid audio source".into()),
    };
    let original = s
        .folder(&asset)?
        .join(if clips.is_empty() { file } else { "audio.wav" });
    if clips.is_empty() && master.is_none() {
        return Ok(original);
    }
    let key = hash(format!(
        "mix-v2/{asset}/{}",
        serde_json::to_string(&(&clips, &master)).map_err(err)?
    ));
    let dir = s.folder(&key)?;
    fs::create_dir_all(&dir).map_err(err)?;
    let dest = dir.join("mix.wav");
    if dest.exists() {
        return Ok(dest);
    }
    let _slot = s.mix_slot.lock().await;
    if dest.exists() {
        return Ok(dest);
    }
    let mut filter = if clips.is_empty() {
        "[0:a]anull[out]".to_string()
    } else {
        filters(&clips)?
    };
    if let Some(master) = master {
        let fx = master.filter(media::duration(s, &original).await?)?;
        filter = filter.replace("[out]", &format!(",{fx}[out]"));
    }
    let mut cmd = s.binary("ffmpeg");
    cmd.args([
        "-nostdin",
        "-v",
        "error",
        "-protocol_whitelist",
        "file",
        "-f",
        "wav",
        "-i",
    ])
    .arg(original);
    for clip in &clips {
        let file = match clip.kind.as_str() {
            "audio" => "audio.wav",
            "vocals" => "vocals.wav",
            "instrumental" => "instrumental.wav",
            _ => return Err("Invalid track".into()),
        };
        cmd.args(["-protocol_whitelist", "file", "-f", "wav", "-i"])
            .arg(s.folder(&clip.asset)?.join(file));
    }
    let tmp = tempfile::Builder::new()
        .suffix(".wav")
        .tempfile_in(&dir)
        .map_err(err)?
        .into_temp_path();
    let result = cmd
        .args([
            "-filter_complex",
            &filter,
            "-map",
            "[out]",
            "-ac",
            "2",
            "-ar",
            "44100",
            "-y",
        ])
        .arg(&tmp)
        .output()
        .await
        .map_err(err)?;
    if !result.status.success() {
        return Err("Mix failed. Check media and separated stems.".into());
    }
    tmp.persist(&dest).map_err(err)?;
    let bytes = fs::metadata(&dest).map_err(err)?.len();
    s.db.lock()
        .map_err(err)?
        .execute(
            "INSERT OR REPLACE INTO mix_cache(key,asset,bytes) VALUES(?,?,?)",
            params![key, asset, bytes],
        )
        .map_err(err)?;
    Ok(dest)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn clip_clock() {
        let c = Clip {
            kind: "audio".into(),
            asset: "".into(),
            start: 500000,
            end: 1500000,
            offset: 200000,
            volume: 75,
            fade: 0,
        };
        let f = filters(&[c]).unwrap();
        assert!(f.contains("adelay=22050S"));
        assert!(f.contains("start=0.2:duration=1"));
        assert!(f.contains("volume=0.75"))
    }
}
