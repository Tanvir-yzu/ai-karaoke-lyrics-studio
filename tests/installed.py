"""Exercise bundled Python and FFmpeg with cached weights. Run from the repository."""

import json
import os
import subprocess
import sys
import time
from pathlib import Path

app = Path(os.environ["LOCALAPPDATA"]) / "AI Karaoke Lyrics Studio"
data = app.parent / "studio.karaoke.lyrics"
if "--staged" in sys.argv:
    app = Path("src-tauri/target/release").resolve()
if "--runtime" in sys.argv:
    app = Path(sys.argv[sys.argv.index("--runtime") + 1]).resolve()
for tool in ["ffmpeg", "ffprobe"]:
    subprocess.run(
        [app / "bin" / (tool + ".exe"), "-version"],
        stdout=subprocess.DEVNULL,
        check=True,
    )
env = dict(
    os.environ,
    STUDIO_DATA=str(data),
    PATH=str(app / "bin")
    + os.pathsep
    + str(Path(os.environ["SYSTEMROOT"]) / "System32"),
    HF_HUB_OFFLINE="1",
    HF_HUB_DISABLE_TELEMETRY="1",
)


def call(name, **params):
    start = time.monotonic()
    req = {"command": name, "version": 1, "id": "test", "job": "test", "params": params}
    result = subprocess.run(
        [
            app / "python/python.exe",
            "-B",
            "-I",
            "-X",
            "utf8",
            (
                Path("ai-engine/worker.py").resolve()
                if "--runtime" in sys.argv
                else app / "engine/worker.py"
            ),
        ],
        input=json.dumps(req).encode(),
        env=env,
        capture_output=True,
        timeout=180,
        check=True,
    )
    msgs = [json.loads(s) for s in result.stdout.splitlines()]
    print(name, round(time.monotonic() - start, 2), flush=True)
    if "error" in msgs[-1]:
        raise RuntimeError(msgs[-1]["error"])
    return msgs[-1]["result"]


audio = str(Path(".local/中文.wav").absolute())
print(call("status")["modules"])
assert call("verify_model", model="zh")["zh"]
r = call(
    "transcribe", audio=audio, device="cpu", model="base", compute="int8", language="zh"
)
assert r["lines"][0]["words"]
aligned = call("align", audio=audio, device="cpu", language="zh", lines=r["lines"])
count = sum(c["source"] == "acoustic" for line in aligned for c in line["chars"])
print("Aligned", count, flush=True)
assert count > 0
if "--cuda" in sys.argv:
    assert call(
        "transcribe",
        audio=audio,
        device="cuda",
        model="base",
        compute="float16",
        language="zh",
    )["lines"]

if "--alignment-cuda" in sys.argv:
    print(call("test_alignment_cuda"))
    gpu = call("align", audio=audio, device="cuda", language="zh", lines=r["lines"])
    matches = [c for row in gpu for c in row["chars"] if c["source"] == "acoustic"]
    assert matches and all(0 <= c["start"] < c["end"] for c in matches)
    print("CUDA aligned", len(matches))

if "--region" in sys.argv:
    row = max(aligned, key=lambda r: len(r["chars"]))
    chosen = row["chars"][1:5]
    part = {
        **row,
        "chars": chosen,
        "words": [],
        "text": "".join(c["text"] for c in chosen),
        "start": chosen[0]["start"],
        "end": chosen[-1]["end"],
    }
    chunk = call("align", audio=audio, device="cpu", language="zh", lines=[part])[0]
    assert [x["id"] for x in chunk["chars"]] == [x["id"] for x in chosen]
    assert all(
        part["start"] <= x["start"] < x["end"] <= part["end"] for x in chunk["chars"]
    )
    assert any(x["source"] == "acoustic" for x in chunk["chars"])
    print("Region aligned", len(chosen))
