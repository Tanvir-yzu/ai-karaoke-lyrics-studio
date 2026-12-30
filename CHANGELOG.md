## 0.8.11

- Automated patch from main at 0a0838d5fe4b. See the release notes for commits since v0.8.10.

## 0.8.10

- Add AI Motion Studio with audio, script and image workflows, editable scenes and timed audio tracks.
- Support Native and optional HyperFrames exports, local transcription and consent-based cloud planning and narration.
- Preserve motion assets in portable projects and validate the output frame count. See the [Windows verification report](verification/motion/REPORT.md) for limitations.

## 0.8.9

- Automated patch from main at 9ff245b45efd. See the release notes for commits since v0.8.8.

## 0.8.8

- Automated patch from main at 936e57a5ccdf. See the release notes for commits since v0.8.7.

## 0.8.7

- Automated patch from main at e762899615c9. See the release notes for commits since v0.8.6.

## 0.8.6

- Automated patch from main at 885a44c24b12. See the release notes for commits since v0.8.5.

## 0.8.5

- Automated patch from main at 250752547099. See the release notes for commits since v0.8.4.

## 0.8.4

- Automatically select a tested encoder for new projects. Existing projects retain their saved encoder.
- Add NVIDIA P1, P2, P4 and P6 presets and an optional Direct GPU H.264 mode that skips JPEG conversion on supported systems.
- Decode compatible main video clips sequentially and reuse unchanged lyrics and background patterns during export.

## 0.8.3

- Organize Settings into workspace, download and update sections with theme previews and a publishing shortcut.
- Speed up video export with overlapping frame preparation and faster CPU encoding. Show progress, frame rate and estimated time remaining.
- Ask once per translation run for all selected languages and batches. Changing providers or models requires a new approval. Each request still gets a budget check.

## 0.8.2

- Show the HTDemucs model, processing device and live progress during vocal separation.
- Display completed audio chunks and percentage, with separate messages for model loading and saving each output file.

## 0.8.1

- Show PyTorch, torchaudio and safetensors in AI Model Manager and keep the optional package repair action available.
- Explain how to restore missing WhisperX and Demucs dependencies or transcribe without them.
- Retry interrupted Hugging Face downloads and keep certificate and model checksum verification enabled.

## 0.8.0

- Added the resizable Creator Studio workspace, Sync Doctor review, multilingual editing and translation typography.
- Added grouped clip editing, beat markers, time-based thumbnails and a validated soundtrack end point.
- Added local export preflight, multi-size rendering, publishing calendar and local thumbnail design.
- Added optional model reuse and separate loading and inference measurements. This unsigned development candidate is for evaluation.

## 0.7.1

- Automated patch from main at 44189bc5ad29. See the release notes for commits since v0.7.0.

## 0.7.0 · 2026-12-29

- Added version-bound Tauri updates, release checks, channel settings, measured download progress, installation guards and update history.
- Added Windows development, self-signed test and production release modes, SHA-256 inventories, timestamp and publisher gates, and protected release gates.
- About now checks Windows trust and installed runtime hashes. Production updates require a separate Tauri key and confirmation. Trusted production signing remains externally blocked.

- Added Smart official API connections alongside dedicated browser profiles and manual publishing.
- Added native background dispatch for approved transfers, bounded concurrency, inactivity settings, processing checks across restarts, browser exit warnings and Windows notifications.
- Added readiness checks for every submission, independent YouTube and Instagram result checks, evidence labels and stronger duplicate protection after interruption.
- Added local protocol, queue, Unicode, browser and UI regressions. Live publishing and clean installation remain unverified.

---

## 0.6.0 • Social Media Publisher evaluation build

Added export routing, video inspection and conversion, text generation and templates, browser assistance, optional API workflows, local reminders, queue recovery and history. The Windows package adds Playwright 1.66.1 and greenlet 3.5.6. SQLite advances from schema 3 to 4. Back up before opening the new build. See [verification status](IMPLEMENTATION_STATUS.md).

---

# Change log

## 0.3.4 development

- Check for missing Faster-Whisper models before local transcription, Auto Generate and CUDA testing. Offer an approved download or list the installed alternatives.
- Restrict CPU retry prompts to GPU failures and identify missing local snapshots by model name.

## 0.3.3 development

- Wrap long lyrics with their Pinyin and timed highlights in the preview and export. Balance translation and in-video subtitle lines, and show complete lyrics in the project list.

## 0.3.2 development

- Added an app-local CUDA PyTorch installation for WhisperX and Demucs. CPU jobs retain their existing packages.
- Added separate GPU checks for PyTorch and Faster-Whisper and exposed both NVIDIA library paths to the worker.

## 0.3.1 development

- Ship caption fonts as local files so the desktop security policy allows export. Check the generated font references after each build.
- Show the font name and weight when loading fails. The header Export Video button now starts export using current settings.

## 0.3.0 · development

Added main visual, Chinese, Pinyin, Bengali and English clip clocks, shared split lanes, keyboard editing, waveform and thumbnail previews, character offset and selected Mandarin region alignment. Added resumable translation batches with consent and distinct style instructions, result cache management, single-owner queue recovery, model retry metadata, saved document drift detection and import cancellation. Upgraded SQLite to v3. The private multilingual project and videos remain outside Git. Improved NSIS staging and verified required runtime components. See TEST_REPORT.md for verification limits.

## 0.2.0 · development

Added portable projects, audio mixing and overlay editing, waveform correction tools, new layout settings, template exchange, persistent job states, usage estimates and CSV. Hardened provider isolation, consent and media input handling. Added managed local model copies, offline verification and a new-project default. Corrected mixed-script alignment and locked timing resets. Added an optional retry for excessive transcription repetition. The SQLite migration advances to v2. Compatible endpoint credentials need re-entry.

## 0.1.1
Separate WhisperX and transcription device selection, offer CPU recovery, improve model revision lookup, include font and FFmpeg notices, add optional NVIDIA setup, and generate pronunciation for manually entered lines.

## 0.1.0
Initial local desktop build with SQLite, managed media, local AI, cloud adapters, editable karaoke, CPU export, native smoke harness and NSIS setup.
## KaraFlow 0.4.0 development build

- Added Social Media Importer, URL analysis, a persistent Downloads panel and per-project destinations.
- Added stream selection, MP4, WebM, MP3 and WAV conversion, real transfer statistics, retry and cancellation.
- Added template selection, social canvas ratios, five video fits, optional local lyric processing and opt-in translation.
- Included the verified yt-dlp wheel in the Windows development installer. The application identifier and credential namespace are unchanged.

## KaraFlow 0.4.1 development build

Added the Audio & Lyrics sidebar panel, local MP3 and WAV exports, SRT and KaraFlow JSON lyric imports and estimated timing for new TXT tracks.

## KaraFlow 0.4.2 development build

Facebook share links now resolve to a canonical public Reel or video URL before analysis and again before downloading. External redirects, login screens and unsupported destinations are rejected.

## KaraFlow 0.4.3 development build

Added timestamped bilingual and multilingual TXT and CSV exports, a first-line preview and selectable saved translations for timed TXT, CSV and SRT.

## KaraFlow 0.5.0 development build

Added project-wide audio processing, five presets, Before and After playback, 12 controls and edited MP3, WAV and video output. Existing projects load with processing disabled.
