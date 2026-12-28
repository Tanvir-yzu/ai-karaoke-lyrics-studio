## 0.6 transfer profile

Media probing, image extraction, conversion and the publishing sidecar run outside React. File hashing runs on a blocking worker. Video bytes stay out of JSON IPC. YouTube uses 8 MiB chunks and Meta streams 256 KiB blocks. Single-operation admission serializes sensitive actions. Local queue display polls every 2.5 seconds and reminders every 30 seconds. History reads all rows, so long-term high volume, large-file throughput and memory use on slow networks still need measurement. No synthetic progress is generated.

---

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

## 0.3 measurements

The native three-output run completed in 648 seconds for three 208.679 s multilingual videos, approximately 29 output frames per second in aggregate. The final isolated runtime check on the original speech fixture took 1.19 s for status, 2.02 s for Mandarin integrity and status, 1.89 s CPU inference, 11.30 s CPU alignment and 3.14 s CUDA inference. These are single observed runs. Normal-speed Chrome checks reported zero dropped frames over nine sampled windows. Uncompressed packaging inputs excluded 19,526,376 bytes. The NSIS executable decreased from 330,409,987 to 324,690,016 bytes, a difference of 5,719,971 bytes.
