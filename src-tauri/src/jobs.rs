use super::*;
pub fn recover(db: &Connection) -> R<()> {
    db.execute("UPDATE jobs SET state='interrupted',updated=unixepoch() WHERE state IN ('queued','running','waiting','cancelling')",[]).map_err(err)?;
    Ok(())
}
fn transition(db: &Connection, key: &str, to: &str, note: &str) -> R<bool> {
    let old: String = db
        .query_row("SELECT state FROM jobs WHERE id=?", [key], |r| r.get(0))
        .map_err(err)?;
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
        let ready:bool=db.query_row("SELECT NOT EXISTS(SELECT 1 FROM jobs WHERE state IN ('running','waiting','cancelling') OR (state='queued' AND rowid<(SELECT rowid FROM jobs WHERE id=?))) AND NOT EXISTS(SELECT 1 FROM jobs WHERE id=(SELECT dependency FROM jobs WHERE id=?) AND state!='completed')",[key,key],|r|r.get(0)).map_err(err)?;
        if !ready {
            return Ok(false);
        }
    }
    db.execute(
        "UPDATE jobs SET state=?,progress=?,updated=unixepoch() WHERE id=?",
        params![if to == "progress" { &old } else { to }, note, key],
    )
    .map_err(err)?;
    Ok(true)
}
#[tauri::command]
pub fn job(s: State<Studio>, action: String, data: V) -> R<V> {
    let db = s.db.lock().map_err(err)?;
    let key = data["id"].as_str().unwrap_or("");
    match action.as_str() {
        "list" => {
            let mut q=db.prepare("SELECT json_object('id',id,'project',project,'kind',kind,'state',state,'dependency',dependency,'progress',progress,'created',created) FROM jobs ORDER BY rowid DESC LIMIT 200").map_err(err)?;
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
            let key = id();
            db.execute(
                "INSERT INTO jobs(id,project,kind,state,dependency) VALUES(?,?,?,'queued',?)",
                params![key, project, kind, dep],
            )
            .map_err(err)?;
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
