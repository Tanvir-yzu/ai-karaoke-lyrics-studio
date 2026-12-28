BEGIN IMMEDIATE;
CREATE TABLE IF NOT EXISTS publish_media(
 id TEXT PRIMARY KEY,path TEXT NOT NULL, digest TEXT NOT NULL,info TEXT NOT NULL,created INTEGER DEFAULT(unixepoch()), UNIQUE(path,digest));
CREATE TABLE IF NOT EXISTS publish_accounts(
 id TEXT PRIMARY KEY, platform TEXT NOT NULL,label TEXT NOT NULL,mode TEXT NOT NULL,remote TEXT NOT NULL DEFAULT '',browser TEXT NOT NULL,created INTEGER DEFAULT(unixepoch()));
CREATE TABLE IF NOT EXISTS publish_jobs(
 id TEXT PRIMARY KEY,project TEXT NOT NULL,media TEXT NOT NULL REFERENCES publish_media(id),digest TEXT NOT NULL,account TEXT NOT NULL,
 actor TEXT NOT NULL DEFAULT '',platform TEXT NOT NULL,mode TEXT NOT NULL,label TEXT NOT NULL,body TEXT NOT NULL,state TEXT NOT NULL,
 due INTEGER,priority INTEGER NOT NULL DEFAULT 0,paused INTEGER NOT NULL DEFAULT 0,attempts INTEGER NOT NULL DEFAULT 0,
 error TEXT NOT NULL DEFAULT '',remote TEXT NOT NULL DEFAULT '',url TEXT NOT NULL DEFAULT '',progress TEXT NOT NULL DEFAULT '{}',
 created INTEGER NOT NULL DEFAULT(unixepoch()),updated INTEGER NOT NULL DEFAULT(unixepoch()));
CREATE INDEX IF NOT EXISTS publishing_due ON publish_jobs(state,paused,due);
CREATE INDEX IF NOT EXISTS publishing_dedup ON publish_jobs(account,digest);
CREATE TABLE IF NOT EXISTS publish_events(job TEXT REFERENCES publish_jobs(id) ON DELETE CASCADE,state TEXT NOT NULL,created INTEGER DEFAULT(unixepoch()));
PRAGMA user_version=4;
COMMIT;
