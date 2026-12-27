# Local performance observations · 2026-12-27

Windows 11 Pro build 26300, 16 logical CPUs, about 16 GB RAM, RTX 4050 Laptop 6141 MiB. These single runs share the machine with development tools. No speedup is inferred.

## Worker

Run python -X utf8 tests/profile_local.py after preparing the speech fixture, installing the bundled runtime and optional packages, and caching the models. It uses the installed interpreter and repository worker offline. Times include process launch, imports, model initialization and processing for 9.908 s of normalized Mandarin speech. The worker RSS is sampled every 100 ms and may miss peaks.

| Stage | Wall seconds | Peak sampled worker MiB |
|---|---:|---:|
| Base INT8 CPU | 2.52 | 332.3 |
| WhisperX Mandarin CPU | 11.33 | 1921.9 |
| Base FP16 CUDA | 2.81 | 866.1 |
| HTDemucs CPU | 9.24 | 1787.2 |

A separate staged runtime test took 0.95 s for status, 1.89 s for offline Mandarin integrity and status, 1.77 s for CPU transcription, 10.36 s for alignment and 2.17 s for CUDA transcription. These runs do not isolate loading time. GPU process RSS excludes VRAM.

## Rendering

Native WebView test, 1080 × 1920, 30 fps, 297 video frames plus AAC, title overlay and audio layer. The original project took 8.5 s with libx264, 8.6 s with NVENC and 10.2 s with Quick Sync. The imported copy took 8.5, 7.8 and 8.2 s respectively. Chrome reported zero dropped frames playing the first CPU output muted. Encoder timings include browser compositing and transfer. The NSIS development package is about 315 MiB without large weights.

## Limits

Proxy video, lazy imports, per-request unloading, zoomed lyric viewport filtering, saved stage outputs and a serial work queue bound some costs. Long sessions, peak VRAM, idle and startup metrics, cache growth, editor frame rate, seek latency and sustained performance still need instrumentation. Models reload between uncached jobs. No long-song benchmark is available.