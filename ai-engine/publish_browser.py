"""Official site navigation, dedicated browser profiles and local diagnostics."""

import ctypes
import json
import os
import shutil
import subprocess
import sys
import time
import uuid
from pathlib import Path

ROOT = Path(os.environ.get("KARAFLOW_PUBLISH", ".")).resolve()
SITES = {
    "YouTube": "https://studio.youtube.com/",
    "Facebook": "https://www.facebook.com/reels/create/",
    "Instagram": "https://www.instagram.com/",
}
REQUEST = ""


class Issue(Exception):
    pass


def require(ok, message):
    if not ok:
        raise Issue(message)


def emit(**fields):
    print(
        json.dumps({"jsonrpc": "2.0", "id": REQUEST, **fields}, allow_nan=False),
        flush=True,
    )


def event(stage, **data):
    emit(method="progress", params={"stage": stage, **data})


def version(path):
    lib = ctypes.windll.version
    size = lib.GetFileVersionInfoSizeW(str(path), None)
    if not size:
        return "unknown"
    buf = ctypes.create_string_buffer(size)
    ptr = ctypes.c_void_p()
    length = ctypes.c_uint()
    if not lib.GetFileVersionInfoW(str(path), 0, size, buf) or not lib.VerQueryValueW(
        buf, "\\", ctypes.byref(ptr), ctypes.byref(length)
    ):
        return "unknown"
    v = ctypes.cast(ptr, ctypes.POINTER(ctypes.c_uint32))
    return ".".join(
        str(x) for x in [v[2] >> 16, v[2] & 65535, v[3] >> 16, v[3] & 65535]
    )


INSTALLED_BROWSERS = {
    "Chrome": "Google/Chrome/Application/chrome.exe",
    "Brave": "BraveSoftware/Brave-Browser/Application/brave.exe",
    "Edge": "Microsoft/Edge/Application/msedge.exe",
}


def browsers():
    out = {}
    for name, rel in INSTALLED_BROWSERS.items():
        for key in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
            if os.environ.get(key):
                p = Path(os.environ[key]) / rel
                if p.is_file():
                    out[name] = p
                    break
    managed = ROOT / "chromium/chromium-1260/chrome-win64/chrome.exe"
    if managed.is_file():
        out["Chromium"] = managed
    return out


def default_browser(url):
    shell = ctypes.windll.shell32.ShellExecuteW
    shell.restype = ctypes.c_void_p
    require(
        (shell(None, "open", url, None, None, 1) or 0) > 32, "Browser launch failed"
    )


def profile(account):
    name = account["browser"]
    require(
        name in INSTALLED_BROWSERS or name == "Chromium", "Choose a dedicated browser"
    )
    key = str(uuid.UUID(account["id"]))
    # Existing accounts have an immutable browser and retain their original directory.
    base = ROOT / "profiles"
    legacy = base / key
    folder = legacy if legacy.exists() else base / name / key
    for part in (base, folder.parent, folder):
        require(
            not part.is_symlink() and not part.is_junction(), "Unsafe browser profile"
        )
        part.mkdir(exist_ok=True)
    require(folder.resolve() == folder, "Unsafe browser profile")
    return folder


def launch(account):
    site = account["platform"]
    url = SITES[site]
    browser = account["browser"]
    if browser == "Default":
        default_browser(url)
        return {}
    exe = browsers().get(browser)
    require(exe, "Browser unavailable. Choose an installed browser.")
    folder = profile(account)
    child = subprocess.Popen(
        [
            str(exe),
            "--user-data-dir=" + str(folder),
            "--no-first-run",
            "--no-default-browser-check",
            "--new-window",
            url,
        ],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return {"pid": child.pid}


def health(pid):
    kernel = ctypes.windll.kernel32
    kernel.OpenProcess.restype = ctypes.c_void_p
    handle = kernel.OpenProcess(0x1000, False, int(pid))
    if not handle:
        return False
    try:
        name = ctypes.create_unicode_buffer(32768)
        n = ctypes.c_uint(len(name))
        return (
            bool(
                kernel.QueryFullProcessImageNameW(
                    ctypes.c_void_p(handle), 0, name, ctypes.byref(n)
                )
            )
            and Path(name.value) in browsers().values()
        )
    finally:
        kernel.CloseHandle(ctypes.c_void_p(handle))


def diagnostics(probe=False):
    installed = browsers()
    result = {
        "python": sys.version.split()[0],
        "browsers": {k: version(p) for k, p in installed.items()},
        "profiles": str(ROOT / "profiles"),
        "playwright": None,
    }
    try:
        from playwright._repo_version import version as playwright_version
        from playwright.sync_api import sync_playwright
    except ImportError:
        return result
    result["playwright"] = playwright_version
    if probe:
        result["compatibility"] = {}
        with sync_playwright() as engine:
            for name, path in installed.items():
                try:
                    browser = engine.chromium.launch(
                        executable_path=str(path), headless=True
                    )
                    page = browser.new_page()
                    page.set_content('<input type="file"><textarea></textarea>')
                    caption = "KaraFlow · 你好 · গান #🎤"
                    page.locator("textarea").fill(caption)
                    page.locator("input").set_input_files(
                        {
                            "name": "probe.mp4",
                            "mimeType": "video/mp4",
                            "buffer": b"local",
                        }
                    )
                    result["compatibility"][name] = (
                        page.locator("textarea").input_value() == caption
                        and page.locator("input").evaluate("el => el.files[0].size")
                        == 5
                    )
                    browser.close()
                except Exception:  # noqa: BLE001
                    result["compatibility"][name] = False
    return result


def install():
    require(shutil.disk_usage(ROOT).free > 2 * 1024**3, "Free at least 2 GiB")
    import tempfile
    import urllib.request
    import zipfile

    url = "https://storage.googleapis.com/chrome-for-testing-public/161.0.8219.4/win64/chrome-win64.zip"
    with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
        path = Path(tmp) / "browser.zip"
        with urllib.request.urlopen(url, timeout=60) as r, path.open("xb") as f:
            size = int(r.headers["Content-Length"])
            require(r.url == url and size == 332079351, "Unexpected browser package")
            last = 0
            while block := r.read(524288):
                require(
                    (ROOT / "stop-install").read_bytes() != b"stop",
                    "Download cancelled",
                )
                f.write(block)
                require(f.tell() <= size, "Invalid package size")
                if time.monotonic() - last > 0.5 or f.tell() == size:
                    event("Downloading Chromium", sent=f.tell(), total=size)
                    last = time.monotonic()
            require(f.tell() == size, "Incomplete download")
        stage = Path(tmp) / "build"
        with zipfile.ZipFile(path) as z:
            require(
                sum(f.file_size for f in z.infolist()) < size * 5
                and all(
                    (stage / x).resolve().is_relative_to(stage) for x in z.namelist()
                ),
                "Invalid archive",
            )
            z.extractall(stage)
        exe = stage / "chrome-win64/chrome.exe"
        require(version(exe) == "161.0.8219.4", "Unexpected version")
        verify_signature(exe)
        dest = ROOT / "chromium/chromium-1260"
        dest.parent.mkdir(exist_ok=True)
        previous = Path(tmp) / "previous"
        if dest.exists():
            dest.rename(previous)
        try:
            stage.rename(dest)
        except OSError:
            if previous.exists():
                previous.rename(dest)
            raise
    return diagnostics()


def verify_signature(exe):
    # Windows Authenticode verification, WINTRUST_ACTION_GENERIC_VERIFY_V2.
    class Info(ctypes.Structure):
        _fields_ = [
            ("size", ctypes.c_uint32),
            ("path", ctypes.c_wchar_p),
            ("file", ctypes.c_void_p),
            ("subject", ctypes.c_void_p),
        ]

    class Trust(ctypes.Structure):
        _fields_ = [
            ("size", ctypes.c_uint32),
            ("callback", ctypes.c_void_p),
            ("client", ctypes.c_void_p),
            ("ui", ctypes.c_uint32),
            ("revocation", ctypes.c_uint32),
            ("choice", ctypes.c_uint32),
            ("info", ctypes.POINTER(Info)),
            ("action", ctypes.c_uint32),
            ("handle", ctypes.c_void_p),
            ("url", ctypes.c_void_p),
            ("flags", ctypes.c_uint32),
            ("context", ctypes.c_uint32),
            ("settings", ctypes.c_void_p),
        ]

    guid = ctypes.create_string_buffer(
        uuid.UUID("00aac56b-cd44-11d0-8cc2-00c04fc295ee").bytes_le
    )
    info = Info(ctypes.sizeof(Info), str(exe))
    trust = Trust(ctypes.sizeof(Trust), None, None, 2, 0, 1, ctypes.pointer(info))
    require(
        ctypes.windll.wintrust.WinVerifyTrust(None, guid, ctypes.byref(trust)) == 0,
        "Browser signature verification failed",
    )
