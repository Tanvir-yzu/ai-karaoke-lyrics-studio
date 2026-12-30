use super::*;
use rusqlite::OptionalExtension;
pub const PLATFORMS: [&str; 3] = ["Facebook", "Instagram", "YouTube"];
pub const MODES: [&str; 4] = ["Assisted", "Smart", "API", "Browser Automation"];
pub fn field<'a>(v: &'a V, k: &str) -> R<&'a str> {
    v[k].as_str()
        .filter(|x| !x.is_empty())
        .ok_or_else(|| format!("Missing {k}"))
}
pub fn uuid(v: &V, k: &str) -> R<String> {
    Ok(Uuid::parse_str(field(v, k)?).map_err(err)?.to_string())
}
pub fn json_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<String> {
    row.get(0)
}
pub fn list(db: &Connection, query: &str) -> R<V> {
    let mut q = db.prepare(query).map_err(err)?;
    let rows = q
        .query_map([], json_row)
        .map_err(err)?
        .map(|r| serde_json::from_str::<V>(&r.map_err(err)?).map_err(err))
        .collect::<R<Vec<_>>>()?;
    Ok(V::Array(rows))
}
pub fn accounts(db: &Connection) -> R<V> {
    list(db,"SELECT json_object('id',id,'label',label,'platform',platform,'mode',mode,'remote',remote,'browser',browser) FROM publish_accounts ORDER BY created DESC")
}
pub fn account(db: &Connection, id: &str) -> R<V> {
    accounts(db)?
        .as_array()
        .unwrap()
        .iter()
        .find(|a| a["id"] == id)
        .cloned()
        .ok_or("Reconnect the publishing account".into())
}
pub fn jobs(db: &Connection) -> R<V> {
    list(db,"SELECT json_object('id',j.id,'project',j.project,'media',j.media,'digest',j.digest,'submitted',EXISTS(SELECT 1 FROM publish_events e WHERE e.job=j.id AND e.state='Publishing' AND e.rowid>coalesce((SELECT max(rowid) FROM publish_events WHERE job=j.id AND state='Processing Video'),0)),'actor',j.actor,'account',j.account,'platform',j.platform,'mode',j.mode,'label',j.label,'body',json(j.body),'state',j.state,'due',j.due,'priority',j.priority,'paused',j.paused,'attempts',j.attempts,'error',j.error,'remote',j.remote,'url',j.url,'progress',json(j.progress),'created',j.created,'updated',j.updated,'path',m.path,'thumb',json_extract(m.info,'$.thumb')) FROM publish_jobs j JOIN publish_media m ON j.media=m.id ORDER BY j.priority DESC,j.created DESC,j.rowid DESC")
}
pub fn job(db: &Connection, key: &str) -> R<V> {
    let raw=db.query_row("SELECT json_object('id',id,'media',media,'progress',json(progress),'actor',actor,'account',account,'mode',mode,'platform',platform,'label',label,'digest',digest,'state',state,'body',json(body),'remote',remote,'paused',paused,'due',due) FROM publish_jobs WHERE id=?",[key],json_row).map_err(err)?;
    serde_json::from_str(&raw).map_err(err)
}
fn allowed(old: &str, next: &str) -> bool {
    matches!(
        (old, next),
        ("Draft" | "Retry Pending", "Queued")
            | (
                "Queued",
                "Validating Media" | "Draft" | "Waiting for User Review"
            )
            | (
                "Validating Media",
                "Preparing Upload" | "Waiting for Browser"
            )
            | (
                "Waiting for Browser",
                "Waiting for User Review" | "Login Required"
            )
            | ("Login Required", "Waiting for Browser" | "Retry Pending")
            | ("Preparing Upload", "Uploading" | "Login Required")
            | (
                "Uploading",
                "Processing Video" | "Upload Stalled" | "Waiting for Network"
            )
            | (
                "Upload Stalled" | "Waiting for Network",
                "Uploading" | "Processing Video" | "Waiting for Network"
            )
            | ("Processing Video", "Ready to Publish")
            | ("Ready to Publish", "Publishing")
            | ("Publishing", "Processing Video" | "Published" | "Scheduled")
            | (
                "Waiting for User Review" | "Verification Required" | "Scheduled",
                "Published"
            )
            | (
                "Failed" | "Cancelled" | "Waiting for User Review",
                "Retry Pending"
            )
            | (
                "Verification Required",
                "Processing Video" | "Ready to Publish" | "Validating Media"
            )
    ) || (old != "Published" && old != next && matches!(next, "Verification Required" | "Failed"))
        || (next == "Cancelled"
            && matches!(
                old,
                "Queued"
                    | "Draft"
                    | "Retry Pending"
                    | "Waiting for User Review"
                    | "Verification Required"
                    | "Processing Video"
                    | "Scheduled"
                    | "Failed"
                    | "Login Required"
                    | "Ready to Publish"
            ))
}
pub fn transition(db: &Connection, key: &str, to: &str, note: &str) -> R<()> {
    update(db, key, to, note, &json!({}))
}
pub fn update(db: &Connection, key: &str, to: &str, note: &str, patch: &V) -> R<()> {
    let tx = db.unchecked_transaction().map_err(err)?;
    let old: String = tx
        .query_row("SELECT state FROM publish_jobs WHERE id=?", [key], json_row)
        .map_err(err)?;
    if old != to && !allowed(&old, to) {
        return Err(format!("Cannot move {old} to {to}"));
    }
    if to == "Published"
        && (patch["evidence"].as_str().is_none_or(str::is_empty)
            || patch["url"].as_str().is_none_or(str::is_empty))
    {
        return Err("Publication evidence required".into());
    }
    tx.execute(
        "UPDATE publish_jobs SET state=?1,error=?2,updated=unixepoch(),
        attempts=attempts+(?1='Retry Pending' AND state<>?1),
        remote=coalesce(?3,remote),url=coalesce(?4,url),
        progress=json_patch(json_remove(progress,'$.approved','$.retryIn'),?5) WHERE id=?6",
        params![
            to,
            note,
            patch["remote"].as_str(),
            patch["url"].as_str(),
            patch.to_string(),
            key
        ],
    )
    .map_err(err)?;
    if old != to {
        tx.execute(
            "INSERT INTO publish_events(job,state) VALUES(?,?)",
            params![key, to],
        )
        .map_err(err)?;
    }
    tx.commit().map_err(err)
}
pub fn submitted(db: &Connection, key: &str) -> R<bool> {
    db.query_row(
        "SELECT EXISTS(SELECT 1 FROM publish_events WHERE job=?1 AND state='Publishing' AND rowid>coalesce((SELECT max(rowid) FROM publish_events WHERE job=?1 AND state='Processing Video'),0))",
        [key],
        |r| r.get(0),
    )
    .map_err(err)
}
pub fn recover(db: &Connection) -> R<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS publisher_settings(id INTEGER PRIMARY KEY CHECK(id=1), workers INTEGER NOT NULL DEFAULT 1);
 CREATE INDEX IF NOT EXISTS publishing_evidence ON publish_events(job,state);
 INSERT OR IGNORE INTO publisher_settings(id) VALUES(1);
 UPDATE publish_jobs SET state='Verification Required' ,error='Interrupted. Check the platform before any further action.',updated=unixepoch() WHERE state IN ('Preparing Upload','Waiting for Browser','Uploading','Waiting for Network','Upload Stalled','Publishing');
 UPDATE publish_jobs SET state='Verification Required', error='Check remote processing manually.' WHERE state='Processing Video' AND remote='';
 UPDATE publish_jobs SET error='Browser monitoring ended. Check the site before continuing.',progress=json_remove(progress,'$.watch') WHERE state='Waiting for User Review' AND json_extract(progress,'$.watch') IS NOT NULL;
 UPDATE publish_jobs SET state='Failed',error='Interrupted before upload' WHERE state IN ('Generating AI Content','Validating Media');
 UPDATE publish_jobs SET paused=1,error='Schedule missed. Review before continuing.' WHERE state='Queued' AND due<=unixepoch();").map_err(err)
}
pub fn enqueue(db: &Connection, data: &V) -> R<V> {
    let project = uuid(data, "project")?;
    let media = uuid(data, "media")?;
    let acct = uuid(data, "account")?;
    let a = account(db, &acct)?;
    let digest: String = db
        .query_row(
            "SELECT digest FROM publish_media WHERE id=?",
            [&media],
            json_row,
        )
        .map_err(err)?;
    let mut body = json!({});
    for (k, limit) in [
        ("title", 200),
        ("caption", 10000),
        ("description", 10000),
        ("hashtags", 2000),
        ("tags", 1000),
        ("privacy", 30),
        ("audience", 100),
        ("format", 50),
        ("zone", 100),
        ("cover", 40),
        ("keywords", 1500),
        ("language", 300),
        ("promo", 1000),
        ("emoji", 200),
    ] {
        let value = data["body"][k].as_str().unwrap_or("");
        if value.chars().count() > limit || value.contains('\0') {
            return Err(format!("Check {k} length"));
        }
        body[k] = json!(value);
    }
    if !matches!(
        body["privacy"].as_str(),
        Some("private" | "public" | "unlisted" | "friends")
    ) {
        return Err("Choose visibility".into());
    }
    let due = data["due"].as_i64();
    if let Some(t) = due {
        if t <= now() || t > now() + 366 * 86400 {
            return Err("Choose a future time within one year".into());
        }
    }
    let state = if data["draft"] == true {
        "Draft"
    } else {
        "Queued"
    };
    let tx = db.unchecked_transaction().map_err(err)?;
    let total:i64=tx.query_row("SELECT COUNT(*) FROM publish_jobs WHERE state NOT IN ('Cancelled','Published','Failed')",[],|r|r.get(0)).map_err(err)?;
    if total >= 100 {
        return Err("Queue limit reached".into());
    }
    if state == "Queued" {
        duplicate(&tx, &digest, &acct, "")?
    }
    let key = id();
    tx.execute("INSERT INTO publish_jobs(id,project,media,digest,account,actor,platform,mode,label,body,state,due) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",params![key,project,media,digest,acct,a["remote"].as_str(),a["platform"].as_str(),a["mode"].as_str(),a["label"].as_str(),body.to_string(),state,due]).map_err(err)?;
    tx.execute(
        "INSERT INTO publish_events(job,state) VALUES(?,?)",
        params![key, state],
    )
    .map_err(err)?;
    tx.commit().map_err(err)?;
    Ok(json!(key))
}
pub fn now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64
}
pub fn duplicate(db: &Connection, digest: &str, acct: &str, key: &str) -> R<()> {
    let prior=db.query_row("SELECT state FROM publish_jobs WHERE digest=?1 AND (account=?2 OR (actor<>'' AND (platform,actor)=(SELECT platform,remote FROM publish_accounts WHERE id=?2))) AND id<>?3 AND (state NOT IN ('Draft','Cancelled','Failed') OR remote<>'' OR EXISTS (SELECT 1 FROM publish_events WHERE job=publish_jobs.id AND state IN ('Uploading','Publishing','Waiting for User Review','Verification Required'))) LIMIT 1",params![digest,acct,key],json_row).optional().map_err(err)?;
    if let Some(state) = prior {
        return Err(format!(
            "Duplicate video for this account ({state}). Review History."
        ));
    }
    Ok(())
}
pub fn control(db: &Connection, data: &V) -> R<V> {
    let key = uuid(data, "id")?;
    let item = job(db, &key)?;
    let state = field(&item, "state")?;
    match field(data, "op")? {
        "queue" | "retry" => {
            duplicate(db, field(&item, "digest")?, field(&item, "account")?, &key)?;
            if !matches!(
                state,
                "Draft" | "Failed" | "Cancelled" | "Waiting for User Review"
            ) {
                return Err("Cannot retry this job".into());
            }
            if state != "Draft" {
                if item["remote"] != "" || db.query_row("SELECT EXISTS(SELECT 1 FROM publish_events WHERE job=? AND state IN ('Uploading','Publishing','Waiting for User Review','Verification Required'))",[&key],|r|r.get::<_,bool>(0)).map_err(err)? {
                    return Err("Review the existing remote upload first".into());
                }
                transition(db, &key, "Retry Pending", "")?;
            }
            transition(db, &key, "Queued", "")?;
        }
        "cancel" => transition(db, &key, "Cancelled", "")?,
        "pause" | "resume" | "priority" | "schedule" if matches!(state, "Draft" | "Queued") => {
            let op = field(data, "op")?;
            let due = data["due"].as_i64();
            if op == "schedule" && due.is_some_and(|t| t <= now()) {
                return Err("Select a future reminder".into());
            }
            db.execute("UPDATE publish_jobs SET progress=CASE WHEN ?1='schedule' THEN json_remove(progress,'$.approved') ELSE progress END,paused=CASE ?1 WHEN 'pause' THEN 1 WHEN 'resume' THEN 0 ELSE paused END,priority=CASE WHEN ?='priority' THEN ? ELSE priority END,due=CASE WHEN ?='schedule' THEN ? ELSE due END,updated=unixepoch() WHERE id=?",params![op,op,data["priority"].as_i64().unwrap_or(0).clamp(-10000,10000),op,due,key]).map_err(err)?;
        }
        "remove" if matches!(state, "Draft" | "Cancelled" | "Published" | "Failed") => {
            db.execute("DELETE FROM publish_jobs WHERE id=?", [key])
                .map_err(err)?;
        }
        _ => return Err("Unavailable queue operation".into()),
    }
    Ok(V::Null)
}
pub fn pending(db: &Connection) -> R<V> {
    list(db,"SELECT json_object('id',id,'state',state) FROM publish_jobs
        WHERE paused=0 AND actor<>'' AND mode IN ('API','Smart') AND
        ((state='Queued' AND json_extract(progress,'$.approved')=1 AND (due IS NULL OR due<=unixepoch()))
         OR (state='Processing Video' AND remote<>'' AND json_extract(progress,'$.monitor')=1
             AND coalesce(json_extract(progress,'$.poll'),0)<=unixepoch()))
        ORDER BY priority DESC,created,rowid")
}
pub fn authorize(db: &Connection, key: &str, data: &V) -> R<()> {
    let options = json!({"approved":true,"monitor":true,
        "timeout":data["timeout"].as_u64().unwrap_or(900).clamp(60,7200),
        "warning":data["warning"].as_u64().unwrap_or(90).clamp(10,3600),
        "retry":data["retry"].as_u64().unwrap_or(3).min(6)});
    if db.execute("UPDATE publish_jobs SET progress=?,error='' WHERE id=? AND state='Queued' AND paused=0 AND actor<>'' AND mode IN ('API','Smart')",params![options.to_string(),key]).map_err(err)?!=1 {
        return Err("Review this queue entry again".into())
    }
    Ok(())
}
pub fn browser_exit(db: &Connection, key: &str, pid: u32) -> R<bool> {
    Ok(db.execute("UPDATE publish_jobs SET progress=json_remove(progress,'$.watch'),error='Browser closed or handed off. Check site before continuing.',updated=unixepoch() WHERE id=? AND state='Waiting for User Review' AND json_extract(progress,'$.watch')=?",params![key,pid]).map_err(err)?==1)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn schedules_deduplicate_remote_identity_and_recover_on_disk() {
        let temp = std::env::temp_dir().join(format!("{}-publishing.sqlite", id()));
        let a = id();
        let second = id();
        let media = id();
        let mut request = json!({"project":id(),"account":a,"media":media,"body":{"privacy":"public","caption":"শুভ সকাল"},"due":now()-1});
        let key = {
            let conn = Connection::open(&temp).unwrap();
            migrate(&conn).unwrap();
            for account in [&a, &second] {
                conn.execute("INSERT INTO publish_accounts(id,platform,label,mode,remote,browser) VALUES(?,'Facebook','Page','API','345','Default')",[account]).unwrap();
            }
            conn.execute(
                "INSERT INTO publish_media(id,path,digest,info) VALUES(?,'example.mp4','abc','{}')",
                [&media],
            )
            .unwrap();
            assert!(enqueue(&conn, &request).is_err());
            request["due"] = json!(now() + 3600);
            let key = enqueue(&conn, &request).unwrap();
            request["account"] = json!(second);
            assert!(enqueue(&conn, &request).is_err());
            control(&conn, &json!({"id":key,"op":"priority","priority":7})).unwrap();
            conn.execute("UPDATE publish_jobs SET due=unixepoch()-10", [])
                .unwrap();
            key
        };
        {
            let conn = Connection::open(&temp).unwrap();
            migrate(&conn).unwrap();
            let row = &jobs(&conn).unwrap()[0];
            assert_eq!(row["priority"], 7);
            assert_eq!(row["paused"], 1);
            assert_eq!(row["body"]["caption"], "শুভ সকাল");
            control(&conn, &json!({"id":key,"op":"resume"})).unwrap();
            control(&conn, &json!({"id":key,"op":"cancel"})).unwrap();
            assert_eq!(jobs(&conn).unwrap()[0]["state"], "Cancelled");
            assert!(transition(&conn, key.as_str().unwrap(), "Published", "").is_err());
        }
        fs::remove_file(temp).unwrap();
    }
    fn fixture(db: &Connection) -> (V, String) {
        migrate(db).unwrap();
        let a = id();
        let m = id();
        db.execute("INSERT INTO publish_accounts(id,platform,label,mode,remote,browser) VALUES(?,'YouTube','Editor','Smart','channel','Chrome')",[&a]).unwrap();
        db.execute(
            "INSERT INTO publish_media(id,path,digest,info) VALUES(?,'clip','abc','{}')",
            [&m],
        )
        .unwrap();
        let payload = json!({"project":id(),"media":m,"account":a,"body":{"privacy":"private","title":"音乐"}});
        let key = enqueue(db, &payload).unwrap().as_str().unwrap().to_owned();
        (payload, key)
    }
    #[test]
    fn approved_work_survives_restart_and_stops_at_review() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("queue.db");
        let db = Connection::open(&path).unwrap();
        let (_, k) = fixture(&db);
        assert_eq!(pending(&db).unwrap(), json!([]));
        authorize(&db, &k, &json!({"warning":2})).unwrap();
        control(&db, &json!({"id":k,"op":"pause"})).unwrap();
        assert_eq!(pending(&db).unwrap(), json!([]));
        control(&db, &json!({"id":k,"op":"resume"})).unwrap();
        drop(db);
        let db = Connection::open(path).unwrap();
        migrate(&db).unwrap();
        assert_eq!(pending(&db).unwrap()[0]["id"], k);
        assert_eq!(job(&db, &k).unwrap()["progress"]["warning"], 10);
        for state in ["Validating Media", "Preparing Upload", "Uploading"] {
            transition(&db, &k, state, "").unwrap();
        }
        update(
            &db,
            &k,
            "Processing Video",
            "",
            &json!({"remote":"clip","monitor":1}),
        )
        .unwrap();
        recover(&db).unwrap();
        assert_eq!(pending(&db).unwrap()[0]["state"], "Processing Video");
        transition(&db, &k, "Ready to Publish", "").unwrap();
        assert_eq!(pending(&db).unwrap(), json!([]));
        assert!(transition(&db, &k, "Published", "").is_err());
        transition(&db, &k, "Publishing", "").unwrap();
        assert!(transition(&db, &k, "Published", "").is_err());
        assert!(submitted(&db, &k).unwrap());
        update(
            &db,
            &k,
            "Published",
            "",
            &json!({"url":"test","evidence":"User verified"}),
        )
        .unwrap();
        assert_eq!(
            jobs(&db).unwrap()[0]["progress"]["evidence"],
            "User verified"
        );
    }
    #[test]
    fn schedule_edit_revokes_transfer_and_interruption_blocks_requeue() {
        let db = Connection::open_in_memory().unwrap();
        let (request, k) = fixture(&db);
        authorize(&db, &k, &json!({})).unwrap();
        control(&db, &json!({"id":k,"op":"schedule","due":null})).unwrap();
        assert_eq!(pending(&db).unwrap(), json!([]));
        for state in [
            "Validating Media",
            "Preparing Upload",
            "Uploading",
            "Waiting for Network",
        ] {
            transition(&db, &k, state, "").unwrap();
        }
        recover(&db).unwrap();
        control(&db, &json!({"id":k,"op":"cancel"})).unwrap();
        assert!(control(&db, &json!({"id":k,"op":"retry"})).is_err());
        assert!(enqueue(&db, &request).is_err());
    }
    #[test]
    fn browser_exit_keeps_manual_review_and_ignores_stale_pid() {
        let db = Connection::open_in_memory().unwrap();
        let (_, k) = fixture(&db);
        update(&db, &k, "Waiting for User Review", "", &json!({"watch":32})).unwrap();
        assert!(!browser_exit(&db, &k, 33).unwrap());
        assert!(browser_exit(&db, &k, 32).unwrap());
        assert_eq!(job(&db, &k).unwrap()["state"], "Waiting for User Review");
        assert!(jobs(&db).unwrap()[0]["error"]
            .as_str()
            .unwrap()
            .contains("Browser closed"));
    }
    #[test]
    fn survives_restart() {
        let db = Connection::open_in_memory().unwrap();
        migrate(&db).unwrap();
        let a = id();
        let m = id();
        db.execute("INSERT INTO publish_accounts(id,platform,label,mode,browser) VALUES(?,'YouTube','Editor','API','Default')",[&a]).unwrap();
        db.execute(
            "INSERT INTO publish_media(id,path,digest,info) VALUES(?,'clip','abc','{}')",
            [&m],
        )
        .unwrap();
        let payload = json!({"project":id(),"media":m,"account":a,"body":{"privacy":"private","title":"音乐"}});
        let k = enqueue(&db, &payload).unwrap();
        let key = k.as_str().unwrap();
        assert!(enqueue(&db, &payload).is_err());
        assert!(transition(&db, key, "Published", "").is_err());
        for state in [
            "Validating Media",
            "Preparing Upload",
            "Uploading",
            "Upload Stalled",
            "Uploading",
        ] {
            transition(&db, key, state, "").unwrap()
        }
        recover(&db).unwrap();
        assert_eq!(job(&db, key).unwrap()["state"], "Verification Required");
        assert!(enqueue(&db, &payload).is_err());
        assert_eq!(jobs(&db).unwrap()[0]["body"]["title"], "音乐");
    }
}
