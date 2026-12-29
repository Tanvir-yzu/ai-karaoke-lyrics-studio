"""Check the NSIS manifest, packaged isolated downloader and NSIS payload CRC."""

import hashlib
import json
import os
import subprocess
import tempfile
import zlib
from pathlib import Path

release = (
    Path(os.environ.get("CARGO_TARGET_DIR", "src-tauri/target")) / "release"
).resolve()
config = json.loads(Path("src-tauri/tauri.conf.json").read_text())
version = config["version"]
setup = release / f"bundle/nsis/{config['productName']}_{version}_x64-setup.exe"
manifest = (release / "nsis/x64/installer.nsi").read_text(encoding="utf-8-sig")
engine = release / "engine"
for line in manifest.splitlines():
    if "/oname=" not in line:
        continue
    destination = Path(line.split("/oname=", 1)[1].split('"', 1)[0].lower())
    assert "profiles" not in destination.parts
    assert "__pycache__" not in destination.parts
    assert destination.name not in {"cookies", "login data"}
    assert destination.suffix not in {
        ".dpapi",
        ".pending",
        ".sqlite",
        ".mp4",
        ".wav",
        ".mp3",
        ".key",
        ".pfx",
        ".env",
    }

for name in (
    "social.py",
    "worker.py",
    "publisher.py",
    "publish_browser.py",
    "publish_auth.py",
):
    assert manifest.count("oname=engine\\" + name + '"') == 1
    assert (engine / name).read_bytes() == (Path("ai-engine") / name).read_bytes()
for path in (
    "bin/ffmpeg.exe",
    "bin/ffprobe.exe",
    "python/python.exe",
    "python/packages/playwright/driver/node.exe",
    "engine/yt_dlp-2026.12.12-py3-none-any.whl",
):
    assert "oname=" + path.replace("/", "\\") + '"' in manifest
    assert (release / path).is_file()
with tempfile.TemporaryDirectory() as tmp:
    result = subprocess.run(
        [release / "python/python.exe", "-B", "-I", engine / "social.py", tmp, tmp],
        input=json.dumps({"action": "status"}),
        text=True,
        capture_output=True,
        check=True,
        timeout=30,
    )
    assert json.loads(result.stdout)["result"]["version"] == "2026.12.12"
    check = subprocess.run(
        [
            release / "python/python.exe",
            "-I",
            "-B",
            "-X",
            "utf8",
            engine / "publisher.py",
        ],
        env={**os.environ, "KARAFLOW_PUBLISH": tmp},
        input=json.dumps(
            {
                "jsonrpc": "2.0",
                "method": "diagnostics",
                "params": {"probe": True},
                "id": "test",
            }
        ),
        text=True,
        capture_output=True,
        timeout=90,
        check=True,
    )
    probe = json.loads(check.stdout)["result"]
    assert probe["playwright"] == "1.66.1"
    print(probe["python"], probe["playwright"], probe["compatibility"])
data = setup.read_bytes()
assert data[:2] == b"MZ"
assert zlib.crc32(memoryview(data)[512:-4]) == int.from_bytes(data[-4:], "little")
print(setup.name, len(data), hashlib.sha256(data).hexdigest())
