# Storage v2

The database is %LOCALAPPDATA%\studio.karaoke.lyrics\studio.sqlite. The migration in src-tauri/migrations/001.sql sets WAL, foreign keys and user_version. It creates projects keyed by UUID, revisions with cascading project reference, history with Unix timestamps, and a content-keyed result cache.

Project data is a versioned JSON document. Save uses a transaction to preserve the prior document when changed, prune earlier revisions, and upsert the new copy. Audio, thumbnails, video and stems live in media/<hash>. Credentials live in Windows Credential Manager. UI preferences, provider model names, compatible URL and templates are local WebView storage.

Back up the data directory with the app closed. A copy of the database alone lacks media. Local content is unencrypted. Migration 002 adds jobs keyed by UUID with project, kind, state, predecessor, progress and Unix timestamps. It preserves previous tables. The budget policy lives under policy-v1 in cache and API history holds estimates. Old JSON documents use defaults for missing layers and style fields. Imported media can use fresh random SHA-shaped IDs. Garbage collection must follow all live and revision references.