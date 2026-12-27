BEGIN IMMEDIATE;
ALTER TABLE jobs ADD COLUMN model TEXT;
ALTER TABLE jobs ADD COLUMN asset TEXT;
ALTER TABLE jobs ADD COLUMN revision TEXT;
CREATE INDEX jobs_by_project ON jobs(project,created);
PRAGMA user_version=3;
COMMIT;
