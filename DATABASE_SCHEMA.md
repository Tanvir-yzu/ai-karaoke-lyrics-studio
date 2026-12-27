# Storage v1

The database is %LOCALAPPDATA%\studio.karaoke.lyrics\studio.sqlite. The migration in src-tauri/migrations/001.sql sets WAL, foreign keys and user_version. It creates projects keyed by UUID, revisions with cascading project reference, history with Unix timestamps, and a content-keyed result cache.

Project data is a versioned JSON document. Save uses a transaction to preserve the prior document when changed, prune earlier revisions, and upsert the new copy. Audio, thumbnails, video and stems live in media/<hash>. Credentials live in Windows Credential Manager. UI preferences, provider model names, compatible URL and templates are local WebView storage.

Back up the data directory with the app closed. A copy of the database alone lacks media. Local content is unencrypted. Safe relocation, project archive import and automatic garbage collection are outstanding.