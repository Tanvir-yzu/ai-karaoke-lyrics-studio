# Windows installation

For Windows 11 x64 use the per-user installer under src-tauri/target/release/bundle/nsis named AI Karaoke Lyrics Studio_0.3.3_x64-setup.exe. This unsigned test build includes Python, Faster-Whisper, Pinyin, FFmpeg, FFprobe, fonts and templates. WebView2 is required. There is no Node or Rust requirement on the target computer.

This package is for evaluation only. Close other versions first and back up user data. The Start Menu entry opens %LOCALAPPDATA%\AI Karaoke Lyrics Studio\karaoke-studio.exe. Project storage and optional packages are in %LOCALAPPDATA%\studio.karaoke.lyrics. Other model caches can reside under the user profile.

Use AI Model Manager for optional CPU packages or NVIDIA libraries. Transcription models, alignment weights and separation weights are separate downloads. CPU editing works without an NVIDIA driver. Choose the CPU alignment device unless your PyTorch runtime supports CUDA.

For upgrade, close the app and run the newer NSIS setup. Keep a backup of the data directory. Use Windows Installed Apps for removal. Uninstallation has not been verified. Avoid selecting any option that removes application data if you need to retain local files. Do not install MSI and NSIS versions over each other.
The older 0.1.1 WiX package is src-tauri/target/release/bundle/msi/AI Karaoke Lyrics Studio_0.1.1_x64_en-US.msi. It was built but has not been installed.

Verify SHA-256 with Get-FileHash. The 0.3.3 evaluation installer digest is A1A3E2209AF97974D34D5CF7BA5D57B5EE9556B4CE5863EE6D88B470EDCD17B7.
