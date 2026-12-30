use super::*;
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
const LIMIT: u64 = 8 * 1024 * 1024 * 1024;
const MAX_JSON: u64 = 32_000_000;
const NAMES: [&str; 6] = [
    "audio.wav",
    "preview.mp4",
    "image.jpg",
    "thumb.jpg",
    "vocals.wav",
    "instrumental.wav",
];
fn valid(k: &str) -> bool {
    k.len() == 64 && k.bytes().all(|b| b.is_ascii_hexdigit())
}
fn assets(v: &V) -> R<Vec<String>> {
    if v["version"] != 1 {
        return Err("Unsupported project version".into());
    }
    let a = v["assets"].as_array().ok_or("No media inventory")?;
    if a.len() > 128 {
        return Err("More than 128 assets".into());
    }
    let mut seen = std::collections::HashSet::new();
    a.iter()
        .map(|x| {
            let k = x["id"].as_str().ok_or("Invalid ID")?;
            if !valid(k) || !seen.insert(k) {
                return Err("Invalid or duplicate media reference".into());
            }
            Ok(k.to_string())
        })
        .collect()
}
fn safe(v: &V) -> bool {
    match v {
        V::Object(o) => o.iter().all(|(k, x)| {
            ![
                "key",
                "apikey",
                "api_key",
                "access_token",
                "secret",
                "password",
                "authorization",
                "credentials",
                "base",
                "token",
                "__proto__",
                "constructor",
                "prototype",
            ]
            .contains(&k.to_lowercase().as_str())
                && safe(x)
        }),
        V::Array(a) => a.iter().all(safe),
        _ => true,
    }
}
fn copy(source: &mut impl Read, dest: &mut impl Write, n: u64) -> R<[u8; 32]> {
    let mut hash = Sha256::new();
    let mut left = n;
    let mut buf = vec![0; 65536];
    while left > 0 {
        let n = left.min(65536) as usize;
        source.read_exact(&mut buf[..n]).map_err(err)?;
        hash.update(&buf[..n]);
        dest.write_all(&buf[..n]).map_err(err)?;
        left -= n as u64;
    }
    Ok(hash.finalize().into())
}
fn append(file: &mut fs::File, src: &mut impl Read, n: u64) -> R<()> {
    file.write_all(&n.to_le_bytes()).map_err(err)?;
    let digest = copy(src, file, n)?;
    file.write_all(&digest).map_err(err)
}
fn length(file: &mut fs::File, max: u64) -> R<u64> {
    let mut b = [0; 8];
    file.read_exact(&mut b).map_err(err)?;
    let n = u64::from_le_bytes(b);
    if n > max {
        return Err("Archive size limit".into());
    }
    Ok(n)
}
fn read_part(file: &mut fs::File, out: &mut impl Write, n: u64) -> R<()> {
    let actual = copy(file, out, n)?;
    let mut expected = [0; 32];
    file.read_exact(&mut expected).map_err(err)?;
    if actual != expected {
        return Err("Archive integrity check failed".into());
    }
    Ok(())
}
fn pack(root: &Path, output: &Path, project: &V, include: bool) -> R<()> {
    let ids = assets(project)?;
    if !safe(project) {
        return Err("Unexpected sensitive fields".into());
    }
    let mut file =
        tempfile::NamedTempFile::new_in(output.parent().ok_or("No destination")?).map_err(err)?;
    let raw = serde_json::to_vec(&json!({"project":project,"include":include})).map_err(err)?;
    if raw.len() as u64 > MAX_JSON {
        return Err("Project metadata too large".into());
    }
    let mut remaining = LIMIT - MAX_JSON - 65536;
    file.write_all(b"AKLS0001").map_err(err)?;
    append(file.as_file_mut(), &mut raw.as_slice(), raw.len() as u64)?;
    if include {
        for (idx, key) in ids.iter().enumerate() {
            let a = &project["assets"][idx];
            for name in NAMES {
                let src = root.join(key).join(name);
                let selected = match name {
                    "audio.wav" => a["audio"].is_object(),
                    "preview.mp4" => a["kind"] == "video",
                    "image.jpg" => a["kind"] == "image",
                    "thumb.jpg" => a["video"].is_object(),
                    _ => a["stems"] == true,
                };
                if !selected {
                    append(file.as_file_mut(), &mut std::io::empty(), 0)?;
                    continue;
                }
                if !src
                    .canonicalize()
                    .map_err(err)?
                    .starts_with(root.canonicalize().map_err(err)?)
                {
                    return Err("Unexpected source location".into());
                }
                let mut input = fs::File::open(src).map_err(err)?;
                let n = input.metadata().map_err(err)?.len();
                remaining = remaining.checked_sub(n).ok_or("Archive exceeds 8 GiB")?;
                append(file.as_file_mut(), &mut input, n)?;
            }
        }
    }
    file.as_file().sync_all().map_err(err)?;
    file.persist_noclobber(output).map_err(err)?;
    Ok(())
}
fn verify_member(path: &Path, name: &str) -> R<()> {
    let mut prefix = [0; 12];
    fs::File::open(path)
        .map_err(err)?
        .read_exact(&mut prefix)
        .map_err(err)?;
    let ok = match name {
        "preview.mp4" => &prefix[4..8] == b"ftyp",
        "image.jpg" | "thumb.jpg" => prefix.starts_with(&[255, 216, 255]),
        _ => (&prefix[..4] == b"RIFF" || &prefix[..4] == b"RF64") && &prefix[8..12] == b"WAVE",
    };
    if !ok {
        return Err(format!("Unexpected format for {name}"));
    }
    Ok(())
}
fn unpack(root: &Path, input: &Path) -> R<V> {
    let mut file = fs::File::open(input).map_err(err)?;
    if file.metadata().map_err(err)?.len() > LIMIT {
        return Err("Archive exceeds 8 GiB".into());
    }
    let mut magic = [0; 8];
    file.read_exact(&mut magic).map_err(err)?;
    if magic != *b"AKLS0001" {
        return Err("Unknown archive format".into());
    }
    let n = length(&mut file, MAX_JSON)?;
    let mut raw = Vec::new();
    read_part(&mut file, &mut raw, n)?;
    let mut v: V = serde_json::from_slice(&raw).map_err(err)?;
    let include = v["include"].as_bool().ok_or("Missing archive flag")?;
    let project = &mut v["project"];
    if !safe(project) {
        return Err("Unexpected fields".into());
    }
    let ids = assets(project)?;
    let stage = tempfile::tempdir_in(root).map_err(err)?;
    let mut moves = vec![];
    for (i, old) in ids.iter().enumerate() {
        let key = if include { hash(id()) } else { old.clone() };
        let dir = root.join(&key);
        let staging = stage.path().join(&key);
        if include {
            fs::create_dir(&staging).map_err(err)?;
            let asset = &project["assets"][i];
            for name in NAMES {
                let required = match name {
                    "audio.wav" => asset["audio"].is_object(),
                    "preview.mp4" => asset["kind"] == "video",
                    "image.jpg" => asset["kind"] == "image",
                    "thumb.jpg" => asset["video"].is_object(),
                    _ => asset["stems"] == true,
                };
                let len = length(&mut file, LIMIT)?;
                if required != (len > 0) {
                    return Err(format!("Unexpected inventory for {name}"));
                }
                if len == 0 {
                    read_part(&mut file, &mut std::io::sink(), 0)?
                } else {
                    let mut output = fs::File::create_new(staging.join(name)).map_err(err)?;
                    read_part(&mut file, &mut output, len)?;
                    drop(output);
                    verify_member(&staging.join(name), name)?;
                }
            }
            moves.push((staging, dir.clone()))
        }
        let a = &mut project["assets"][i];
        let filename = match a["kind"].as_str() {
            Some("video") => "preview.mp4",
            Some("image") => "image.jpg",
            Some("audio") => "audio.wav",
            _ => return Err("Invalid asset type".into()),
        };
        a["dir"] = json!(dir);
        a["src"] = json!(dir.join(filename));
        a["thumb"] = json!(dir.join("thumb.jpg"));
        a["id"] = json!(key);
        for field in ["audio", "visual"] {
            if project[field] == *old {
                project[field] = json!(key)
            }
        }
        if let Some(motion) = project.get_mut("motion") {
            if motion["audio"] == *old {
                motion["audio"] = json!(key);
            }
            if let Some(tracks) = motion["tracks"].as_array_mut() {
                for t in tracks {
                    if t["asset"] == *old {
                        t["asset"] = json!(key);
                    }
                }
            }
            if let Some(scenes) = motion["scenes"].as_array_mut() {
                for scene in scenes {
                    if let Some(list) = scene["assetIds"].as_array_mut() {
                        for item in list {
                            if *item == *old {
                                *item = json!(key);
                            }
                        }
                    }
                }
            }
        }
        if let Some(layers) = project["layers"].as_array_mut() {
            for layer in layers {
                if layer["asset"] == *old {
                    layer["asset"] = json!(key)
                }
            }
        }
    }
    if file.read(&mut [0]).map_err(err)? != 0 {
        return Err("Trailing archive data".into());
    }
    for (from, to) in moves {
        fs::rename(from, to).map_err(err)?
    }
    project["id"] = json!(id());
    Ok(project.take())
}
#[tauri::command]
pub async fn archive(s: State<'_, Studio>, action: String, data: V) -> R<V> {
    let _operation = crate::updates::operation()?;
    let root = s.root.join("media");
    let dialog = rfd::AsyncFileDialog::new().add_filter("Karaoke project", &["akls"]);
    #[cfg(debug_assertions)]
    if action == "fixture" {
        if let Some(d) = smoke() {
            return unpack(
                &root,
                &d.join(if data["multilingual"] == true {
                    "Multilingual.akls"
                } else {
                    "song.akls"
                }),
            );
        }
    }
    #[cfg(debug_assertions)]
    if action == "exercise" && smoke().is_some() {
        let temp = tempfile::tempdir().map_err(err)?;
        let path = temp.path().join("case.akls");
        pack(&root, &path, &data, true)?;
        return unpack(&root, &path);
    }
    match action.as_str() {
        "save" => {
            let Some(f) = dialog.set_file_name("Project.akls").save_file().await else {
                return Ok(V::Null);
            };
            let path = f.path().with_extension("akls");
            tokio::task::spawn_blocking(move || {
                pack(&root, &path, &data["project"], data["include"] == true)
            })
            .await
            .map_err(err)??;
            Ok(json!(true))
        }
        "open" => {
            let Some(f) = dialog.pick_file().await else {
                return Ok(V::Null);
            };
            tokio::task::spawn_blocking(move || unpack(&root, f.path()))
                .await
                .map_err(err)?
        }
        "missing" => {
            let mut missing = vec![];
            for (i, k) in assets(&data)?.iter().enumerate() {
                let a = &data["assets"][i];
                let d = root.join(k);
                if (a["audio"].is_object() && !d.join("audio.wav").is_file())
                    || (a["kind"] == "image" && !d.join("image.jpg").is_file())
                    || (a["kind"] == "video" && !d.join("preview.mp4").is_file())
                {
                    missing.push(k.clone())
                }
            }
            Ok(json!(missing))
        }
        _ => Err("Unknown archive action".into()),
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    #[ignore = "Needs the user's private local projects"]
    fn local_translations() {
        let d = tempfile::tempdir().unwrap();
        let source = Path::new(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .unwrap()
            .join(".local");
        let a = unpack(d.path(), &source.join("song.akls")).unwrap();
        let b = unpack(d.path(), &source.join("Multilingual.akls")).unwrap();
        let lines = a["lines"].as_array().unwrap();
        assert_eq!(lines.len(), 40);
        assert_eq!(b["lines"].as_array().unwrap().len(), lines.len());
        for (i, line) in lines.iter().enumerate() {
            let mut new = b["lines"][i].clone();
            for lang in ["Bengali", "English"] {
                assert!(new["translations"][lang]
                    .as_str()
                    .is_some_and(|v| !v.is_empty()))
            }
            new["translations"] = line["translations"].clone();
            assert!(new == *line, "Unexpected mutation at row {i}");
        }
        for name in ["audio.wav", "instrumental.wav", "vocals.wav"] {
            let read = |p: &V| {
                hash(
                    fs::read(Path::new(p["assets"][0]["dir"].as_str().unwrap()).join(name))
                        .unwrap(),
                )
            };
            assert_eq!(read(&a), read(&b));
        }
    }
    #[test]
    fn portable() {
        let d = tempfile::tempdir().unwrap();
        let root = d.path();
        let k = hash("file");
        fs::create_dir(root.join(&k)).unwrap();
        fs::write(root.join(&k).join("audio.wav"), b"RIFF0000WAVEtest bytes").unwrap();
        let v = json!({"version":1,"audio":k,"motion":{"audio":k,"tracks":[{"asset":k}],"scenes":[{"assetIds":[k]}]},"assets":[{"id":k,"kind":"audio","audio":{}}],"lines":[{"text":"歌曲"}]});
        let path = root.join("test.akls");
        pack(root, &path, &v, true).unwrap();
        let copy = unpack(root, &path).unwrap();
        assert_eq!(copy["lines"], v["lines"]);
        assert_ne!(copy["audio"], k);
        assert_eq!(copy["motion"]["audio"], copy["audio"]);
        assert_eq!(copy["motion"]["tracks"][0]["asset"], copy["audio"]);
        assert_eq!(copy["motion"]["scenes"][0]["assetIds"][0], copy["audio"]);
        assert_eq!(
            fs::read(copy["assets"][0]["src"].as_str().unwrap()).unwrap(),
            b"RIFF0000WAVEtest bytes"
        );
        fs::write(root.join(&k).join("audio.wav"), b"not valid WAV content").unwrap();
        let bad = root.join("bad.akls");
        pack(root, &bad, &v, true).unwrap();
        assert!(unpack(root, &bad).is_err());
        let mut bytes = fs::read(&path).unwrap();
        *bytes.last_mut().unwrap() ^= 1;
        fs::write(&path, bytes).unwrap();
        assert!(unpack(root, &path).is_err());
        assert!(assets(&json!({"version":1,"assets":[{"id":"../bad"}]})).is_err());
        assert!(!safe(&json!({"layers":[{"apiKey":"bad"}]})));
    }
}
