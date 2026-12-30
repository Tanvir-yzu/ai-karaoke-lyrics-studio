use super::*;
pub fn recover(db: &Connection) -> R<()> {
    db.execute("UPDATE jobs SET state='interrupted',updated=unixepoch() WHERE state IN ('queued','running','waiting','cancelling')",[]).map_err(err)?;
    Ok(())
}
fn transition(db: &Connection, key: &str, to: &str, note: &str) -> R<bool> {
    let old: String = db
        .query_row("SELECT state FROM jobs WHERE id=?", [key], |r| r.get(0))
        .map_err(err)?;
    // A second click or a late progress event must not change a stopping
    // or finished job. False tells the caller no new stop is needed.
    if matches!(to, "cancelling" | "progress")
        && matches!(
            old.as_str(),
            "cancelling" | "cancelled" | "completed" | "failed" | "interrupted"
        )
    {
        return Ok(false);
    }
    if old == "cancelled" {
        return Err("Cancelled".into());
    }
    if !matches!(
        (old.as_str(), to),
        ("queued", "running" | "cancelled" | "failed")
            | (
                "running",
                "progress" | "waiting" | "completed" | "cancelling" | "cancelled" | "failed"
            )
            | (
                "waiting",
                "running" | "progress" | "completed" | "cancelling" | "failed" | "cancelled"
            )
            | ("cancelling", "completed" | "failed" | "cancelled")
    ) {
        return Err(format!("Invalid job transition {old} to {to}"));
    }
    if to == "running" && old == "queued" {
        let failed:bool=db.query_row("SELECT EXISTS(SELECT 1 FROM jobs parent JOIN jobs child ON child.dependency=parent.id WHERE child.id=? AND parent.state IN ('cancelled','interrupted','failed'))",[key],|r|r.get(0)).map_err(err)?;
        if failed {
            return Err("Prerequisite did not complete".into());
        }

        let ready:bool=db.query_row("SELECT NOT EXISTS(SELECT 1 FROM jobs WHERE state IN ('running','waiting','cancelling') OR (state='queued' AND rowid<(SELECT rowid FROM jobs WHERE id=?))) AND NOT EXISTS(SELECT 1 FROM jobs WHERE id=(SELECT dependency FROM jobs WHERE id=?) AND state!='completed')",[key,key],|r|r.get(0)).map_err(err)?;
        if !ready {
            return Ok(false);
        }
    }
    db.execute(
        "UPDATE jobs SET state=?1,progress=CASE WHEN ?2='' AND ?1 IN ('failed','cancelled','cancelling') THEN progress ELSE ?2 END,updated=unixepoch() WHERE id=?",
        params![if to == "progress" { &old } else { to }, note, key],
    )
    .map_err(err)?;
    Ok(true)
}
#[tauri::command]
pub fn job(s: State<Studio>, action: String, data: V) -> R<V> {
    let _operation = crate::updates::operation()?;
    let db = s.db.lock().map_err(err)?;
    let key = data["id"].as_str().unwrap_or("");
    match action.as_str() {
        "changed" => {
            let raw: Option<String> = db
                .query_row(
                    "SELECT data FROM projects WHERE id=(SELECT project FROM jobs WHERE id=?)",
                    [key],
                    |r| r.get(0),
                )
                .ok();
            let old: Option<String> = db
                .query_row("SELECT revision FROM jobs WHERE id=?", [key], |r| r.get(0))
                .map_err(err)?;
            Ok(json!(raw.map(hash) != old))
        }
        "list" => {
            let mut q=db.prepare("SELECT json_object('id',id,'project',project,'model',model,'asset',asset,'revision',revision,'preset',json(preset),'kind',kind,'state',state,'dependency',dependency,'progress',progress,'created',created) FROM jobs ORDER BY rowid DESC LIMIT 200").map_err(err)?;
            let entries = q
                .query_map([], |r| r.get::<_, String>(0))
                .map_err(err)?
                .map(|v| serde_json::from_str::<V>(&v.map_err(err)?).map_err(err))
                .collect::<R<Vec<_>>>()?;
            Ok(json!(entries))
        }
        "enqueue" => {
            let kind = data["kind"].as_str().ok_or("Missing job kind")?;
            if ![
                "import",
                "social",
                "analyze",
                "download",
                "import_model",
                "remove_model",
                "verify_model",
                "install",
                "separate",
                "transcribe",
                "align",
                "pinyin",
                "translate",
                "audio",
                "render",
                "motion_render",
                "export_audio",
                "match",
            ]
            .contains(&kind)
            {
                return Err("Invalid job type".into());
            }
            let project = Uuid::parse_str(data["project"].as_str().unwrap_or(""))
                .map_err(err)?
                .to_string();
            let dep = data["dependency"].as_str();
            if let Some(d) = dep {
                if !db
                    .query_row(
                        "SELECT EXISTS(SELECT 1 FROM jobs WHERE id=? AND project=?)",
                        [d, &project],
                        |r| r.get::<_, bool>(0),
                    )
                    .map_err(err)?
                {
                    return Err("Unknown dependency".into());
                }
            }
            let model = data["model"].as_str().filter(|m| {
                matches!(
                    *m,
                    "base"
                        | "tiny"
                        | "small"
                        | "medium"
                        | "large-v2"
                        | "large-v3"
                        | "large-v3-turbo"
                        | "zh"
                )
            });
            let asset = data["asset"]
                .as_str()
                .filter(|m| m.len() == 64 && m.bytes().all(|b| b.is_ascii_hexdigit()));
            let revision = db
                .query_row("SELECT data FROM projects WHERE id=?", [&project], |r| {
                    r.get::<_, String>(0)
                })
                .ok()
                .map(hash);
            let preset = if kind == "render" && data["preset"].is_object() {
                let p = &data["preset"];
                Some(json!({"width":p["width"].as_u64(),"height":p["height"].as_u64(),"fps":p["fps"].as_u64(),"bitrate":p["bitrate"].as_u64(),"masterEnd":p["masterEnd"].as_u64(),"encoder":p["encoder"].as_str().filter(|x|x.len()<24)}).to_string())
            } else {
                None
            };
            let key = id();
            db.execute(
                "INSERT INTO jobs(id,project,kind,state,dependency,model,asset,revision,preset) VALUES(?,?,?,'queued',?,?,?,?,?)",
                params![key, project, kind, dep,model,asset,revision,preset],
            ).map_err(err)?;
            Ok(json!(key))
        }
        a => {
            let text = data["note"].as_str().unwrap_or("");
            if text.len() > 160 {
                return Err("Progress too long".into());
            }
            transition(&db, key, a, text).map(V::Bool)
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn repeated_cancel_preserves_progress_and_queue_order() {
        let db = Connection::open_in_memory().unwrap();
        migrate(&db).unwrap();
        db.execute_batch("INSERT INTO jobs(id,project,kind,state) VALUES('a','p','render','running'),('b','p','align','queued')").unwrap();
        assert!(transition(&db, "a", "progress", "Frame 42").unwrap());
        assert!(transition(&db, "a", "cancelling", "").unwrap());
        assert!(!transition(&db, "a", "cancelling", "").unwrap());
        assert!(!transition(&db, "a", "progress", "Frame 43").unwrap());
        assert!(!transition(&db, "b", "running", "").unwrap());
        assert!(transition(&db, "a", "cancelled", "").unwrap());
        assert!(transition(&db, "b", "running", "").unwrap());
        assert!(!transition(&db, "a", "cancelling", "").unwrap());
        let progress: String = db
            .query_row("SELECT progress FROM jobs WHERE id='a'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(progress, "Frame 42");
        assert!(transition(&db, "a", "running", "").is_err());
    }
    #[test]
    fn failed_parent_does_not_stall_queue() {
        let db = Connection::open_in_memory().unwrap();
        migrate(&db).unwrap();
        db.execute_batch("INSERT INTO jobs(id,project,kind,state) VALUES('a','x','separate','failed'); INSERT INTO jobs(id,project,kind,state,dependency) VALUES('b','x','align','queued','a')").unwrap();
        assert!(transition(&db, "b", "running", "").is_err());
        transition(&db, "b", "failed", "").unwrap();
    }
    #[test]
    fn serial() {
        let db = Connection::open_in_memory().unwrap();
        migrate(&db).unwrap();
        db.execute_batch("INSERT INTO jobs(id,project,kind,state) VALUES('first','p','align','queued'); INSERT INTO jobs(id,project,kind,state,dependency) VALUES('second','p','translate','queued','first')").unwrap();
        assert!(!transition(&db, "second", "running", "").unwrap());
        assert!(transition(&db, "first", "running", "").unwrap());
        assert!(!transition(&db, "second", "running", "").unwrap());
        transition(&db, "first", "completed", "").unwrap();
        assert!(transition(&db, "second", "running", "").unwrap());
        transition(&db, "second", "waiting", "").unwrap();
        recover(&db).unwrap();
        assert!(transition(&db, "second", "completed", "").is_err());
        let state: String = db
            .query_row("SELECT state FROM jobs WHERE id='second'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(state, "interrupted");
    }
}
