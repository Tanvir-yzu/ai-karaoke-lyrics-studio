"""Windows-only isolated NSIS upgrade. Run explicitly from the repository root.
Builds two versions from the same source with test-only identities and a local updater key.
No public release or production profile access. Requires built dist/ and npm ci.
"""

import json
import os
import shutil
import sqlite3
import subprocess
import tempfile
import time
import uuid
from pathlib import Path

root = Path.cwd()
assert os.name == "nt" and (root / "dist/index.html").exists()
cli = root / "node_modules/.bin/tauri.cmd"
name = "KaraFlowQA" + uuid.uuid4().hex[:10]
identifier = "studio.karaoke.qa" + name[-10:]
profile = Path(os.environ["LOCALAPPDATA"]) / identifier
install = profile.parent / name
assert not install.exists() and not profile.exists()
print("QA identity", name, identifier, flush=True)
env = {
    k: v
    for k, v in os.environ.items()
    if not k.startswith(("KF_", "TAURI_SIGNING_", "STUDIO_"))
}
env["CI"] = "true"
env["CARGO_TARGET_DIR"] = str(root / ".local/upgrade-target")
env["CARGO_BUILD_JOBS"] = "4"
env["KF_BUILD_MODE"] = "Upgrade test"
before, after = "0.6.99", "0.7.0"


def run(args, **kwargs):
    subprocess.run(args, check=True, env=env, **kwargs)


def wait_for(path):
    for _ in range(180):
        if path.exists():
            return
        time.sleep(1)
    raise TimeoutError(path)


with tempfile.TemporaryDirectory(prefix="karaflow-lab-") as tmp:
    base = Path(tmp)
    src = base / "src-tauri"
    src.mkdir()
    for folder in ["src", "migrations", "capabilities", "icons"]:
        shutil.copytree(root / "src-tauri" / folder, src / folder)
    for f in ["build.rs", "Cargo.toml", "Cargo.lock"]:
        shutil.copyfile(root / "src-tauri" / f, src / f)
    for folder in ["scripts", "ai-engine", "dist"]:
        shutil.copytree(
            root / folder,
            base / folder,
            ignore=shutil.ignore_patterns("__pycache__", "*.log"),
        )
    shutil.copyfile(root / "package.json", base / "package.json")
    key = base / "fixture.key"
    run(
        [cli, "signer", "generate", "--ci", "-w", key],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    env["TAURI_SIGNING_PRIVATE_KEY_PATH"] = str(key)
    env["TAURI_SIGNING_PRIVATE_KEY"] = key.read_text().strip()
    config = json.loads((root / "src-tauri/tauri.conf.json").read_text())
    config.update(identifier=identifier, productName=name, mainBinaryName=name)
    config["app"]["windows"][0]["visible"] = False
    config["bundle"]["publisher"] = name
    config["build"].pop("beforeBuildCommand")
    config["plugins"]["updater"]["pubkey"] = Path(str(key) + ".pub").read_text().strip()
    # Instrument only the disposable copy. Exercise the actual verification, lock,
    # checkpoint, plugin install, NSIS restart and startup reconciliation code.
    main = src / "src/main.rs"
    main.write_text(
        main.read_text(encoding="utf8").replace(
            "publisher::start(app.handle().clone());",
            "updates::lab(app.handle().clone());",
        ),
        encoding="utf8",
    )
    with (src / "src/updates.rs").open("a", encoding="utf8") as f:
        f.write(r"""
pub fn lab(app:AppHandle) {
    tauri::async_runtime::spawn(async move {
        let s=app.state::<Studio>();
        let result=async {
            if VERSION=="0.6.99" {
                db(&s)?.execute("INSERT INTO projects VALUES('qa','Upgrade fixture','{}',1)",[]).map_err(err)?;
                let raw=serde_json::from_slice(&fs::read(s.root.join("updates/manifest.json")).map_err(err)?).map_err(err)?;
                run(&s,&app,"install",&raw).await?;
            } else {
                fs::write(s.root.join("restarted"),VERSION).map_err(err)?;
            }
            Ok::<(),String>(())
        }.await;
        if let Err(e)=result{let _=fs::write(s.root.join("error"),e);}
        app.exit(0);
    });
}
""")
    cargo = (src / "Cargo.toml").read_text()
    artifacts = {}
    original_version = config["version"]
    for v in (before, after):
        config["version"] = v
        (src / "tauri.conf.json").write_text(json.dumps(config))
        (src / "Cargo.toml").write_text(
            cargo.replace('version="' + original_version + '"', f'version="{v}"', 1)
        )
        run([cli, "build", "--bundles", "nsis"], cwd=base, stdout=subprocess.DEVNULL)
        file = (
            Path(env["CARGO_TARGET_DIR"])
            / "release/bundle/nsis"
            / f"{name}_{v}_x64-setup.exe"
        )
        dest = base / file.name
        shutil.copyfile(file, dest)
        signature = Path(str(file) + ".sig").read_text().strip()
        assert signature
        artifacts[v] = (dest, signature)
        print("Tauri signed", file.name, flush=True)
    run([artifacts[before][0], "/S", "/NS"], timeout=120)
    first = install / f"{name}.exe"
    wait_for(first)
    cache = profile / "updates"
    cache.mkdir(parents=True)
    shutil.copyfile(artifacts[after][0], cache / "candidate.exe")
    manifest = {
        "version": after,
        "notes": "Local upgrade fixture",
        "platforms": {
            "windows-x86_64": {
                "signature": artifacts[after][1],
                "url": f"https://github.com/Tanvir-yzu/ai-karaoke-lyrics-studio/releases/download/v{after}/KaraFlow_{after}_x64-setup.exe",
            }
        },
    }
    (cache / "manifest.json").write_text(json.dumps(manifest))
    (profile / "preserve.txt").write_text("keep")
    run([first], timeout=120)
    if (profile / "error").exists():
        raise RuntimeError((profile / "error").read_text())
    wait_for(profile / "restarted")
    assert (profile / "restarted").read_text() == after
    assert (profile / "preserve.txt").read_text() == "keep"
    db = sqlite3.connect(profile / "studio.sqlite")
    assert db.execute("SELECT name FROM projects WHERE id='qa'").fetchone() == (
        "Upgrade fixture",
    )
    assert db.execute(
        "SELECT previous,installed,state FROM update_history"
    ).fetchone() == (before, after, "Updated")
    db.close()
    print(
        "PASS NSIS upgrade, restart, SQLite history and data preservation", flush=True
    )
    time.sleep(3)
    run([install / "uninstall.exe", "/S"], timeout=120)
    assert (
        profile.parent == Path(os.environ["LOCALAPPDATA"])
        and profile.name == identifier
    )
    if profile.exists():
        shutil.rmtree(profile)
