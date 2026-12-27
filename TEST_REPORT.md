# Verification report · Windows 11 Pro build 26300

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
