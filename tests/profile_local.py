"""Profile only locally cached AI assets and synthetic fixture, without credentials."""

import json
import os
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

import psutil

root = Path(os.environ["LOCALAPPDATA"]) / "studio.karaoke.lyrics"
installed = root.parent / "AI Karaoke Lyrics Studio"
env = dict(
    os.environ,
    STUDIO_DATA=str(root),
    HF_HUB_OFFLINE="1",
    HF_HUB_DISABLE_TELEMETRY="1",
    PATH=str(installed / "bin")
    + os.pathsep
    + str(Path(os.environ["SYSTEMROOT"]) / "System32"),
)


def run(cmd, **params):
    start = time.perf_counter()
    with (
        tempfile.TemporaryFile() as stdout,
        subprocess.Popen(
            [
                installed / "python/python.exe",
                "-I",
                "-X",
                "utf8",
                "ai-engine/worker.py",
            ],
            stdin=subprocess.PIPE,
            stdout=stdout,
            env=env,
        ) as proc,
    ):
        proc.stdin.write(
            (
                json.dumps(
                    {
                        "command": cmd,
                        "params": params,
                        "version": 1,
                        "id": "profile",
                        "job": "profile",
                    }
                )
                + "\n"
            ).encode()
        )
        proc.stdin.close()
        ps = psutil.Process(proc.pid)
        peak = 0
        while proc.poll() is None:
            try:
                peak = max(peak, ps.memory_info().rss)
            except psutil.NoSuchProcess:
                break
            time.sleep(0.1)
        stdout.seek(0)
        messages = [json.loads(s) for s in stdout]
        if not messages:
            raise RuntimeError(proc.returncode)
        response = messages[-1]
        if "error" in response:
            raise RuntimeError(response["error"])
        print(
            cmd,
            params["device"],
            round(time.perf_counter() - start, 2),
            "s",
            round(peak / 2**20, 1),
            "peak MiB",
            flush=True,
        )
        return response["result"]


with tempfile.TemporaryDirectory() as tmp:
    audio = str(Path(tmp) / "fixture.wav")
    shutil.copyfile(".local/audio.wav", audio)
    result = run(
        "transcribe",
        audio=audio,
        model="base",
        language="zh",
        device="cpu",
        compute="int8",
    )
    run("align", audio=audio, device="cpu", language="zh", lines=result["lines"])
    run(
        "transcribe",
        audio=audio,
        model="base",
        language="zh",
        device="cuda",
        compute="float16",
    )
    run("separate", audio=audio, device="cpu")
    for name in ("vocals.wav", "instrumental.wav"):
        assert (Path(tmp) / name).stat().st_size > 10000
