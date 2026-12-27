# Private Mandarin video evaluation · 2026-12-27

The user supplied one vertical 360 × 640 H.264 video with stereo AAC, about 208.65 seconds. The local test used the supplied audio only. No remote provider was called. Private media, captions, application project and derived renders remain outside Git.

## Text comparison

I read the visible Chinese captions, normalized the two script forms, and grouped the reference into 40 eight-character phrases with repeats. The screen sometimes shows different wording between sections. This is a working visual reference, not an independently adjudicated listening transcript. Compare the concatenated Hanzi only using Levenshtein distance divided by 320. Punctuation, spacing and Latin text are excluded. Two spurious Latin segments in the mix during quiet sections are therefore additional errors outside this metric.

| Small CUDA FP16 input | Recognized Hanzi | Edit count | Character error rate |
|---|---:|---:|---:|
| Original mix | 320 | 29 | 9.06% |
| HTDemucs vocal stem | 784 | 612 | 191.25% |
| Vocal stem without previous text conditioning | 320 | 42 | 13.13% |

The vocal-only run repeated short phrases extensively following the break. Insertions can push character error above 100%. A local retry prompt now offers to disable previous segment context when excessive repetition is detected. The original mix performed best on this recording. CPU separation took 55.99 s. Mix transcription took 5.04 s, vocal transcription 9.36 s, and the retry 4.43 s. See tests/song_local.py. Timings include worker startup.

## Timing

The initial mix alignment assigned acoustic spans to 227 of 320 Hanzi. It produced 60 adjacent overlaps. The revised worker maps Traditional text to Simplified characters for alignment on Windows, retains the display text, reconciles unlocked conflicts and marks adjusted intervals estimated. The same mix transcript then had 317 acoustic spans, three estimated, zero nonpositive durations and zero adjacent Hanzi overlaps. Pinyin was populated on all 320. No human pronunciation score was established.

The corrected project uses the 40 reviewed phrases, original mix segment bounds and fresh Mandarin alignment. WhisperX supplied 318 acoustic timings. Two were estimated. Word accuracy and onset accuracy cannot be inferred from this count.

For one visual check I inspected six successive green group highlights on the second line of the input video. At 30 fps their first detected frames were 141, 159, 170, 187, 196 and 214. The corresponding first-character starts in the corrected project were 5.203, 5.465, 5.807, 6.411, 6.733 and 7.358 seconds. They followed those on-screen cues by a median 189 ms and maximum 503 ms. The original visual groups may anticipate singing. This does not measure error against human-marked acoustic onsets. Review early starts and sustained syllables by ear before publication.

This single recording covers repeats and a long instrumental gap. A larger reference set covering tempos, mixed English, multiple voices and independently timed syllables remains necessary. Bengali and English provider output were not tested.
## 0.3 private multilingual delivery

The original .local/song.akls remains unchanged. I translated its corrected text directly into Bengali and English, preserved repeated phrases and generated .local/Multilingual.akls with 40 lines and 80 translations. The working project uses three rows plus a waveform and both languages. A Rust integration check opened both archives, compared every nontranslation line field including timestamps and locks, and matched SHA-256 digests of the original, vocal and instrumental WAVs. No cloud translation was performed on the song.

The native editor reopened the copy and rendered .local/Multilingual.mp4, .local/Bengali.mp4 and .local/English.mp4. Each includes Hanzi and Pinyin with the selected captions. The clean dashboard capture is .local/Dashboard.png. Frames were examined at 19.4, 68 and 139.5 seconds respectively. The checked text was legible without replacement glyphs. Narrow punctuation spacing varies by font. No independent linguistic review was conducted.

### Manual visual timing sample

I marked approximate phrase starts from spectrograms of six 2-second vocal-stem excerpts, reading the first visible consonant or voiced onset before querying the project character starts for those lines. FFT length 1024, hop 80 at 44.1 kHz. The marks are visual estimates on a separated stem, subject to bleed, consonant ambiguity and separation artifacts.

| Phrase (1-based) | Mark s | Project s | Absolute difference ms |
|---|---:|---:|---:|
| 3 | 9.140 | 9.283 | 143 |
| 5 | 16.730 | 16.783 | 53 |
| 7 | 24.450 | 24.503 | 53 |
| 9 | 33.970 | 33.943 | 27 |
| 13 | 49.200 | 49.103 | 97 |
| 25 | 128.500 | 128.583 | 83 |

Median absolute difference 68 ms, linear p95 131.5 ms. These six marks are exploratory. A human listening reference for all syllables remains unavailable. No timing was changed to fit this sample.
