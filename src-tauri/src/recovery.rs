use super::*;
use std::os::windows::fs::MetadataExt;

// Only consider generated mixes recorded by this version. An older media folder
// can contain the only surviving copy of an import and must remain untouched.
fn candidates(db: &Connection, media: &Path, live: &[V]) -> R<Vec<(String, u64)>> {
    let mut stmt=db.prepare("SELECT key,bytes FROM mix_cache m WHERE NOT EXISTS(SELECT 1 FROM projects WHERE instr(data,m.asset)>0 OR instr(data,m.key)>0) AND NOT EXISTS(SELECT 1 FROM revisions WHERE instr(data,m.asset)>0 OR instr(data,m.key)>0) AND NOT EXISTS(SELECT 1 FROM jobs WHERE asset=m.asset AND state NOT IN ('completed','cancelled')) AND NOT EXISTS(SELECT 1 FROM json_each(?1) WHERE value=m.asset OR value=m.key)").map_err(err)?;
    let rows = stmt
        .query_map([json!(live).to_string()], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, u64>(1)?))
        })
        .map_err(err)?;
    let mut result = vec![];
    for row in rows {
        let (key, bytes) = row.map_err(err)?;
        if key.len() != 64 || !key.bytes().all(|b| b.is_ascii_hexdigit()) {
            continue;
        }
        let folder = media.join(&key);
        let path = folder.join("mix.wav");
        if [media, folder.as_path(), path.as_path()]
            .iter()
            .all(|p| fs::symlink_metadata(p).is_ok_and(|m| m.file_attributes() & 0x400 == 0))
            && fs::metadata(&path).is_ok_and(|m| m.is_file() && m.len() == bytes)
        {
            result.push((key, bytes))
        }
    }
    result.sort();
    Ok(result)
}
pub fn mixes(s: &Studio, db: &Connection, data: V, remove: bool) -> R<V> {
    let _lock = s.mix_slot.try_lock().map_err(|_| "Mix busy")?;
    let _render = s.render.try_lock().map_err(|_| "Render busy")?;
    if _render.is_some() {
        return Err("Render busy".into());
    }
    let media = s.root.join("media");
    let list = candidates(
        db,
        &media,
        data["live"].as_array().ok_or("Missing live references")?,
    )?;
    let bytes = list.iter().map(|x| x.1).sum::<u64>();
    let token = hash(json!(list).to_string());
    if remove {
        if data["token"] != token || list.is_empty() {
            return Err("Refresh the cleanup preview".into());
        }
        if rfd::MessageDialog::new()
            .set_title("Remove unused generated audio mixes?")
            .set_description(format!(
                "{} mixes, {} bytes. Original media, stems and project revisions stay on disk.",
                list.len(),
                bytes
            ))
            .set_buttons(rfd::MessageButtons::YesNo)
            .show()
            != rfd::MessageDialogResult::Yes
        {
            return Err("Cancelled".into());
        }
        for (key, _) in &list {
            fs::remove_file(media.join(key).join("mix.wav")).map_err(err)?;
            db.execute("DELETE FROM mix_cache WHERE key=?", [key])
                .map_err(err)?;
        }
    }
    Ok(json!({"count":list.len(),"bytes":bytes,"token":token}))
}
#[test]
fn preserve_live_and_revisions() {
    let db = Connection::open_in_memory().unwrap();
    migrate(&db).unwrap();
    let root = tempfile::tempdir().unwrap();
    let key = "a".repeat(64);
    let dir = root.path().join(&key);
    fs::create_dir(&dir).unwrap();
    fs::write(dir.join("mix.wav"), b"wave").unwrap();
    db.execute(
        "INSERT INTO mix_cache(key,asset,bytes) VALUES(?,'input',4)",
        [&key],
    )
    .unwrap();
    assert_eq!(candidates(&db, root.path(), &[]).unwrap().len(), 1);
    assert!(candidates(&db, root.path(), &[json!("input")])
        .unwrap()
        .is_empty());
    db.execute_batch(
        "INSERT INTO projects VALUES('p','test','{}',0);INSERT INTO revisions VALUES('p','input')",
    )
    .unwrap();
    assert!(candidates(&db, root.path(), &[]).unwrap().is_empty());
}
