## Creator Studio 0.8.0 · Windows development candidate

The feature branch extends 0.7.1 at 8fc4418. The [test report](TEST_REPORT.md) describes the actual runs. The earlier tables below are historical.

| Area | Implemented | Limits and open verification |
|---|---|---|
| Workspace | Resizable panes, collapsible rail, saved layout and theme, reduced motion, command palette, localized navigation, save, device, render and disk indicators | Navigation only in Chinese and Bengali. Some older controls retain fixed colors. The browser checks do not certify every contrast, keyboard or Windows DPI combination. |
| Sync Doctor | Measured score minima, heuristic flags, waveform seeking, looping, selected cue sets, WhisperX and Pinyin previews, explicit review, undo and local audit | Regions are sets of complete lines. Timing repairs cover overlaps and broken glyph spans with valid cue bounds. Missing or ambiguous bounds require manual editing. No singing benchmark. |
| Lyrics | Original and editable text comparison, translation cells and batch replacements, per-target typography and bidirectional text handling | Main script and Pinyin share the project style. RTL source rows use line-level color for shaping. Mixed bidi, all fonts and languages need visual review. |
| Timeline | Zoom-centered scrolling, visible lyric filtering, bounded filmstrip, lane transfers, selection and duplication, ripple groups, beats and master trim | The master cannot exceed the source. Timeline lanes are capped at 128 clips. Large cue lists still incur filtering and layout costs. Full lane virtualization and long-session profiling remain open. |
| Output | Mix sample peak, media, font and timing checks, guide warnings, estimated size, output drive check, preview and sequential MP4 batches | One destination prompt per output. Safe zones, wrapping and font coverage are estimates. Peak is measured before AAC. A failed batch stops at that size. Pending sizes must be reselected. AMF and HEVC output were not qualified. |
| Planner | Local calendar, account ID filtering, local JPEG design, existing templates, queue approvals, verification and reports | Attach exported JPEG manually. No authorized live accounts, paid transfers or post verification were used. |
| Resources | Memory snapshots, bounded single-model reuse, CTranslate2 worker limit, opt-in CUDA batching, existing CPU fallback and model checks | AI jobs remain serialized. No general inference pool, stress-tested OOM guarantee or full download interruption matrix. |
| Recovery | Atomic SQLite saves and revisions, v5 migration, render settings retry, cached waveform and generated mix cleanup | Import retry reselects original files. Reusable completed artifacts are skipped. No mid-inference or mid-encode resumption. Cleanup deliberately excludes original media and untracked older caches. |
| Distribution | Local candidate and disposable update lab | Clean VM, real historical installation, production signing, online delivery and redistribution review remain outstanding. |

---

## Application updates · 0.7.0

The first locally Tauri-signed candidate uses the existing application identity. Settings supports channel checks, notifications, verified caching, active-job deferral, explicit install confirmation and SQLite restart reconciliation. Windows CI has passed on GitHub. The protected release workflow and GitHub-delivered update remain unverified. No release tag or installer publication was performed here. See [test scope](TEST_REPORT.md) and [recovery](AUTO_UPDATE.md).

## Windows release infrastructure · 0.7.0

| Classification | Scope |
|---|---|
| Locally verified | Unsigned development and self-signed test builds, SDK and certificate checks, Tauri signing of the main app, NSIS uninstaller and final setup, checksums, changed-file detection, isolated Tauri update key tests and staged file inventory. |
| Implemented, external validation pending | About security controls, Windows certificate display, protected GitHub Actions pipeline, production update download and installation, repeat installation and upgrade behavior. |
| Externally blocked | Production signing requires an approved trusted CA identity or Microsoft Artifact Signing account and profile, legal publisher, access and timestamp. No trusted KaraFlow production signature was produced. |
| Unsupported | Signed MSI releases, arbitrary cloud provider commands, silent background update installation and automated rollback. |

The product name changed to KaraFlow AI. The version and application identifier are unchanged. No release was published.

---

## 0.7.0 development milestone

- Implemented and locally tested Smart routing, isolated profile selection, browser-exit recovery logic, persistent approved queue selection, Unicode metadata, readiness and evidence checks. See [test report](TEST_REPORT.md).
- Implemented with external validation pending for API transfers, account refresh and processing, Windows notifications, process watching, concurrent workers, reconnect and recovery on a live account. Existing provider gateway retained.
- [Browser Automation](BROWSER_AUTOMATION.md) supports approved file selection, post text and a separately approved submit click. Login, identity, audience, visibility and live verification need user review. Only offline browser fixtures have been tested. Smart uses connected official APIs for automated operations.
- Blocked by missing approved accounts, cleared media, separate paid and publication approvals, and a clean Windows test environment. Managed Chromium installation, Meta token refresh, resumable Meta uploads, Facebook independent read-back, custom thumbnail controls and full fault qualification remain outstanding. This is an unsigned evaluation build.

---

## 0.6.0 • publishing release gates

| Classification | Scope and evidence |
|---|---|
| Implemented and Verified | Windows build and launch, migration and database integrity, dashboard opening, sample MP4 inspection, Unicode helpers, local Chrome and Edge probes, DPAPI round trip and scoped regression tests. See [test report](TEST_REPORT.md). |
| Implemented but Not Fully Verified | Platform forms, browser launch, conversion, AI gateway, OAuth, token import, queue controls, transfer, processing, native schedule requests, reminders and history. Live service behavior and full native workflows are unverified. |
| Partially Implemented | Smart falls back to Assisted. Login is checked manually in browser mode. Meta requires existing tokens. Browser install has cancellation during download. Retry and resumable sessions focus on YouTube. Desktop notification delivery depends on WebView support. One transfer runs at a time. Queue execution is operator-driven. |
| External Dependency Blocked | Real channel and Page tests need authorized credentials, permission review, a cleared test video and separate publication consent. Paid provider tests and optional browser download require approval. |
| Unsupported by Platform | This build has no supported Page Reels route for personal Facebook profiles or professional Instagram publishing route for consumer accounts. Use manual assistance. |
| Pending | Independent live verification of every post, custom YouTube thumbnail UI, automatic browser session monitoring where authorized, refresh for Meta, unattended queue execution, configurable concurrency and retention, browser version updates, complete failure recovery and clean Windows install, upgrade and uninstall qualification. |
| Failed | No unresolved failures in the executed local regression suites. External tests were not executed. |

This build is for evaluation. Publication and production readiness are unverified.

---

# Master specification audit · 0.3.2 development

The 0.3 audit began with clean checkpoint 077c2df. No AGENTS.md was present. Baseline 503366f remains tagged. MASTER_PROMPT.md preserves the supplied original brief. The current audit includes the 0.3 code, staged runtime and tests. The table maps its numbered sections to evidence or remaining work. Verified refers to the named scope on this Windows PC. A row can contain several requirements at different stages.

| Section | Classification | Evidence and limits |
|---|---|---|
| 1–2 Objective and development rules | Partially implemented | Existing Tauri application retained. Local operation exercised. Full acceptance and redistribution remain open. |
| 3–5 Stack, architecture and layout | Partially implemented | Cargo.toml, package.json, worker.py and ARCHITECTURE.md. Existing module structure and per-request worker retained. |
| 6 Dashboard | Partially implemented | Native dashboard, preview, sidebar, inspector and timeline exercised. See samples/verification.png. Exact visual parity and DPI matrix unverified. |
| 7 Media and projects | Partially implemented | media.rs, archive.rs, portable.tsx. Native import, prepared media, round trip and saved layers verified. Cross-machine relink, all formats and history recovery pending. |
| 8 Automatic generation | Partially implemented | main.tsx saves completed stages. jobs.tsx serializes processing. Live translation, cancellation at every step and exact restart replay outstanding. |
| 9 Faster-Whisper | Implemented and verified | Base CPU and CUDA on speech, Small CUDA on the supplied song. See TEST_REPORT.md for recognition errors. |
| 10 OpenAI transcription | Implemented but externally blocked | cloud.rs, main.tsx, worker.py provide timestamp handling, chunk offsets and caching. Account access and paid consent unavailable. Boundary reconciliation remains open. |
| 11 Demucs | Implemented and verified | Actual CPU stems generated from speech and the supplied song. Separation quality unscored. |
| 11 Vocal-only transcription quality | Failed verification | Severe repetitive decoding on one song. Local retry improved it. See SONG_TEST.md. |
| 12 Acoustic alignment | Partially implemented | Verified CPU Mandarin and original-script retention. Mixed languages, GPU alignment and independent human onset labels outstanding. |
| 13 Timing model | Partially implemented | model.ts and worker.py use microseconds, IDs, confidence, provenance and locks. Complete edit lineage and word consistency after arbitrary edits pending. |
| 14 Karaoke | Implemented and verified | paint.ts and tests/sync.mjs verified character and Pinyin boundaries with repeats, sustain and silence. All effect permutations still need comparison. |
| 15 Pinyin | Partially implemented | Phrase, grapheme and locking tests. Pronunciation populated on full song. Polyphone and contextual accuracy need independent review. |
| 16 Provider integrations | Partially implemented | DeepSeek, Gemini, OpenAI and compatible chat adapters. DeepSeek discovery and two authorized Bengali and English checks passed. OpenAI, Gemini and compatible account tests remain blocked. No further content calls are authorized. |
| 17–19 Languages, fallback and API management | Partially implemented | Inspector.tsx, cloud.rs and main.tsx implement selection, structure checks, cache and consent. Live multilingual output, model availability and failover unverified. |
| 20 Credentials | Implemented and verified | Temporary Windows credential lifecycle and namespace checks passed. See SECURITY.md for residual risks. |
| 21–22 Cost and reliability | Partially implemented | Usage.tsx, billing.rs and network.rs. Known-cost limits, history and safe discovery retries. Unknown charges and provider-specific live fault behavior remain. |
| 23 Model manager | Partially implemented | Imported copies, checksums, default selection, revision display, file progress and device choices. Full shared-cache lifecycle, registry and interrupted transfer tests pending. |
| 24 AI acceleration | Partially implemented | CPU INT8 and NVIDIA CUDA FP16 verified. WhisperX Mandarin alignment and short Demucs separation passed on CUDA PyTorch. GPU OOM retry remains unverified. |
| 25 Sidecar | Partially implemented | Isolated JSON protocol, lazy imports, cancellation and worker exit. Model reuse and process-tree guarantees outstanding. |
| 26–27 Lyrics and timing editor | Partially implemented | Editor.tsx, timing.ts. Text, waveform, drag, taps, word and glyph edits, offsets, line loop, speed, stepping, re-estimation and locks. Selected character ranges, explicit shifts and lock-aware adjacent edits added. Extended interactive coverage and independent reference labels remain open. |
| 28–29 Templates and fonts | Partially implemented | Ten style presets, saved styles, import and export, gradient, text effects and positioned layers. Mandarin, Bengali and English spot checked. RTL and all preset ratios pending. |
| 30 Timeline | Partially implemented | Timeline.tsx, Layers.tsx and mix.rs. Independent main, Hanzi, Pinyin and bilingual layer clocks, shared split lanes, source trims, shortcuts and group controls implemented. Native UI test covers channel creation, split, lock, undo, redo and persistence. Cross-lane dragging, dynamic filmstrips, full lane routing and a variable master duration remain open. |
| 31–32 Preview and export | Partially implemented | Native play, pause, seek, resume at half speed and real 1080 × 1920 H.264/AAC output. Long video proxy drift and full format matrix remain. |
| 33 Hardware encoding | Partially implemented | CPU, NVENC and Intel QSV verified. AMD AMF unverified. Hardware failure recovery needs fault testing. |
| 34 SQLite | Implemented and verified | Version 3 adds job metadata. Populated v1 and v2 migrations preserve existing records. Projects remain JSON snapshots. |
| 35–36 Jobs and cache | Partially implemented | SQLite queue and interrupted state recovery tested. Import substeps remain grouped. Process ownership, dependency failure, revision-aware retry and manual cache clearing added. Exact replay, general pause and automatic eviction outstanding. |
| 37–40 Offline behavior, security, performance and errors | Partially implemented | Offline staged runtime and real local runs. See SECURITY.md, PERFORMANCE.md and NEXT_STEPS.md. |
| 41–43 Automated, synchronization and video testing | Partially implemented | Unit, native and encoded-frame evidence in TEST_REPORT.md. Statistical singing evaluation and wider fixtures pending. |
| 44–45 Installer and installation | Partially implemented | Unsigned development NSIS and staged runtime. New upgrade, clean VM, uninstall, license review and signing outstanding. |
| 46–48 Roadmap, documentation and workflow | Partially implemented | DEVELOPMENT_PLAN.md, BUILD_GUIDE.md and NEXT_STEPS.md document verification and remaining work. |
| 49 Acceptance | Partially implemented | Local speech and supplied song workflows exercised separately. Full chain with approved provider, clean install and independent reference remains open. |
| 50 Production delivery | Partially implemented | Source, test build, documentation, offline sample and reports available. No stable release. |

## Not implemented

No persistent reusable inference pool, automatic reference-aware media cleanup or general in-flight inference resumption. Cloud work must retain per-request authorization. A signed release and clean-host certificate are pending.
## KaraFlow 0.4.0 development build

The Social Media Importer is available from the sidebar and Media Library. It analyzes a single authorized link, lists actual HTTPS streams and imports validated media into the existing editor. The six modern presets, legacy presets and saved styles share the same project renderer. Downloaded media can also be added to a fresh project from Downloads.

Verified on this machine with the MDN CC0 direct MP4. Platform adapters loaded in the embedded interpreter. No authorized Facebook, Instagram or YouTube test post was supplied, so successful retrieval from these platforms remains unverified. A platform may require authentication, JavaScript, segmented streaming or restrictions that this build declines. Use an authorized local file in those cases.
