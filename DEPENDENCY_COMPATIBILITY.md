# Compatibility matrix

| Component | Observed version | Evidence |
|---|---|---|
| Windows 11 Pro x64 | 10.0.26300 | Native window, NSIS setup, upgrade |
| WebView2 | 159.0.4402.78 | Native playback and canvas |
| Cargo MSVC | 1.100.1 | Tauri 2 builds and tests |
| Node | 24.18.0 | Vite 7, React 19, TypeScript 5.9 |
| Python | 3.12.7 dev, 3.12.10 embedded | Worker and optional packages |
| Faster-Whisper / CTranslate2 | 1.2.1 / 4.9.5 | CPU INT8 and CUDA FP16 |
| PyAV | 16.1.0 | Pinned after 19.1.0 rejected metadata_errors |
| WhisperX | 3.8.6 | Torch and Torchaudio 2.8.0 CPU, Transformers 4.57.6 |
| PyTorch GPU | Torch and torchaudio 2.11.0+cu128, torchvision 0.26.0+cu128 | Isolated overlay for Mandarin alignment and separation on RTX 4050 |
| Demucs | 4.0.1 | HTDemucs via safetensors |
| NVIDIA cuBLAS | 12.9.2.10 | Required for CTranslate2 FP16 here |
| FFmpeg and FFprobe | 8.1.2 Gyan full | H.264 CPU and NVENC, AAC, probes |

Use the checked-in lockfiles. The optional Python sets are complete environment snapshots. They replace some core package versions, including huggingface_hub. The GPU lock adds NVIDIA components separately. Package build dependencies and installer tools still need internet on a fresh build host.