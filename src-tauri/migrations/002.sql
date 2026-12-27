BEGIN IMMEDIATE;
CREATE TABLE IF NOT EXISTS jobs (
 id TEXT PRIMARY KEY, project TEXT NOT NULL, kind TEXT NOT NULL, state TEXT NOT NULL,
 dependency TEXT REFERENCES jobs(id), progress TEXT NOT NULL DEFAULT '',
 created INTEGER NOT NULL DEFAULT(unixepoch()), updated INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE INDEX IF NOT EXISTS job_state ON jobs(state,created);
PRAGMA user_version=2;
COMMIT;