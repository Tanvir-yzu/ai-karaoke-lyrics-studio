## Creator Studio 0.8.0 · 2026-12-30

Tested locally on Windows from feature/creator-studio-08. See [selected test output](verification/0.8.0/checks.txt), [benchmark data](verification/0.8.0/benchmark.json), [workspace](samples/studio.png) and [review workspace](samples/doctor.png).

| Suite | Baseline 8fc4418 | Candidate |
|---|---:|---:|
| Vitest | 50 | 58 |
| pytest | 79 | 81 |
| Rust | 30 | 32 |

All reported tests passed. Four opt-in Rust integrations were excluded for private project access, paid translation, authenticated discovery and live external media. No private song tests or live publication were run. ESLint, TypeScript, Vite, 230 local font checks, Ruff, rustfmt and Clippy with warnings denied passed. Vite reports a large JavaScript chunk.

### Windows x64 installer

Built application source ad2389d with the staged runtime and the development configuration. The local delivery folder is `release-artifacts/Creator-Studio-0.8.0`. The copy is 374,081,845 bytes. Authenticode returned `NotSigned`. The NSIS CRC, resource manifest, engine source comparison, embedded Python and browser diagnostics passed. The SHA-256 of the copy matched the original.

```text
6f7368199fd949e4be72f2e0bf47d85f7315a35b577a3e91709f729a72b4796f  KaraFlow AI_0.8.0_x64-setup.exe
```

### Workflows

- Playwright ran the Vite production build with a local IPC fixture. The screenshots show the native speech test's measured annotations and waveform, the original skyline and manually supplied translations. The fixture does not provide disk or render counters. Checked Ctrl+K, persisted layout, Bengali navigation, light mode, batch replacement, undo, beat marking, zoom and export preflight. Chrome used 1280 × 720 at device scale 1.25, a 4K width check and a 1440 × 920 capture. A width assertion guards against the waveform inheriting icon dimensions. See the [light theme at 125%](samples/light-studio.png). Separate tests covered calendar navigation, local thumbnail input, hashtags, updater states and temporary Chrome and Edge profile isolation.
- The debug Windows WebView2 harness used an in-memory SQLite database, verified Mandarin weights and real local media. Import, transcription, reuse across changed decoding parameters, alignment, archive round trip, mix measurement, playback, clip edits, undo, redo, persistence, cancelled job settings, cleanup preview and export preflight passed. The first run required downloading missing Mandarin weights. The repository's pinned model checksum passed. A preflight unit mismatch caught during expanded testing was fixed before rebuilding. The browser now also verifies that a genuinely short mix blocks rendering.
- On 9.908 s of speech, mix peak was −5.2 dBFS. libx264, h264_nvenc and h264_qsv took 7.8, 8.1 and 8.2 s in one final run. FFprobe found 297 H.264 frames each at 1080 × 1920, 30 fps, with AAC. The two-size test rendered 36 frames at 720 × 720 and 1280 × 720, each with 1.200 s video and 1.184 s audio. The separate synthetic transition test matched 60 of 60 preview and encoded masks. Chrome reported zero dropped frames on the short playback and three seek checks. Long-form drift remains untested.
- The automatic v1 to v5 migration test preserved fixture records and SQLite integrity. Rust covered interrupted jobs, cancellation and live or revision references. The Windows signing suite passed 23 disposable checks. Two compact builds of this source with test versions 0.7.1 and 0.8.0 and a disposable identity exercised loopback HTTPS discovery, modified download rejection, retry, NSIS upgrade, restart and data preservation. This did not install the full candidate into a real user profile.
- The staged core interpreter passed model verification and CPU transcription. It lacks optional NLTK, WhisperX and Demucs. The initial staged alignment test stopped at missing NLTK. With this checkout's development packages exposed in an isolated optional directory, the packaged interpreter aligned 23 characters and a four-character region and transcribed on CUDA. A separate temporary profile produced both Demucs stems. A clean-host installation of optional packages remains unverified.

### Speech measurements

Base CPU INT8 and CUDA FP16 each produced 0 edits on a 23-character Mandarin SAPI reference after punctuation removal. A separate English Zira recording produced two word edits on twelve words, WER 16.7%. Four isolated Huihui utterances were trimmed at amplitude 327 and concatenated with known silence. The generated reference uses those placement boundaries independently of WhisperX. Four acoustic characters matched, zero unmatched. Eight absolute start and end errors gave MAE 143.9 ms, median 112.9 ms and nearest-rank p95 302.8 ms. These synthetic references cannot establish singing accuracy. No independent human annotation study was performed.

| Base model | Initial model setup | First inference | Reuse lookup | Second inference |
|---|---:|---:|---:|---:|
| CPU INT8 | 0.579 s | 0.859 s | 0.0005 s | 0.761 s |
| RTX 4050 Laptop FP16 | 0.894 s | 0.768 s | 0.0004 s | 0.183 s |

Single observations from tests/benchmark08.py. Setup includes locating the model. Inference includes decoding and constructing lines. Process startup is excluded. A separate two-worker CUDA batch-size-two check completed on the same fixture. The recorded VRAM snapshots do not measure peak usage.

### Reproduction

Use BUILD_GUIDE.md to provision the speech and skyline fixtures, cached models and optional dependencies. Run tests/season-fixture.ps1 for the timing and English samples. Run the benchmark once per flag with the development interpreter. Execute the native harness before the browser capture to supply measured local fixture data.

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
venv/Scripts/python.exe -X utf8 -m pytest ai-engine tests
cargo test --locked --manifest-path src-tauri/Cargo.toml
cargo build --locked --manifest-path src-tauri/Cargo.toml
node tests/studio-native.mjs
node tests/studio.mjs
node tests/sync.mjs
node tests/publisher-ui.mjs
node tests/update-ui.mjs
node tests/playback.mjs
node tests/playback-seek.mjs samples/Mandarin-practice.mp4
venv/Scripts/python.exe -X utf8 tests/benchmark08.py
venv/Scripts/python.exe -X utf8 tests/benchmark08.py --cuda
venv/Scripts/python.exe -X utf8 tests/benchmark08.py --english
```

Set VITE_TEST_ENCODER to libx264,h264_nvenc,h264_qsv only on a host with those encoders. The default is libx264. The upgrade lab uses a disposable profile and requires OpenSSL. Production signing, a clean VM, live providers and social APIs remain outside these results.

---

## Updater-enabled 0.7.0 candidate · 2026-12-29

- [Hosted Windows CI](https://github.com/Tanvir-yzu/ai-karaoke-lyrics-studio/actions/runs/52435043184) passed on 953cde4, including the official Tauri action, NSIS and installer inspection. The initial importer failure on a clean runner was fixed by provisioning the debug Python environment. [Main CI](https://github.com/Tanvir-yzu/ai-karaoke-lyrics-studio/actions/runs/52437431392) also passed. The later release script and fixture changes are on the CI branch.
- The PowerShell release dry run passed 50 frontend, 71 Python and 30 Rust tests with four opt-in Rust integrations ignored. It ran npm audit, lint, TypeScript, Vite, font verification, Chrome UI simulation, Ruff, formatting, Clippy and 23 signing checks. Vite warned about chunk size. Five additional Python tests cover version synchronization and mocked publication, including digest conflicts, moved tags and existing releases.
- Real local Windows packaging produced KaraFlow_0.7.0_x64-setup.exe, 374,026,529 bytes, SHA-256 9a0e75e50cc4234f4d3e2c3a2c0c841206587ce38f47df782384da4699a77835. The configured updater key verified the final installer and signed version. The release inventory, manifest fields, resource checks, isolated runtime, CRC and checksums passed after correcting a PowerShell notes serialization error. Windows Authenticode status is unsigned.
- The local installer test upgraded an isolated 0.6.99 test build to 0.7.0 from a verified cache. It used two actual NSIS builds from the same source, disposable identities and key, hidden windows and a compact resource set. Restart, running version, history, saved SQLite project and separate data file were verified. The user confirmation UI was bypassed only by the disposable test harness. Chrome tests used simulated IPC and never contacted GitHub.
- A second real Windows run used a loopback HTTPS server and temporary certificate trusted only by the test client. The plugin discovered 0.7.0, rejected an altered installer, downloaded the correct package on retry, installed, restarted and preserved the SQLite project and test file. Both Ready to Install and Updated were recorded. No system trust setting was changed.
- No live production release, Microsoft signing, public asset delivery, real desktop toast observation, clean VM, migration from a historical public installer, comprehensive credential/profile preservation or full failure matrix was verified. The isolated Windows exercise requires npm run build, OpenSSL on PATH and venv/Scripts/python.exe tests/upgrade_lab.py.

---

## 0.7.0 Windows signing verification · 2026-12-29

- 44 Vitest, 69 Python and 27 Rust tests passed. Four existing integrations remained ignored. The 140 default tests include an actual Windows unsigned check from the Rust backend, origin and minimum-version checks and modified resource detection. ESLint, Ruff, Clippy with warnings denied, TypeScript, Vite, 230 local font references and npm audit passed. Vite retained a chunk-size warning.
- tests/windows-signing.ps1 passed 23 checks. The test used a disposable non-exportable CurrentUser personal certificate, a generated executable and independent temporary updater keys. It covered missing or invalid signing configuration, production refusal, wrong certificate, untrusted root, duplicate signing refusal, unsigned detection, checksum output and real byte tampering. Tauri CLI signing with a bound version succeeded. Both modified bytes and a different claimed version failed verification.
- Windows SDK 10.0.26100.0 x64 SignTool and the Microsoft client DLL from Microsoft.Trusted.Signing.Client 1.0.95 had valid Microsoft signatures with RFC 3161 evidence despite expired signing leaves. This verified existing third-party signatures only. No network timestamp request or trusted production signing was attempted.
- Development setup was unsigned, 373,978,822 bytes, SHA-256 f4979109750587f544ff67e320d67774a00c728912aaee8e33a4bf5afac4cc12. tests/check_installer.py passed the unsigned installer CRC, manifest filters, engine source, isolated runtime, Chrome and Edge diagnostics.
- Test setup was locally signed, 374,100,888 bytes, SHA-256 39e70969f18cc998c6a07ec1735372bff6be346f1be40a7b68743218f48a9010. Verified the pinned test signer on the application, NSIS uninstaller and final setup. Windows correctly reported an untrusted root. The public test thumbprint was 969706F463120D40A5EDA0D6D9643FCD482780C8. The temporary key was removed and no trust store was modified.
- Both mode-specific release inventories passed scripts/verify-release.ps1. Compared all 3,237 staged runtime entries against the generated SHA-256 inventory with no mismatches. The release wrapper uses the filtered staging helper. The signing report and checksums are kept in each distribution folder.
- No provider credentials or production updater key were available. Hosted Actions, authenticated cloud signing, real update hosting, installer execution, in-app end-to-end interaction and upgrade from the old product name remain unverified. No GitHub release, paid service or trust-store change was made.

---

## 0.7.0 Windows development build · 2026-12-29

All 125 previous default tests and 12 additional tests passed. No live platform tests were authorized or run.

| Check | Local evidence |
|---|---|
| npm.cmd test | 44 passed in 10 files. The new preview test checks Unicode and history evidence. |
| venv/Scripts/python.exe -X utf8 -m pytest ai-engine tests -q | 69 passed. Simulated six-hour resumable upload, interrupted transfer, Unicode request content, expired session, readiness gates on three platforms, wrong-owner read-back and isolated directories. |
| cargo test --manifest-path src-tauri/Cargo.toml | 24 passed, four ignored for network, private data or paid access. Includes on-disk queue recovery, confirmation gates, duplicate suppression, rescheduling and simulated process exit. |
| Static checks and build | TypeScript, ESLint, Ruff, rustfmt and Clippy with warnings denied passed. Vite verified 230 font references and warned about chunk size. |
| node tests/publisher-ui.mjs and node tests/sync.mjs | Local Chrome IPC fixture checked publisher tabs, layout, Unicode preview, indeterminate processing and absence of early publication controls. All 60 encoded synchronization frames matched. |
| Staged Python with -I -B -X utf8 tests/browser_profiles.py | Chrome and Edge temporary profile separation, local storage persistence after reopening and multilingual textarea passed on a routed local page. |

During packaging Vitest discovered two third-party example specs in the Tauri target directory. Excluded generated build output and reran all project tests. Corrected PowerShell encoding in newly added fixtures and reran with actual Bengali, Chinese, Hindi and emoji text. Rebuilt after tightening pre-submission failure recovery.

The initial unfiltered bundle failed the manifest check because worker.py appeared twice. Rebuilt using scripts/stage-release.py and the filtered .local/staged.json overlay. Verified identical SHA-256 values for all 3,232 runtime files across two staging passes. The filtered Python 3.12.10 runtime with Playwright 1.66.1 passed the Chrome and Edge local file selection and Unicode form checks. An unconnected Smart verification request was rejected locally.

Final unsigned NSIS output is src-tauri/target/release/bundle/nsis/KaraFlow_0.7.0_x64-setup.exe, 373,077,203 bytes. SHA-256 is 2d9091f310fabab84d5c63f712b8ae3f50209bc4d64816cb2e0b61a42f1c7594. tests/check_installer.py passed manifest exclusions, required resources, source comparisons, isolated downloader status, browser diagnostics, executable header and payload CRC.

No authenticated service, paid generation, video transfer, public post, scheduled release or provider identity was verified. Protocol fixtures do not prove platform acceptance. Windows toast delivery, real browser crash detection, foreground and background concurrent transfers under load, forced app termination during live transfer, managed Chromium download, clean installation, upgrade, uninstall and signing remain unverified.

---

## 0.6.0 • Windows developer host

- 43 Vitest tests across 10 files, 61 Python tests and 21 Rust tests passed. Four Rust tests were intentionally skipped for live network, billing or private-data requirements. TypeScript, ESLint, Ruff on the engine and Clippy with warnings denied passed. Vite issued a chunk size warning.
- Initial Vitest discovery included example specs inside the newly staged Playwright package. Scoped discovery to exclude .local and reran successfully. The 60-frame sync regression matched all frames.
- Local tests cover Unicode and CSV safety, basic format guards, duplicate suppression, interruption recovery, migration integrity, DPAPI round trip, host rejection, channel mismatch and simulated resumable transfer and Reel requests. Tests use protocol fixtures without sending user data.
- Chrome component smoke (node tests/publisher-ui.mjs) with isolated IPC fixture exercised platform tabs, local hashtags and dashboard sections at widths 1050 and 1440. No horizontal modal overflow observed.
- Opened the actual 0.6.0 release executable after a database snapshot. The on-disk database advanced from 3 to 4 with quick_check returning ok. The native dashboard loaded samples/Layered-practice.mp4 through the Windows picker. Its Test Configuration returned Python 3.12.10, Playwright 1.66.1 and successful Chrome and Edge local rendering checks.
- NSIS produced KaraFlow_0.6.0_x64-setup.exe (373,048,660 bytes). SHA-256 EE960B84C23656A3C434F759F90A6081BBDE41E40C72E01134C39181322C202F. Initial Tauri wrapping reported Windows sharing error 32 after the release executable was opened for the requested reload. Rebuilt the installer using the Tauri-generated NSIS script against a separate identical executable and staged resources. The generated NSIS template emitted a fallback language-string warning for choowHowToInstall. Manifest checks, Python source comparison, embedded downloader status, local browser diagnostics, executable header, payload CRC and destination digest comparison passed. This checks the package without installing it.
- No paid requests, live social logins, external video transfers, posting, native schedules, desktop notification delivery, managed browser download, clean VM installation or uninstallation were exercised. No account acceptance or publication evidence is claimed.

---

# Verification report · Windows 11 x64 · 2026-12-27

## 0.3.4 model availability

- On 2026-12-28 the default transfer timed out. Resumed the Medium weights using HTTP ranges from Hugging Face, checked the published SHA-256 and installed revision 08e178d48790749d25932bbc082711ddcfdfbc4f in the user cache. With HF_HUB_OFFLINE=1 the release worker recognized Medium and returned 18 timestamped words on a Mandarin speech sample on both CUDA FP16 and CPU INT8. The installer upgrade and complete in-app download path remain untested.

- Reproduced a missing Medium snapshot offline in the release worker. Verified the error identifies the selected model and directs the user to AI Model Manager. Cached Small passed CUDA inference.
- 23 frontend tests and 13 Python engine tests passed. Cases cover offline model lookup, cancellation, an approved download with a simulated worker, cached model use and GPU error classification.

## 0.3.3 caption layout

- Compared a frame from each of 16 Mandarin lines with Bengali translations at 471 x 837 and 1080 x 1920 using the shared Canvas renderer in Chrome. Text fragments and coordinates agreed within 0.02 project pixels. Across both sizes 9,358 text draws stayed within the horizontal margin tolerance and canvas height.
- 19 frontend tests passed, including four wrapping tests. The encoded synchronization check passed on all 60 frames. The installer upgrade was not exercised.

## 0.3.2 CUDA alignment

- Verified cached Windows CPython 3.12 CUDA wheels against the SHA-256 hashes in the official PyTorch index. Installed into a separate per-user directory. The in-app network installation path and installer upgrade have not been tested.
- The release worker passed a GPU matrix calculation and produced 23 acoustic character timings on Mandarin speech with the RTX 4050 Laptop GPU. CPU alignment produced 23 and the CPU region test passed. Run python tests/installed.py --staged --cuda --alignment-cuda --region with the local fixtures and packages.
- A separate local test of all 40 lines in a saved project copy returned 256 acoustic timings with positive durations after resetting the previous timing source flags in memory. No timing accuracy reference was supplied.
- Verified CUDA Base and Small transcription, a short Demucs GPU separation and 1080 x 1920 NVENC encoding. Frontend tests passed (15), Python engine tests passed (12) and Rust tests passed (13 with 3 ignored).

## 0.3.1 export fix

- Reproduced a font loading NetworkError with production assets under the desktop custom protocol. After disabling asset inlining, a one-second render with the same multilingual text passed under that protocol. The production build verified 230 local font references.
- Rendered a 90.629-second project in the development WebView. FFmpeg decoded the entire H.264 and AAC file successfully. FFprobe counted 2,718 frames at 1080 x 1920 and 30 fps. Chrome direct file playback stalled intermittently during seek testing. An embedded HTML video played all three normal-speed samples and the entire file at double speed with zero dropped frames.
- 15 frontend tests, 60 synchronization checks and 13 Rust tests passed. Three Rust tests were ignored.
- Built the unsigned x64 NSIS installer (324,689,703 bytes). Installation and upgrade remain untested.

## 0.3 development

Started from clean 077c2df. Repeated baseline 10 frontend, 13 Python and 11 Rust checks successfully. DeepSeek discovery authenticated and returned two models. The two specifically authorized translation checks used one original Chinese classroom sentence. The live Bengali result used 104 input and 45 output tokens. English used 104 and 33. Both returned source-preserving arrays accepted by the application validator. The test exercised request construction, authenticated transport and response parsing. No user media or lyrics were sent. App cache, native consent, billing attribution and live failure paths require separate testing. No more paid calls are authorized.

### Final regression evidence

- 41 default tests passed, comprising 15 Vitest, 13 Python and 13 Rust cases. Three explicit Rust integrations ran separately for model discovery, the two paid checks and private archive comparison. Discovery returned two DeepSeek models and reported no saved OpenAI or Gemini key on the last check. A compatible endpoint was unavailable.
- TypeScript, Vite, ESLint, Ruff, rustfmt and Clippy with warnings denied passed. npm audit reported zero advisories. The focused Hanzi/Pinyin test matched all 60 encoded and preview frames.
- tests/native.ts and tests/interaction.ts ran in WebView2 using real controls and native IPC. They created five additional visual and language lanes, split with Ctrl+B, checked lock protection, duplicated, undid, redid, deleted, saved, reopened, shifted a character and undid it. The speech fixture completed CPU, NVENC and Quick Sync renders. These tests use an in-memory database and local fixtures. The separate migration test reopens a populated on-disk SQLite file.
- The isolated package runtime launched FFmpeg and FFprobe, verified Mandarin checksums, returned CPU and CUDA transcription, aligned 23 speech Hanzi and repeated alignment on a selected four-character subset with the original IDs and valid bounds. Run tests/installed.py with --region for the additional check.
- The private 40-line project and all three clips are described in SONG_TEST.md. The native export run preceded later timeline changes. The final build reopened the translated archive in debug preview and repeated the speech and synthetic synchronization tests. FFprobe confirmed H.264 NVENC, AAC, 1080 × 1920, 30 fps and 6,260 frames for each song export. FFmpeg decoded each entire output using -xerror. tests/playback-seek.mjs checked three 4.5 s windows per file with no reported drops.
- The optimized unsigned NSIS installer contains 324,690,016 bytes. SHA-256 620192211D54610B4DD30856898FEA6FE5A6D9383C50696DB9D41A33A8B034EF. Checked the generated 2,921 NSIS file directives for the interpreter, worker and media tools, and for excluded media, project, credential, test and cache file patterns. No excluded matches were found. Authenticode returned NotSigned. No clean VM was available. The user had a running release application. No upgrade, data removal or uninstall was performed. Neither database migration nor staged resource tests prove installer behavior.

## 0.2.0 development build

- Production Vite and Tauri NSIS builds passed. ESLint, Ruff, rustfmt and Clippy with warnings denied passed. npm audit reported zero known advisories.
- Vitest passed 10 tests. Python passed 13 including CTranslate2 copy lifecycle, Traditional alignment, locks and on-disk populated migration. Rust passed 11 with discovery excluded by default. Recovery, credential lifecycle, validation, network policy, budget decisions, mix clocks, archive tampering and migration were exercised.
- The separately authorized discovery check found no app-saved OpenAI, DeepSeek or Gemini key. No model list was fetched. No compatible endpoint was specified. Paid tests and uploads were outside authorization. API tests supply no evidence of live translation or account access.
- tests/native.ts ran against debug WebView2 and in-memory SQLite. A 9.908 s original speech fixture used cached Base, WhisperX, manual English and Bengali captions, a generated night background, text and a 90% audio layer. Portable import remapped media and restored the mix. Each of the three original and reimported MP4 pairs matched by SHA-256 with identical placement. A later sample moved the title down to avoid first-screen overlap.
- FFprobe confirmed 297 H.264 frames at 1080 × 1920 plus AAC for libx264, h264_nvenc and h264_qsv. The native test checked clock advance, pause, seek and half-speed resume. Muted Chrome playback of samples/Layered-practice.mp4 completed with zero reported dropped frames. AMF remains unverified.
- node tests/sync.mjs compared a 180 px preview and a 360 px encoded and decoded H.264 composition against manually set timing. All 60 frames matched expected active glyph and Pinyin regions. Changes occurred at frames 6, 15, 21 and 51 with zero frame discrepancy. This focused test covers one color mode and discrete boundaries.
- The supplied 208.65 s recording was evaluated separately. See SONG_TEST.md for the failed vocal-only case and the correction. tests/song-native.ts exercised the local private archive, SQLite reopen, seek and playback, then rendered in 158 s. The application submitted 6,261 frames. FFprobe counted 6,260 frames after shortest-stream muxing at 30 fps, 1080 × 1920 H.264 NVENC lasting 208.666667 s with AAC lasting 208.679002 s. FFmpeg completed a full error-checked decode. The final stream difference was under one frame. Muted Chrome playback at 4× reached the end with 57 reported dropped frames. tests/playback-seek.mjs exercised three 4.5 s normal-speed windows starting at 0.1, 104.34 and 203.68 seconds. Chrome reported 134 frames and zero drops in each window.
- Final staged runtime checks launched both FFmpeg tools, verified Mandarin weights and exercised CPU Base, Mandarin alignment (23 acoustic Hanzi) and CUDA FP16. This check used cached weights and existing optional packages.
- NSIS package size 330,409,987 bytes. SHA-256 37752AE29AE15A3AF17F1708782FC5F629819F5FE138D9909E1F7ED334214E0F. No installation over the running user application, no clean VM and no uninstallation were attempted. Existing 0.1.1 installer evidence below is historical.

See PERFORMANCE.md for measurements, SECURITY.md for review scope and BUILD_GUIDE.md for reproduction.

---

## Historical 0.1.1 results


Tests ran locally on 2026-12-27. Hardware included 16 logical processors, about 16 GB system memory and an NVIDIA GeForce RTX 4050 Laptop with 6141 MiB. Measurements below are observations from this machine.

## Automated checks

- TypeScript strict compilation, production Vite build, ESLint, Ruff, rustfmt and Clippy with warnings denied passed.
- Four Vitest cases passed for half-open boundaries, repeated glyphs, history, scaling, frame time, scrolling and subtitle timestamps.
- Ten pytest cases passed for grapheme behavior, polyphonic Pinyin, timing bounds, repeated matching, word subdivisions, locks, protocol validation and a cached Base inference smoke test.
- Three Rust tests passed for migration repeatability, provider URL selection and malformed translation rejection. These are offline tests.
- tests/native.ts ran in the real debug WebView with in-memory SQLite, fixed local media paths and the app's IPC. It saved and reopened generated lyrics, checked playback clock movement and rendered two videos. It does not exercise every production dialog or a restart from disk.

## AI and sample

Windows SAPI Huihui read two original sentences. No external song or copyrighted recording was retrieved. The mono fixture yielded two segments on the first CPU run. The normalized stereo source yielded a longer segment. The native fixture split that at punctuation and applied manually written English and Bengali captions. WhisperX supplied 23 Hanzi timings. No ground-truth accuracy score is available.

In the upgraded installation, tests/installed.py --cuda used an isolated PATH with the bundled FFmpeg folder and Windows System32 plus the worker's own cuBLAS lookup. Hugging Face was set offline. One run took 2.66 s for status, 1.61 s for CPU Base INT8, 11.19 s for CPU WhisperX and 2.67 s for GPU Base FP16 on 9.908 s of speech. These include process startup and model loading. They do not represent sustained throughput. The development Demucs worker wrote vocals and instrumental files. No separation-quality benchmark was made.

FFprobe reported 1080 × 1920, 30 fps, 297 H.264 frames, 9.900 s of video and 9.908005 s of AAC for both CPU and NVENC. FFmpeg fully decoded the CPU sample. Muted Chrome playback reached the end and reported zero dropped frames. Inspected the frame at 2.5 s for the skyline, in-video subtitle, Hanzi, associated Pinyin, active highlight and two caption lines. This was a visual spot check. No listening test, RTL validation, one-frame regression or statistical timing distribution was completed.

## Packaging

Installed 0.1.0 via per-user NSIS, ran bundled FFprobe, opened the window and loaded optional packages. Upgraded to 0.1.1, confirmed the executable version, Start Menu shortcut, notices and window, then ran optional CUDA setup and the offline worker test. The NSIS 0.1.1 package is 330,255,786 bytes. Initial install and upgrade used the development PC with existing model caches and WebView2. No clean VM, uninstall, signing or provider integration test has been performed.
WiX produced the 332,255,944-byte x64 MSI. Only NSIS installation was tested.

## KaraFlow 0.4.0 development build

34 Vitest tests, 40 Python tests and 15 default Rust tests passed. ESLint, Ruff, Clippy, frontend compilation and the 60-frame preview versus encoded sync check passed. Chrome displayed a mismatch warning for an Instagram selection and a YouTube URL. The cancellation test initially found a temporary directory locked by the subprocess. Moving the child working directory out of staging fixed it.

The opt-in Rust test social::tests::live_cc0 fetched the [MDN CC0 flower MP4](https://interactive-examples.mdn.mozilla.net/pages/tabbed/video.html), examined its header, encoded both tracks, verified output with FFprobe and built a local preview. The output was 338589 bytes. It did not use an authenticated social account. Embedded Python loaded all four extractor classes. No live social platform success is claimed.

An initial expanded run included ignored tests. The discovery test queried saved provider model catalogs. The paid test stopped at its missing STUDIO_PAID_TEST authorization guard before any translation request. Run the standard suite and target only the explicit CC0 test for network verification. No paid translation was tested.

The 329997885-byte x64 NSIS build passed tests/check_installer.py, including CRC, script equality, resource manifest and packaged downloader version. A separate PyPI wheel install in disposable storage passed the pinned digest check. Staged offline CPU transcription and Chinese alignment returned 23 acoustically timed characters using this machine's installed optional packages and cached weights. Clean installation, removal and upgrade remain untested.

## KaraFlow 0.4.1 development build

37 frontend and 16 default Rust tests passed. The audio test generates a silent stereo fixture, saves MP3 and WAV under Unicode filenames, probes the audio streams and verifies overwrite protection. Lyrics tests cover TXT, LRC, SRT, locked JSON and invalid durations. ESLint, TypeScript and Clippy passed. The transfer panel was inspected in Chrome. Native file picker interaction and a clean installation remain unverified.

## KaraFlow 0.4.2 development build

38 social importer tests passed. The embedded runtime resolved a Facebook share link and analyzed the resulting Reel. It returned 720p, 1080p and 1440p video options and separate audio. Both selected endpoints responded to HEAD with HTTP 200. No media body was downloaded or imported in this live test.

## KaraFlow 0.4.3 development build

39 frontend tests passed. A Chrome component check deselected English and verified that timed TXT, CSV and SRT download callbacks included Chinese text and Bengali translation with the expected cue range. Native save dialog interaction was not tested.

## KaraFlow 0.5.0 development build

41 frontend and 18 default Rust tests passed. The FFmpeg impulse test covers the full filter chain, preserved sample count, peak timing, limiter ceiling, a timeline mix and unchanged original bytes. A Chrome component check using a silent fixture and a test IPC adapter exercised the 12 sliders, preset, reset and Before and After playback from the two-second playhead. A separate preview and video sync test matched 60 frames. TypeScript, ESLint and Clippy passed. No clean-host install or subjective listening test was performed.

## AI Motion Studio

See [Motion Studio verification](verification/motion/REPORT.md) for the Windows audio-to-video run, frame counts, timing, memory, regression coverage and outstanding gates.
