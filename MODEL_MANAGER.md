# Model setup

## Fix a missing torch or safetensors module

The Windows app uses its own Python runtime. Installing torch in a system Python or the development venv does not update the installed app.

1. Open **AI Model Manager** and choose **Install or repair optional AI packages** (called **Install optional AI packages** in older builds). Allow several GB of free space and internet access.
2. Choose **Refresh resources**. Check that torch, torchaudio, safetensors, whisperx and demucs show **Installed**. Try CPU first. For Mandarin alignment, download **WhisperX · Mandarin** separately.
3. For an NVIDIA GPU, install **CUDA PyTorch for WhisperX and Demucs**, then choose **Test and enable CUDA alignment**. Faster-Whisper uses separate CUDA libraries. If the test fails, keep alignment and separation on CPU.

For transcription alone, select an installed Faster-Whisper model or download one in **AI Model Manager**. Under **Transcribe**, choose CPU, clear **Use isolated vocals** and **Auto Generate includes WhisperX**, then choose **Transcribe locally**. Start with Base, or try Small or Medium if you have more memory. Imports require a compatible CTranslate2 model folder matching a listed size.

Launch without models for manual editing. AI Model Manager reports Python modules, CPU threads, RAM, CTranslate2 device count and cached models. The model list follows Faster-Whisper's multilingual registry. Downloads require confirmation. Local transcription, Auto Generate and the CUDA transcription check list installed alternatives before requesting a missing model. Cancel to return to the editor and select an installed model under Transcribe. Switching devices cannot provide missing weights. Weight artifacts with published LFS metadata are checked, and the selected transcription revision is recorded in the local models directory.

The Hugging Face cache holds transcription and Demucs files. The app data models/zh folder holds the Mandarin alignment files. Base used 147,882,941 bytes and Small used 486,212,372 bytes in the observed cache. Other download sizes are unverified. Incomplete files or checksum errors require repair or a fresh download. The installer contains no large model weights.

Install optional packages for WhisperX or Demucs, then explicitly download the Mandarin alignment model if needed. Setup uses pip binary wheels and the packaged Demucs wheel. Allow several GB for expanded packages and temporary files. The selection belongs to each project.

## Managed copies

For an installed Faster-Whisper folder, choose Import beside its model size, select a trusted CTranslate2 source, then choose the destination parent. This creates a private copy and records SHA-256 digests. Verify offline compares against the recorded copy. A matching digest does not establish origin or compatibility. Remove copy requires confirmation and retains the source and shared caches. Default applies to new projects. Online checks can download newer files.

Mandarin alignment verification checks the pinned weight digest. Online downloads report completed file counts. Transfer resume depends on the underlying Hub cache. Shared weights, interrupted staging folders and optional dependencies have no general in-app cleanup yet. Each worker exits after the request.
