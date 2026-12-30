# AI Motion Studio

Development workspace for KaraFlow AI 0.8.9 on Windows. The [demo MP4](../verification/motion/demo.mp4) uses an original Windows synthetic voice and three procedural illustrations. See the [test report](../verification/motion/REPORT.md) before distribution.

![Workspace UI exercised with a simulated desktop bridge](../verification/motion/workspace.png)

## Create a project

Open **AI Motion Studio** from the rail or Ctrl+K. Work in a new project if you want a separate library entry. The storyboard shares the current project's name, media, save history and undo stack. Karaoke lines and the motion transcript are independent. Use **Export MP4** inside the workspace for motion video.

1. In **Audio**, import a recording or video with audio. Choose an installed Faster-Whisper model, enter a language code or leave it blank for detection, and choose a target scene length between 1 and 60 seconds. The CPU transcription path uses INT8. Enable WhisperX to request alignment. A language pack may require a download. If it fails you can explicitly continue with the original word timestamps.
2. Select **Transcribe & build**. The initial storyboard uses phrase boundaries and local keyword matching. The confidence numbers summarize available word probabilities. They do not measure alignment accuracy. Inspect singing, long pauses and repeated lines manually.
3. Select a card and expand **Transcript**. Edit the display text, translation, Pinyin or cue bounds. The original excerpt remains visible. Editing captions leaves the sound unchanged. Selecting another scene changes the cues shown.
4. Optionally set a style and audience and choose **Plan visuals with AI** or regenerate one selected scene. Configure credentials and a chat model under API Management first. A compatible endpoint must support JSON object responses. A planning request is limited to 32 scenes and 64 KB of brief data. The named provider receives text only after approval. Rejected output leaves the storyboard intact. A single optional retry can incur a second charge.
5. Choose an illustration, image, typeface, color, transition, speed and camera zoom. **Apply style to all** copies typography and color. Drag scene cards or use Earlier and Later to reorder visuals against fixed narration. Duplicate divides a scene in half. Split divides at the playhead. Editing a shared edge trims the adjacent scene. Review Sync Doctor suggestions before snapping starts and repairing coverage.
6. Use the bottom timeline to seek, zoom, add voiceover, music or SFX, and adjust gain, mute, solo, start, end, source offset and symmetric fades. Times are milliseconds. Offsets and fades must fit the source and track. Peaks and detected onsets use the primary recording. Audio is mixed to the primary clock.
7. Reframe to landscape, portrait or square. Choose resolution, fps and renderer. Native probes encoders at the requested size. Choose a directory when prompted. Each successful export gets a unique MP4 filename. Cancellation during encoding stops rendering. Retry with the export button. A HyperFrames failure offers a Native retry, with confirmation.
8. Save and reopen from My Projects, then reopen AI Motion Studio. Use the project's previous revisions for recovery. If autosave is enabled in KaraFlow, motion edits participate. Unbuilt input fields are temporary. A portable archive with media remaps the motion audio, tracks and images on import.

**Batch import** processes up to eight selected recordings sequentially into separate projects. It uses local Faster-Whisper and the selected language and scene length. Completed projects survive cancellation. Batch generation skips alignment, cloud planning and export.

## Other inputs

**Script** takes the supplied wording and divides narration time proportionally among sentences. Select imported audio, Windows TTS using the default installed voice, OpenAI Realtime or a silent timing track of 1–3600 seconds. Narrated projects use measured audio duration. Check synthetic speech against the supplied text and disclose the AI voice to viewers. For measured word timing, select the created narration in Audio and transcribe it. Windows TTS accepts 16 KB, Realtime accepts 2400 UTF-8 bytes. The language field does not install or change Windows voices.

**Image** cycles through images already imported into this project, using selected audio or a silent clock. Use authorized media only. Image zoom and pan, particles, onset pulses and the waveform are deterministic. These are illustrated motion graphics. Local planning has five templates and limited English and Chinese keyword matching. Cloud planning selects template parameters. Visual notes remain editable metadata.

## Development setup

Use the original [Windows build guide](../BUILD_GUIDE.md) for Tauri, Visual Studio, Python and the core worker. In a configured checkout run the following in PowerShell.

```powershell
npm.cmd ci
npm.cmd run tauri -- dev
```

Install a Faster-Whisper model through AI Model Manager. Use **tiny** for the smoke test. Native rendering requires no HyperFrames installation.

### Optional HyperFrames runtime

The adapter uses [HyperFrames](https://github.com/heygen-com/hyperframes) CLI 0.10.82. Install trusted 64-bit tools first. The installer expects system Chrome under Program Files, Node 22.19+ and FFmpeg 7+ including FFprobe on PATH. The tested versions are in the report. On a new Windows host with WinGet, use the following commands for missing prerequisites only, then reopen PowerShell.

```powershell
winget install --id OpenJS.NodeJS.LTS --exact
winget install --id Gyan.FFmpeg --exact
winget install --id Google.Chrome --exact --scope machine
```

```powershell
node -v
ffmpeg -version
ffprobe -version
.\scripts\hyperframes\install.ps1
```

Setup runs npm ci with lifecycle scripts disabled against a dedicated SHA-512 lockfile. It records local SHA-256 fingerprints under %LOCALAPPDATA%\studio.karaoke.lyrics\hyperframes-0.10.82. Select HyperFrames and click **Verify**. After an executable or browser update, verify the updated binaries independently and move the old runtime folder aside before running setup again. The installer refuses to overwrite an existing folder.

The CLI runs one software browser worker with a temporary profile. It accepts projects up to one hour, 216000 frames, 100 referenced images and 4 MB of plan JSON, with a 30-minute CLI timeout. Local rendering needs no cloud account. Offline behavior with the network physically disconnected has not been certified. The HTML and copies of media are temporary. The saved project is the editable source.

## Data flow

```mermaid
flowchart LR
  A[Media and script] --> B[FFprobe and FFmpeg]
  T[Windows TTS or approved Realtime] --> B
  B --> C[Faster-Whisper and optional WhisperX]
  B --> D[Local timing and onsets]
  C --> E[ScenePlan v1]
  D --> E
  E --> F[React workspace]
  F -->|approved text| G[Rust provider gateway]
  G -->|validated visual fields| E
  F <--> H[SQLite project and revisions]
  F --> I[Shared canvas drawing]
  I --> J[Native frame pipe]
  I --> K[Controlled HTML and HyperFrames CLI]
  J --> L[FFmpeg and FFprobe]
  K --> L
  B --> M[Timed audio mix]
  M --> L
```

The optional motion property extends project version 1. The existing schema at SQLite user_version 5 already stores arbitrary versioned project JSON and up to ten revisions. No database rewrite is necessary. Motion timing uses milliseconds, with the source duration retained in microseconds. Rendering uses frame index and rate. Each MP4 must contain the expected number of video frames, resolution, frame rate and an audio stream.

## Privacy and security

Local imports, previews, cached mixes, projects and revisions may contain sensitive text or media. Model setup downloads are separate from cloud inference. OpenAI Realtime sends the supplied script through a Rust WebSocket after consent and returns mono 24 kHz PCM. See the [official speech guide](https://developers.openai.com/api/docs/guides/text-to-speech). Existing Credential Manager entries remain in Rust. Estimates use configured provider rates and heuristic token counts. Missing rates appear as unknown. Audio token charges may differ. Cancellation cannot reverse charges already incurred.

The renderer accepts data through a strict schema. A fixed drawing function reads base64-encoded JSON. No provider HTML, JavaScript, paths or command arguments are accepted. Rust copies only hash-addressed image proxies. The subprocess environment is rebuilt from an allowlist. Telemetry and update checks are disabled. A Node socket guard restricts TCP destinations to loopback, with a dead proxy and a restrictive composition CSP. Chrome sandboxing is requested explicitly.

These controls have limits. Chrome requires the real Windows USERPROFILE variable on the tested host. Browser data, app data and temp directories are redirected. The CLI runs as the user and can launch subprocesses. There is no Windows AppContainer or OS-level network deny policy. Fingerprints are a locally stored baseline, not publisher signatures. Treat the installed runtime as trusted software. Do not deploy on sensitive workstations before independent isolation and supply-chain review. No external music or stock footage is needed.

