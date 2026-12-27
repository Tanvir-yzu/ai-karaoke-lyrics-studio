# Architecture

Tauri 2 runs a WebView2 client and a Rust process. The React application uses strict TypeScript, Zustand snapshots, Tailwind, a local shadcn-style Button and Lucide. The small modules combine related features instead of creating a directory per inspector control.

- src/model.ts defines v1 projects. The root holds composition settings, media references, original transcript and editable lines. Each line contains text, source text, IDs, translations, words, graphemes and locks.
- src/paint.ts renders the shared layout. The preview samples HTML audio currentTime. Export evaluates integer frame times through the same function into an offscreen canvas. src/services.ts sends JPEG frames over Tauri IPC.
- src-tauri/src/main.rs owns application storage, SQLite, IPC, subprocess limits and cancellation. media.rs handles native file picking, FFprobe analysis, content-addressed assets and encoding. cloud.rs contains all authenticated HTTP calls. Media and export work use async commands. No application HTTP server runs in production.
- ai-engine/worker.py starts fresh per request to isolate native dependencies and release memory. Imports for models are lazy. Rust launches Python in isolated mode with UTF-8 JSON lines. A debug-only STUDIO_SMOKE flag uses an in-memory database and fixed local test paths.
- SQL stores project snapshots atomically. Large files live under per-content SHA-256 directories, shared across projects. This reduces duplication. It also requires reference-aware cleanup before adding cache eviction. See DATABASE_SCHEMA.md.

Thread and job limits are conservative. A single worker slot and an export slot are available. The UI blocks competing actions during a job. src/jobs.tsx and jobs.rs serialize queued stages and persist transitions. Dependencies point to the prior successful stage. After a restart incomplete jobs are marked interrupted. User retry uses current inputs. A process lock prevents another 0.3 instance taking ownership of the same queue. Older releases do not honor this lock.

src/portable.tsx selects a composition-only schema. archive.rs streams bounded hashed members without using member paths from the manifest. Layers.tsx controls overlays and source trims. mix.rs creates cached audio mixes for preview and export. billing.rs calculates usage estimates. network.rs implements endpoint constraints, response limits and discovery retries.

Caption layers map the current output time to a source clock. paint.ts groups Chinese, Pinyin and translation channels with equal clocks into a shared pass. Trimmed and moved channels follow their individual source time, using the same paint function in export. A lane ID groups split clips. Imported legacy clips use their ID as the initial lane ID. Main video layers take precedence over the original visual. The project audio duration still sets the master clock.
