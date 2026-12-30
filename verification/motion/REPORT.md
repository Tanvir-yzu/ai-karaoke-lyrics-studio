# Motion Studio verification

Windows development build, KaraFlow AI 0.8.9, branch feature/motion-studio. No installer was built, signed, published or submitted.

## End-to-end fixture

[Demo with synthetic narration](demo.mp4) · [UI screenshot](workspace.png) · [Minimum-size portrait layout](portrait.png)

![Representative frames at approximately 1.5, 4.5 and 7.5 seconds](frames.jpg)

Windows System.Speech generated an original English WAV of 8.633379 seconds. The debug Tauri test imported it, extracted audio, ran Faster-Whisper tiny on CPU, split words at punctuation, created an editable plan and saved and reopened it using the smoke harness's in-memory SQLite database. The test generated separate local TTS and silent assets. It also aborted Native encoding before starting the measured run. A separate run cancelled HyperFrames at 28% capture, verified temporary project removal, then successfully exported with Native. The smoke test now exercises both cancellation paths.

| Measurement | Native | HyperFrames |
|---|---:|---:|
| Wall time for export | 4.829 s | 23.019 s |
| Peak sampled process tree RSS | 238.7 MiB | 931.2 MiB |
| Video | 1280×720 H.264 | 1280×720 H.264 |
| Frames at 30 fps | 260 | 260 |
| Video duration | 8.666667 s | 8.666667 s |
| Audio duration, AAC | 8.632993 s | 8.632993 s |

Both files decoded through FFmpeg with error checking. The visual comparison measured mean SSIM 0.990834 between the encoded streams. Orbit, Forest and Waves began at 0, 3067 and 5933 ms. The final scene ended at 8633 ms. The final frame covers the fractional end of the recording. Visual inspection confirmed the different illustrations and matching phrases. An earlier run exposed a dropped final Native frame under FFmpeg shortest-stream mode. Motion exports now check frame count against the source clock.

These are single-run observations including encoder startup and runtime validation. Native ran first. Peak RSS sums processes every 200 ms and can double-count shared pages. Results varied with system load. The UI screenshots use the Playwright desktop bridge fixture. The MP4 comes from actual Tauri, Python, HyperFrames and FFmpeg execution.

## Automated checks

| Check | Result |
|---|---|
| TypeScript, Vite, bundled font references | Passed, 230 references. Vite warned about chunk size |
| ESLint, Rust Clippy with warnings denied | Passed |
| Vitest | 75 passed in 18 files |
| Python worker, migration, release, publisher and social tests | 93 passed under UTF-8 mode |
| Rust | 39 passed, 4 ignored |
| Motion UI and existing Studio browser workflow | Passed |

The ignored Rust cases require private projects, authorized API calls or an external download. Windows default Python encoding initially failed to read the BOM in migration 005. UTF-8 mode passed without modifying that migration.

## Repeat on a development machine

Follow the [setup guide](../../docs/MOTION_STUDIO.md). Tested with Node 24.18.0, Chrome 159.0.8154.113, HyperFrames 0.10.82, FFmpeg 8.1.2 and Python 3.12.7. Run from the repository root. For the last four commands keep npm.cmd run dev running separately on port 1420. The smoke harness expects the tiny model, the installed optional runtime, psutil and an English Windows speech voice.

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
cargo test --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
venv\Scripts\python.exe -X utf8 -m pytest ai-engine/tests tests -q
node tests/studio.mjs
cargo build --manifest-path src-tauri/Cargo.toml
New-Item -ItemType Directory -Force .local
.\tests\motion-fixture.ps1
node tests/motion-ui.mjs
venv\Scripts\python.exe tests/motion-smoke.py
venv\Scripts\python.exe tests/motion-verify.py
```

The existing studio.mjs test refreshes sample screenshots. The motion tests place their own outputs in .local. The test uses the actual local model library and creates cached media. No cloud requests are required.

## Open gates

- Live provider planning, billing, consent flow and OpenAI Realtime speech were not exercised. No paid calls were made.
- WhisperX alignment, sung and multilingual inputs, hardware-specific 1080p and 4K exports, batch creation and complex multitrack editing still need dedicated desktop runs.
- HyperFrames timeout recovery, adversarial runtime isolation, network-disconnected operation, full dependency review and forced-exit cleanup remain unverified. Three early interrupted test runs left synthetic projects in %TEMP% under .tmptsmfHU, .tmpzBjpM0 and .tmpL8JRr6. Automatic review blocked the recursive cleanup command for the first two. The final cancellation test removed its own project.
- Installer, signing, production resource paths, updater, accessibility and full Windows regression gates remain open. This is a development feature.

