"""Run a debug build against the Vite dev server with a synthetic fixture."""
import os
from pathlib import Path
import subprocess
import time

import psutil


def benchmark():
    log = Path(".local/motion-run.log")
    peaks = {"native": 0, "hyperframes": 0}
    with log.open("wb") as report:
        app = psutil.Popen(
            ["src-tauri/target/debug/karaflow.exe"],
            env=dict(os.environ, STUDIO_SMOKE="1", STUDIO_MOTION="1"),
            stderr=report,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
        try:
            for _ in range(1800):
                time.sleep(0.2)
                messages = log.read_text(encoding="utf8", errors="replace")
                if 'Motion test "FAIL' in messages:
                    raise RuntimeError(messages[-1600:])
                if 'Motion test "PASS' in messages:
                    print(messages[-800:])
                    print("Peak sampled process tree RSS (bytes)", peaks)
                    break
                if "Begin native" not in messages:
                    continue
                key = "hyperframes" if 'Motion test "Native ' in messages and '.mp4' in messages else "native"
                total = 0
                for proc in [app, *app.children(recursive=True)]:
                    try:
                        total += proc.memory_info().rss
                    except psutil.NoSuchProcess:
                        pass
                peaks[key] = max(peaks[key], total)
            else:
                raise TimeoutError("Motion smoke test timed out")
        finally:
            for proc in reversed(app.children(recursive=True)):
                try:
                    proc.kill()
                except psutil.NoSuchProcess:
                    pass
            app.kill()
            app.wait()


if __name__ == "__main__":
    benchmark()

