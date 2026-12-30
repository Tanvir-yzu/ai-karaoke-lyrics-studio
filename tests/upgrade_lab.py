"""Windows-only isolated NSIS upgrade. Run explicitly from the repository root.
Builds two versions from the same source with test-only identities and a local updater key.
No public release or production profile access. Requires built dist/ and npm ci.
"""

import http.server
import json
import os
import shutil
import sqlite3
import ssl
import subprocess
import tempfile
import threading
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
before, after = "0.8.6", "0.8.7"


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
    # Loopback-only HTTPS fixture with an ephemeral, process-local trust root.
    cert = src / "lab.crt"
    (base / "lab.cnf").write_text("[req]\ndistinguished_name=dn\n[dn]\n")
    run(
        [
            "openssl",
            "req",
            "-config",
            base / "lab.cnf",
            "-newkey",
            "rsa:2048",
            "-nodes",
            "-x509",
            "-days",
            "1",
            "-subj",
            "/CN=localhost",
            "-addext",
            "subjectAltName=DNS:localhost,IP:127.0.0.1",
            "-keyout",
            base / "lab.key",
            "-out",
            cert,
        ],
        stderr=subprocess.DEVNULL,
    )

    class Fixture(http.server.BaseHTTPRequestHandler):
        attempts = 0

        def do_GET(self):
            if self.path == "/latest.json":
                body = json.dumps(manifest).encode()
            elif (
                self.path
                == f"/releases/download/v{after}/KaraFlow_{after}_x64-setup.exe"
            ):
                Fixture.attempts += 1
                body = artifacts[after][0].read_bytes()
                if Fixture.attempts == 1:
                    body = body[:-1] + bytes([body[-1] ^ 1])
            else:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Fixture)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(cert, base / "lab.key")
    server.socket = ctx.wrap_socket(server.socket, server_side=True)
    origin = f"https://127.0.0.1:{server.server_port}"
    config["plugins"]["updater"]["endpoints"] = [origin + "/latest.json"]
    security = src / "src/security.rs"
    security.write_text(
        security.read_text(encoding="utf8").replace(
            "https://github.com/Tanvir-yzu/ai-karaoke-lyrics-studio", origin
        ),
        encoding="utf8",
    )
    updates = src / "src/updates.rs"
    updates.write_text(
        updates.read_text(encoding="utf8").replace(
            "c.https_only(true)",
            'c.https_only(true).no_proxy().tls_certs_merge([lab_http::Certificate::from_pem(include_bytes!("../lab.crt")).unwrap()])',
        ),
        encoding="utf8",
    )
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
            if VERSION=="0.8.6" {
                db(&s)?.execute("INSERT INTO projects VALUES('qa','Upgrade fixture','{}',1)",[]).map_err(err)?;
                db(&s)?.execute_batch("INSERT INTO revisions VALUES ('qa','{}');
                    INSERT INTO publish_accounts(id,platform,label,mode,browser)
                    VALUES('qa','YouTube','Fixture','Browser Automation','Brave');
                    INSERT INTO history(kind,detail) VALUES('export','{}');").map_err(err)?;
                let update=app.updater_builder().configure_client(|c|c.https_only(true).no_proxy().tls_certs_merge([lab_http::Certificate::from_pem(include_bytes!("../lab.crt")).unwrap()])).build().map_err(err)?.check().await.map_err(err)?.ok_or("Missing update")?;
                let raw=update.raw_json;
                if run(&s,&app,"download",&raw).await.is_ok() || s.root.join("updates/candidate.exe").exists() {
                    return Err("Modified download was accepted".into())
                }
                run(&s,&app,"download",&raw).await?;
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
    cargo = (
        (src / "Cargo.toml")
        .read_text()
        .replace(
            "[dependencies]",
            '[dependencies]\nlab_http={package="reqwest",version="=0.13.5",default-features=false,features=["native-tls"]}',
        )
    )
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
    manifest = {
        "version": after,
        "notes": "Local upgrade fixture",
        "platforms": {
            "windows-x86_64": {
                "signature": artifacts[after][1],
                "url": f"{origin}/releases/download/v{after}/KaraFlow_{after}_x64-setup.exe",
            }
        },
    }
    threading.Thread(target=server.serve_forever, daemon=True).start()
    profile.mkdir(parents=True, exist_ok=True)
    fixtures = [
        "media/qa.mp4",
        "models/qa/weights.bin",
        "publisher/profiles/Brave/qa/Default/Preferences",
        "EBWebView/Default/Local Storage/qa.txt",
    ]
    for relative in fixtures:
        path = profile / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(relative.encode())
    run([first], timeout=120)
    if (profile / "error").exists():
        raise RuntimeError((profile / "error").read_text())
    server.shutdown()
    server.server_close()
    assert Fixture.attempts == 2
    wait_for(profile / "restarted")
    assert (profile / "restarted").read_text() == after
    for relative in fixtures:
        assert (profile / relative).read_bytes() == relative.encode()
    db = sqlite3.connect(profile / "studio.sqlite")
    assert db.execute("PRAGMA quick_check").fetchone() == ("ok",)
    assert db.execute("SELECT data FROM revisions WHERE id='qa'").fetchone() == ("{}",)
    assert db.execute(
        "SELECT browser FROM publish_accounts WHERE id='qa'"
    ).fetchone() == ("Brave",)
    assert db.execute("SELECT detail FROM history WHERE kind='export'").fetchone() == (
        "{}",
    )
    assert db.execute("SELECT name FROM projects WHERE id='qa'").fetchone() == (
        "Upgrade fixture",
    )
    assert db.execute(
        "SELECT previous,installed,state FROM update_history WHERE state='Updated'"
    ).fetchone() == (before, after, "Updated")
    db.close()
    print(
        "PASS HTTPS discovery, tamper rejection, retry, NSIS upgrade, restart, SQLite history and data preservation",
        flush=True,
    )
    time.sleep(3)
    run([install / "uninstall.exe", "/S"], timeout=120)
    assert (
        profile.parent == Path(os.environ["LOCALAPPDATA"])
        and profile.name == identifier
    )
    if profile.exists():
        shutil.rmtree(profile)
