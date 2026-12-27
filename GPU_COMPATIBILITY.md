# Acceleration

A detected GPU does not establish usable libraries. The development test ran Faster-Whisper Base FP16 on an RTX 4050 Laptop with NVIDIA cuBLAS 12.9.2.10. Without the DLL the worker reported cublas64_12.dll missing. Use CPU INT8 or install matching NVIDIA libraries in Model Manager. CUDA drivers remain a system prerequisite.

WhisperX and Demucs depend on PyTorch. Default optional packages were tested on CPU. Select CPU alignment independently of CTranslate2. For low memory, reduce model size or switch to CPU. The export inspector runs three-frame FFmpeg tests before listing additional encoders. If one fails at project resolution, retry libx264.