# Local AI

The Python worker runs Faster-Whisper and optional WhisperX and Demucs. Pypinyin provides phrase-aware tone marks, numbers and plain output. Manually edited pronunciations have their own lock. RapidFuzz matches corrected text against successive candidate lines at a threshold of 65. Unmatched lyrics require review. Matching is greedy. It does not solve arbitrary realignment across different line breaks.

Auto Generate runs enabled stages in order. Transcription is saved before alignment and alignment before translation. Reuse the Alignment or Translation tabs after correcting text. Cached results are local. Resource use grows with source duration and model size. Restart an interrupted operation after checking the last saved stage.