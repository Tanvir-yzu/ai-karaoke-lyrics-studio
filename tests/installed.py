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
