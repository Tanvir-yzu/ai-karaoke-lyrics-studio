"""Offline evaluation. Input and transcripts remain local and untracked."""

import hashlib
import itertools
import json
import os
import subprocess
import sys
import time
from collections import Counter
from pathlib import Path

import regex

release = Path("src-tauri/target/release").resolve()
source = Path(sys.argv[1]).resolve()
with source.open("rb") as stream:
    name = hashlib.file_digest(stream, "sha256").hexdigest()[:12]
dest = Path(".local") / name
dest.mkdir(exist_ok=True)
dest = dest.resolve()
audio = dest / "audio.wav"
env = {k: v for k, v in os.environ.items() if not k.endswith(("_KEY", "_TOKEN"))}
env.update(
    HF_HUB_OFFLINE="1",
    HF_HUB_DISABLE_TELEMETRY="1",
    STUDIO_DATA=str(Path(os.environ["LOCALAPPDATA"]) / "studio.karaoke.lyrics"),
    PATH=str(release / "bin")
    + os.pathsep
    + str(Path(os.environ["SYSTEMROOT"]) / "System32"),
)
if not audio.exists():
    subprocess.run(
        [
            release / "bin/ffmpeg.exe",
            "-v",
            "error",
            "-nostdin",
            "-protocol_whitelist",
            "file",
            "-f",
            "mov",
            "-i",
            source,
            "-vn",
            "-ac",
            "2",
            "-ar",
            "44100",
            "-c:a",
            "pcm_s16le",
            audio,
        ],
        check=True,
    )


def task(label, cmd, **params):
    file = dest / (label + ".json")
    if file.exists():
        return json.loads(file.read_text(encoding="utf8"))
    start = time.perf_counter()
    print("Starting", label, flush=True)
    proc = subprocess.run(
        [
            release / "python/python.exe",
            "-I",
            "-X",
            "utf8",
            release / "engine/worker.py",
        ],
        check=False,
        input=json.dumps(
            {
                "id": "test",
                "job": "test",
                "version": 1,
                "command": cmd,
                "params": params,
            }
        ).encode(),
        env=env,
        capture_output=True,
        timeout=1200,
    )
    if proc.returncode:
        raise RuntimeError(proc.stderr[-500:])
    response = json.loads(proc.stdout.splitlines()[-1])
    if "error" in response:
        raise RuntimeError(response["error"])
    result = response["result"]
    file.write_text(json.dumps(result, ensure_ascii=False), encoding="utf8")
    print(label, round(time.perf_counter() - start, 2), flush=True)
    return result


def evaluate(label, path):
    data = task(
        label,
        "transcribe",
        audio=str(path),
        model="small",
        device="cuda",
        compute="float16",
        language="zh",
    )
    rows = data["lines"]
    print(
        "segments", len(rows), "words", sum(len(r["words"]) for r in rows), flush=True
    )
    aligned = task(
        label
        + "-aligned-"
        + hashlib.sha256((release / "engine/worker.py").read_bytes()).hexdigest()[:8],
        "align",
        audio=str(path),
        language="zh",
        device="cpu",
        lines=rows,
    )
    han = [
        c for r in aligned for c in r["chars"] if regex.fullmatch(r"\p{Han}", c["text"])
    ]
    print(
        "han",
        len(han),
        "pinyin",
        sum(bool(c["pinyin"]) for c in han),
        "source",
        Counter(c["source"] for c in han),
        "nonpositive",
        sum(c["start"] >= c["end"] for c in han),
        "adjacent overlaps",
        sum(c["end"] > d["start"] for c, d in itertools.pairwise(han)),
        flush=True,
    )


evaluate("mix", audio)
if not (dest / "vocals.wav").exists():
    task("stems", "separate", audio=str(audio), device="cpu")
evaluate("vocals", dest / "vocals.wav")

if len(sys.argv) > 2:
    from rapidfuzz.distance import Levenshtein

    sys.path.insert(0, str(Path("ai-engine").resolve()))
    from worker import alignment_text

    def hanzi(text):
        return alignment_text("".join(regex.findall(r"\p{Han}", text)))

    reference = hanzi(Path(sys.argv[2]).read_text(encoding="utf8"))
    if not reference:
        raise ValueError("Provide a UTF-8 Hanzi reference")
    task(
        "retry",
        "transcribe",
        audio=str(dest / "vocals.wav"),
        device="cuda",
        model="small",
        compute="float16",
        language="zh",
        context=False,
    )
    for label in ("mix", "vocals", "retry"):
        rows = json.loads((dest / (label + ".json")).read_text(encoding="utf8"))[
            "lines"
        ]
        hypothesis = hanzi("".join(r["text"] for r in rows))
        edits = Levenshtein.distance(reference, hypothesis)
        print(
            label,
            "reference",
            len(reference),
            "recognized",
            len(hypothesis),
            "edits",
            edits,
            "CER",
            edits / len(reference),
        )
