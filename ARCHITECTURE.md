# Architecture

Tauri 2 runs a WebView2 client and a Rust process. The React application uses strict TypeScript, Zustand snapshots, Tailwind, a local shadcn-style Button and Lucide. The small modules combine related features instead of creating a directory per inspector control.

- src/model.ts defines v1 projects. The root holds composition settings, media references, original transcript and editable lines. Each line contains text, source text, IDs, translations, words, graphemes and locks.
- src/paint.ts renders the shared layout. The preview samples HTML audio currentTime. Export evaluates integer frame times through the same function into an offscreen canvas. src/services.ts sends JPEG frames over Tauri IPC.
- src-tauri/src/main.rs owns application storage, SQLite, IPC, subprocess limits and cancellation. media.rs handles native file picking, FFprobe analysis, content-addressed assets and encoding. cloud.rs contains all authenticated HTTP calls. Media and export work use async commands. No application HTTP server runs in production.
- ai-engine/worker.py starts fresh per request to isolate native dependencies and release memory. Imports for models are lazy. Rust launches Python in isolated mode with UTF-8 JSON lines. A debug-only STUDIO_SMOKE flag uses an in-memory database and fixed local test paths.
- SQL stores project snapshots atomically. Large files live under per-content SHA-256 directories, shared across projects. This reduces duplication. It also requires reference-aware cleanup before adding cache eviction. See DATABASE_SCHEMA.md.

Thread and job limits are conservative. A single worker slot and an export slot are available. The UI blocks competing actions during a job. Persistent scheduling, model reuse and multi-window editing remain open.