"""Offline timing experiment on isolated Mandarin utterances with known placement."""

import json
import os
import sys
from math import ceil
from pathlib import Path
from statistics import mean, median

import numpy as np
from scipy.io import wavfile

os.environ["HF_HUB_OFFLINE"] = "1"
sys.path.insert(0, str(Path("ai-engine").resolve()))
import worker as w


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, row = row, [i]
        for j, y in enumerate(b, 1):
            row.append(min(prev[j] + 1, row[-1] + 1, prev[j - 1] + (x != y)))
    return row[-1]


def main():
    sys.argv.append("--reuse")
    device = "cuda" if "--cuda" in sys.argv else "cpu"
    opts = {
        "model": "base",
        "device": device,
        "compute": "float16" if device == "cuda" else "int8",
        "language": "zh",
    }
    if "--english" in sys.argv:
        import re

        opts["language"] = "en"
        prediction = w.transcribe(".local/reading08.wav", opts, lambda _: None)
        target = [
            "the",
            "blue",
            "train",
            "crosses",
            "a",
            "quiet",
            "valley",
            "before",
            "the",
            "morning",
            "fog",
            "lifts",
        ]
        words = re.findall(
            "[a-z]+", " ".join(l["text"] for l in prediction["lines"]).lower()
        )
        errors = distance(target, words)
        print(
            json.dumps(
                {
                    "words": len(target),
                    "word_edits": errors,
                    "wer": errors / len(target),
                    "hypothesis": words,
                }
            )
        )
        return
    ref = "你好欢迎来到我们的音乐教室今天我们一起学习中文"
    for _ in range(2):
        result = w.transcribe(".local/audio.wav", opts, lambda _: None)
        got = "".join(
            c["text"]
            for l in result["lines"]
            for c in l["chars"]
            if c["text"].isalpha()
        )
        print(
            json.dumps(
                dict(
                    device=device,
                    **result["performance"],
                    characters=len(ref),
                    edits=distance(ref, got),
                    cer=distance(ref, got) / len(ref),
                )
            ),
            flush=True,
        )
    if device == "cuda":
        return
    # Reference is generated before alignment, independently of predicted times.
    labels = "春夏秋冬"
    audio = []
    reference = []
    for i, _ in enumerate(labels):
        rate, wave = wavfile.read(f".local/season{i}.wav")
        assert wave.ndim == 1
        active = np.flatnonzero(np.abs(wave.astype(float)) > 327)
        part = wave[active[0] : active[-1] + 1]
        audio.extend([np.zeros(rate // 4, dtype=wave.dtype), part])
        end = sum(map(len, audio))
        reference.append(((end - len(part)) / rate, end / rate))
    audio.append(np.zeros(rate // 4, dtype=wave.dtype))
    path = ".local/seasons.wav"
    wavfile.write(path, rate, np.concatenate(audio))
    line = w.line(labels, 0, int(sum(map(len, audio)) * 1e6 / rate))
    observed = w.align(
        path, {"device": "cpu", "language": "zh", "lines": [line]}, lambda _: None
    )[0]["chars"]
    errors = [
        abs(c[k] / 1000 - t * 1000)
        for c, r in zip(observed, reference, strict=True)
        if c["source"] == "acoustic"
        for k, t in zip(("start", "end"), r, strict=True)
    ]
    print(
        json.dumps(
            {
                "reference": reference,
                "matched": len(errors) // 2,
                "unmatched": len(labels) - len(errors) // 2,
                "mae_ms": mean(errors) if errors else None,
                "median_ms": median(errors) if errors else None,
                "p95_ms": sorted(errors)[ceil(len(errors) * 0.95) - 1]
                if errors
                else None,
            }
        )
    )


if __name__ == "__main__":
    main()
