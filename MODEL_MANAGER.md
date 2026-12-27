# Model setup

Launch without models for manual editing. AI Model Manager reports Python modules, CPU threads, RAM, CTranslate2 device count and cached models. The model list follows Faster-Whisper's multilingual registry. Downloads require confirmation. Weight artifacts with published LFS metadata are checked, and the selected transcription revision is recorded in the local models directory.

The Hugging Face cache holds transcription and Demucs files. The app data models/zh folder holds the Mandarin alignment files. Base used 147,882,941 bytes and Small used 486,212,372 bytes in the observed cache. Other download sizes are unverified. Incomplete files or checksum errors require repair or a fresh download. The installer contains no large model weights.

Install optional packages for WhisperX or Demucs, then explicitly download the Mandarin alignment model if needed. Setup uses pip binary wheels and the packaged Demucs wheel. Allow several GB for expanded packages and temporary files. The selection belongs to each project.