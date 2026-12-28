"""Check the NSIS manifest, packaged isolated downloader and NSIS payload CRC."""

import hashlib
import json
import os
import subprocess
import tempfile
import zlib
from pathlib import Path

release = (Path(os.environ.get("CARGO_TARGET_DIR", "src-tauri/target")) / "release").resolve()
version = json.loads(Path("src-tauri/tauri.conf.json").read_text())["version"]
setup = release / f"bundle/nsis/KaraFlow_{version}_x64-setup.exe"
manifest = (release / "nsis/x64/installer.nsi").read_text(encoding="utf-8-sig")
engine = release / "engine"
for name in ("social.py", "worker.py"):
    assert manifest.count("oname=engine\\" + name + '"') == 1
    assert (engine / name).read_bytes() == (Path("ai-engine") / name).read_bytes()
for path in (
    "bin/ffmpeg.exe",
    "bin/ffprobe.exe",
    "python/python.exe",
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
data = setup.read_bytes()
assert data[:2] == b"MZ"
assert zlib.crc32(memoryview(data)[512:-4]) == int.from_bytes(data[-4:], "little")
print(setup.name, len(data), hashlib.sha256(data).hexdigest())
