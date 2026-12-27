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