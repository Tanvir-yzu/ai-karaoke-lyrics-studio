"""Stage runtime files in a fresh isolated directory before invoking NSIS."""

import hashlib
import json
import shutil
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
resources = root / ".local/resources"
target = Path(tempfile.mkdtemp(dir=root / ".local", prefix="bundle-"))
config = json.loads((root / "src-tauri/installer.conf.json").read_text())
config["bundle"]["createUpdaterArtifacts"] = False  # final bytes are signed in the protected step
manifest = config["bundle"]["resources"]
omitted = 0
kept = 0
hashes = {
    f"engine/{p.name}": hashlib.sha256(p.read_bytes()).hexdigest()
    for p in (root / "ai-engine").glob("*.py")
}
for directory in ("bin", "engine", "python"):
    origin = resources / directory
    if not origin.is_dir():
        raise FileNotFoundError(origin)
    for src in origin.rglob("*"):
        if src.is_symlink() or src.is_junction():
            raise ValueError("Unexpected resource link")
        if not src.is_file():
            continue
        rel = src.relative_to(resources)
        if (
            src.suffix.lower()
            in {
                ".akls",
                ".mp4",
                ".wav",
                ".mp3",
                ".safetensors",
                ".ckpt",
                ".pt",
                ".pem",
                ".key",
                ".pfx",
                ".sqlite",
                ".dpapi",
                ".pending",
                ".env",
            }
            or "profiles" in {part.lower() for part in rel.parts}
            or src.name in {"model.bin", "pytorch_model.bin", "Cookies", "Login Data"}
        ) and (
            rel.as_posix() != "python/packages/pip/_vendor/certifi/cacert.pem"
            or b"PRIVATE KEY" in src.read_bytes()
        ):
            raise ValueError("Unexpected private or model asset in resources")
        if rel.parent == Path("engine") and src.suffix.lower() == ".py":
            continue  # supplied by the current ai-engine wildcard
        size = src.stat().st_size
        if (
            "__pycache__" in rel.parts
            or src.suffix.lower() in {".pyc", ".pyo", ".pyi", ".pdb"}
            or (
                "packages" in rel.parts
                and ("tests" in rel.parts or "test" in rel.parts)
                and not any(
                    x in src.name.lower() for x in ("license", "copying", "notice")
                )
            )
        ):
            omitted += size
            continue
        dst = target / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dst)
        hashes[rel.as_posix()] = hashlib.sha256(dst.read_bytes()).hexdigest()
        kept += size
    del manifest["../.local/resources/" + directory + "/"]
    manifest["../.local/" + target.name + "/" + directory + "/"] = directory + "/"
for name in (
    "bin/ffmpeg.exe",
    "bin/ffprobe.exe",
    "python/python.exe",
    "python/packages/playwright/driver/node.exe",
    "python/python312.zip",
    "engine/FFmpeg-LICENSE.txt",
):
    assert (target / name).is_file()
wheel = target / "engine/yt_dlp-2026.12.12-py3-none-any.whl"
if (
    hashlib.sha256(wheel.read_bytes()).hexdigest()
    != "76b13e5485f34841bf10807be1103bb9d8e0551c0aef9aedbfd0e8eb69d9d974"
):
    raise ValueError("Downloader package digest mismatch")
(root / ".local/staged.json").write_text(json.dumps(config), encoding="utf8")
(root / ".local/runtime-hashes.json").write_text(
    json.dumps(hashes, sort_keys=True), encoding="utf8"
)
print(target.name, "staged", kept, "omitted", omitted)
