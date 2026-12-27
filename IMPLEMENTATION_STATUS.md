# Acceptance checklist · 0.1.1

This is an evaluation build. A check applies only to the named evidence. Phase-level release acceptance remains open.

## Implemented and verified

- [x] 0–1. Local toolchain, Rust compilation, strict React build, installed Windows 11 WebView2 window and dashboard inspection.
- [x] 2. Native smoke harness imported a Unicode WAV and MP4, generated proxies, waveform and thumbnail, exercised SQLite save and reopen in memory, and advanced the media clock.
- [x] 3–5. Versioned local worker, device inventory, cached Base inference on CPU and NVIDIA, Mandarin weights checked against metadata, WhisperX CPU character alignment, Pinyin and original text retention.
- [x] 6. Optional CPU Demucs separation wrote both WAV outputs for generated speech using existing weights.
- [x] 9–11. Test fixture reproduced three synchronized lines on the shared canvas. Native app exported H.264 through libx264 and NVENC. Playback, streams and a multilingual frame were checked.
- [x] 12–14. Intel and NVIDIA short test encodes, automated checks, NSIS installation and upgrade on this development machine. Bundled Python, FFprobe, optional dependencies and local inference were exercised separately.

## Implemented but externally blocked

- [ ] 7–8. Backend keyring and provider paths are present. Live connection, translation, costs and OpenAI audio upload have no provider credentials or authorization for paid requests. No provider success is claimed.
- [ ] Authentic Chinese singing and noisy accompaniment were not supplied. The demo uses synthetic speech and two hand-authored translation tracks.
- [ ] No signing credentials, clean VM, Windows 10 or AMD hardware were available. PyTorch CUDA needs a compatible GPU build.

## Partially implemented

- [ ] 1–2. Project navigation, snapshots, recovery, recent list, resizable left pane and media assignment exist. Recovery, key management and all menu states need UI regression tests.
- [ ] 3–6. Model download, verification and selection cover a limited registry. No wizard, custom root, delete, full integrity repair or persistent resume manager. Matching is greedy. Models reload per process. Separation uses one architecture.
- [ ] 7–8. Per-request confirmation, validated ordered rows, cache and usage history exist. Single-file OpenAI adapter only. No automated fallback order, long audio splitting, billing analytics or robust retries.
- [ ] 9–10. Editing covers lines and glyphs, taps, locks, retiming, splitting, undo and redo. Only lyric clips are draggable. Video loops and audio sets duration. Some overlaps and complex scripts require review. TXT and LRC input, SRT, TXT, LRC, ASS and JSON output. Templates are local presets.
- [ ] 11–12. Single export with frame progress, cancellation and validation. CPU and GPU choices require manual selection. ASS export is separate from the custom renderer. Full editor performance and one-frame equivalence are unmeasured.
- [ ] 13–14. Focused Rust, Python and frontend tests and one native workflow exist. The security audit, distribution licenses and clean-install matrix are unfinished.

## Pending

- [ ] Portable project archives, automatic media relinking, cache limits and eviction, durable job queue and recovery, transactional process-tree cancellation.
- [ ] Arbitrary media editing, layered tracks, merge, glossary, full subtitle round trips, independently timed words, advanced text effects, custom canvas sizes, overlay and template import.
- [ ] Full annotated synchronization and acoustic error measurements, multilingual regression suite, accessibility audit, comprehensive benchmarks, provider failure injection, signed updates, clean installation and removal tests.

## Failed verification

- [ ] Initial PyAV 19 inference and missing cuBLAS were reproduced and corrected with pinned versions. Rechecks passed. AMD AMF did not pass the encoder probe on this machine. No failed hardware path is offered as verified.