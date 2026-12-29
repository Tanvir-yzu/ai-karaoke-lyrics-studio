## Schema 5 · Creator Studio

Migration 005 adds nullable jobs.preset for render settings and mix_cache for generated WAV ownership and size. Existing jobs continue to use the current-settings retry path when preset is null. Presets never authorize transfers. SQLite stores composition version 1 with additive fields. Older binaries reject user_version 5. Close the application and back up the database and media together before upgrading.

---

## Schema 4 • publishing

Migration 004 adds publish_accounts, publish_media, publish_jobs and publish_events, plus due and digest indexes. Account IDs are separate from secret storage. The actor column preserves the API identity for duplicate checks after disconnection. Removing a local job also removes its event trail. Prior project tables remain unchanged.

---

# Storage v3

The database is %LOCALAPPDATA%\studio.karaoke.lyrics\studio.sqlite. The migration in src-tauri/migrations/001.sql sets WAL, foreign keys and user_version. It creates projects keyed by UUID, revisions with cascading project reference, history with Unix timestamps, and a content-keyed result cache.

Project data is a versioned JSON document. Save uses a transaction to preserve the prior document when changed, prune earlier revisions, and upsert the new copy. Audio, thumbnails, video and stems live in media/<hash>. Credentials live in Windows Credential Manager. UI preferences, provider model names, compatible URL and templates are local WebView storage.

Back up the data directory with the app closed. A copy of the database alone lacks media. Local content is unencrypted. Migration 002 adds jobs keyed by UUID with project, kind, state, predecessor, progress and Unix timestamps. It preserves previous tables. The budget policy lives under policy-v1 in cache and API history holds estimates. Old JSON documents use defaults for missing layers and style fields. Imported media can use fresh random SHA-shaped IDs. Garbage collection must follow all live and revision references.
Migration 003 stores an optional model size, asset hash and saved project digest for job retry. No credential or request body is copied. A process file lock protects the database owner before interrupted jobs are marked. Test windows use isolated in-memory databases. Older releases do not take the lock, so close old versions before upgrading.
