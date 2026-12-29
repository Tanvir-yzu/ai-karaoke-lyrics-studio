# Creator Studio extension points

## Project and UI

The React shell stores personal panel geometry, theme and navigation locale in WebView storage. Shell.tsx owns navigation, status polling and the palette. ModelPage.tsx separates device and weight controls from Inspector. Editor state remains a Zustand project snapshot. A single edit creates one undo point for a reviewed proposal set. Portable schemas accept older compositions, validate the optional trim, markers and translation typography, and omit local correction history.

Doctor.tsx reads the current snapshot. diagnose.ts separates numeric observations from timing, missing-language, decoding and layout rules. A proposed change is bound to the original line object. Editing that line invalidates its pending suggestion. Merging verifies line and glyph identities. Existing original text and locked pronunciations survive merge. User-approved entries live in the project snapshot. There is no background correction task.

## Timing, layout and rendering

The HTML audio element remains the playback clock. Projects express time in integer microseconds. The optional masterEnd shortens the sound source for playback and frame counting. FFmpeg terminates at the shorter stream. Timeline.tsx windows lyric clips at zoom and memoizes waveform geometry. Filmstrip.tsx uses a separate muted decoder only for thumbnails, debounces visible-window requests and caches up to 128 JPEGs. Layer moves retain source offsets. Caption clocks are computed by paint.ts from layer offset and position.

The shared caption fitter uses target font metrics and relative leading during wrapping. Preview and export use the same paint function. Safe guides stay in preview. Quality.tsx prepares immutable output variants. The levels command analyzes the same cached mix as the renderer. Rust checks destination space, validates dimensions and codecs and probes each temporary file before committing it. Batch jobs are serialized. Publication stays on the original reviewed route.

## AI process ownership

The default sidecar lifetime is one request. Opt-in transcription reuse keeps one successful Python child with a model keyed by folder, device, precision, CPU threads and worker count. Rust checks the job ID and protocol version, takes exclusive ownership during a request and drops the child on cancellation or error. A 90-second timer checks the idle generation before eviction. Other worker operations evict the retained child. Result caching can bypass inference entirely. Benchmark measurements call the engine directly to avoid this cache. CUDA batches above one use Faster-Whisper batched inference with VAD. The existing confirmation is required before retrying GPU transcription on CPU.

## Persistence and trust boundaries

Migration 005 retains earlier records. Retry settings contain output properties only. The UI validates them with Zod and Rust still validates encoder and dimensions at export. No schedule or transfer consent is stored as part of a retry preset. Completed waveform data uses a temporary file in content-addressed media storage. Cleanup only considers newly registered generated mix.wav files. It checks project and revision references, pending work, live project and undo references, size and Windows reparse points. Removal requires a fresh matching preview and native confirmation.

The publishing calendar reads the existing job records. Thumbnail input stays in the WebView and local JPEG output uses a native file picker and create-new file semantics. The updater trust configuration, asset scope and provider credential paths remain unchanged.