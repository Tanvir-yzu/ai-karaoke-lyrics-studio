"""Isolated OAuth, HTTPS and Windows current-user secret storage."""

import base64
import ctypes
import hashlib
import http.client
import json
import re
import secrets
import ssl
import time
import uuid
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit

from publish_browser import ROOT, Issue, default_browser, event, require

GRAPH = "https://graph.facebook.com/v27.0"
YT = "https://www.googleapis.com/youtube/v3"
AUTH = "https://oauth2.googleapis.com/token"
API_HOSTS = {
    "graph.facebook.com",
    "rupload.facebook.com",
    "www.googleapis.com",
    "youtube.googleapis.com",
    "oauth2.googleapis.com",
}


class Blob(ctypes.Structure):
    _fields_ = [("size", ctypes.c_uint32), ("data", ctypes.c_void_p)]


def protect(raw, decrypt=False):
    buf = ctypes.create_string_buffer(raw)
    src = Blob(len(raw), ctypes.cast(buf, ctypes.c_void_p))
    dest = Blob()
    lib = ctypes.windll.crypt32
    fn = lib.CryptUnprotectData if decrypt else lib.CryptProtectData
    require(
        fn(ctypes.byref(src), None, None, None, None, 1, ctypes.byref(dest)),
        "Windows secure storage unavailable",
    )
    try:
        return ctypes.string_at(dest.data, dest.size)
    finally:
        ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(dest.data))


def vault(key, value=None, remove=False):
    path = ROOT / (str(uuid.UUID(key)) + ".dpapi")
    if remove:
        path.unlink(missing_ok=True)
        return None
    if value is None:
        require(path.is_file(), "Login Required")
        return json.loads(protect(path.read_bytes(), True))
    temp = path.with_suffix(".pending")
    temp.write_bytes(protect(json.dumps(value).encode()))
    temp.replace(path)
    return None


def monitor(sent, total, begin, confirmed=False):
    elapsed = max(0.01, time.monotonic() - begin)
    rate = int(sent / elapsed)
    event(
        "Uploading",
        sent=sent,
        total=total,
        speed=rate,
        elapsed=int(elapsed),
        eta=round((total - sent) / rate) if rate else None,
        confirmed=confirmed,
    )


class Transient(OSError):
    def __init__(self, delay):
        self.wait = int(delay) if delay and delay.isdigit() else 0
        super().__init__("Temporary provider error")


def checked_url(url):
    u = urlsplit(url)
    require(
        u.scheme == "https" and u.netloc in API_HOSTS and not u.fragment,
        "Unexpected API destination",
    )
    return u


def request(method, url, token="", data=None, headers=None, source=None, timeout=900):
    u = checked_url(url)
    conn = http.client.HTTPSConnection(
        u.hostname, timeout=timeout, context=ssl.create_default_context()
    )
    h = dict(headers or {})
    if token:
        h["Authorization"] = "Bearer " + token
    if isinstance(data, dict):
        data = json.dumps(data, ensure_ascii=False).encode()
        h["Content-Type"] = "application/json"
    try:
        target = u.path + ("?" + u.query if u.query else "")
        if source:
            total = source.stat().st_size
            conn.putrequest(method, target)
            for k, v in h.items():
                conn.putheader(k, v)
            conn.putheader("Content-Length", str(total))
            conn.endheaders()
            start = last = time.monotonic()
            sent = 0
            with source.open("rb") as f:
                while block := f.read(262144):
                    conn.send(block)
                    sent += len(block)
                    if time.monotonic() - last > 0.5 or sent == total:
                        monitor(sent, total, start)
                        last = time.monotonic()
        else:
            conn.request(method, target, data, h)
        r = conn.getresponse()
        body = r.read(2_000_001)
        require(len(body) <= 2_000_000, "Oversized API response")
        if r.status in (401, 403):
            raise Issue("Login Required. Check account permissions and quota.")
        if r.status in (429, 500, 502, 503, 504):
            raise Transient(r.getheader("Retry-After"))
        require(
            200 <= r.status < 300 or r.status == 308,
            f"Provider HTTP {r.status}. Verify account and media.",
        )
        return (
            r.status,
            {k.lower(): v for k, v in r.getheaders()},
            json.loads(body) if body else {},
        )
    finally:
        conn.close()


def get(url, token):
    for attempt in range(4):
        try:
            return request("GET", url, token, timeout=45)[2]
        except (OSError, http.client.HTTPException) as problem:
            if attempt == 3:
                raise
            time.sleep(max(2**attempt, getattr(problem, "wait", 0)))
    raise Issue("Connection failed")


def google_token(params):
    return request(
        "POST",
        AUTH,
        data=urlencode(params).encode(),
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        timeout=45,
    )[2]


def oauth(client):
    from http.server import BaseHTTPRequestHandler, HTTPServer

    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(64)
    challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest())
        .decode()
        .rstrip("=")
    )
    codes = []

    class Callback(BaseHTTPRequestHandler):
        timeout = 5

        def log_message(self, *_args):
            return

        def do_GET(self):
            x = urlsplit(self.path)
            data = parse_qs(x.query)
            if x.path != "/callback" or not secrets.compare_digest(
                data.get("state", [""])[0], state
            ):
                self.send_error(403)
                return
            codes.append(data.get("code", [""])[0])
            self.send_response(200)
            self.send_header("Content-Type", "text/plain")
            self.end_headers()
            self.wfile.write(b"Return to KaraFlow. You can close this window.")

    with HTTPServer(("127.0.0.1", 0), Callback) as server:
        server.timeout = 1
        redirect = f"http://127.0.0.1:{server.server_port}/callback"
        args = {
            "client_id": client["client_id"],
            "redirect_uri": redirect,
            "scope": "https://www.googleapis.com/auth/youtube.force-ssl",
            "response_type": "code",
            "access_type": "offline",
            "prompt": "consent select_account",
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
        }
        default_browser(
            "https://accounts.google.com/o/oauth2/v2/auth?" + urlencode(args)
        )
        end = time.monotonic() + 240
        while not codes and time.monotonic() < end:
            server.handle_request()
    require(codes and codes[0], "Sign-in expired or cancelled")
    return google_token(
        {
            **client,
            "code": codes[0],
            "grant_type": "authorization_code",
            "redirect_uri": redirect,
            "code_verifier": verifier,
        }
    )


def identity(site, token, remote):
    if site == "YouTube":
        items = get(YT + "/channels?part=snippet&mine=true", token)["items"]
        require(len(items) == 1, "Select exactly one YouTube channel")
        return items[0]["id"], items[0]["snippet"]["title"]
    require(re.fullmatch("[0-9]+", remote), "Use a numeric account ID")
    if site == "Facebook":
        obj = get(GRAPH + "/me?fields=id,name,category", token)
        require(
            obj["id"] == remote and obj.get("category"),
            "The Page token must match this Page",
        )
        return obj["id"], obj["name"]
    obj = get(GRAPH + "/" + remote + "?fields=id,username", token)
    return obj["id"], obj["username"]


def connect(site, key, filename, expected=None):
    path = Path(filename)
    require(path.stat().st_size < 64000, "Invalid credential file")
    config = json.loads(path.read_text(encoding="utf-8-sig"))
    if site == "YouTube":
        client = {k: config["installed"][k] for k in ("client_id", "client_secret")}
        response = oauth(client)
        token = response["access_token"]
        credentials = {"client": client, "refresh": response["refresh_token"]}
        remote = ""
    else:
        remote = str(config["account_id"])
        token = config["access_token"]
        credentials = {"token": token}
    acct, label = identity(site, token, remote)
    require(
        (not remote or acct == remote) and (not expected or acct == expected),
        "Account mismatch",
    )
    vault(key, {**credentials, "remote": acct, "platform": site})
    return {"remote": acct, "label": label}


def authenticate(account):
    credentials = vault(account["id"])
    site = account["platform"]
    require(
        credentials["platform"] == site and credentials["remote"] == account["remote"],
        "Account mismatch",
    )
    if site == "YouTube":
        token = google_token(
            {
                **credentials["client"],
                "refresh_token": credentials["refresh"],
                "grant_type": "refresh_token",
            }
        )["access_token"]
    else:
        token = credentials["token"]
    remote, label = identity(site, token, account["remote"])
    require(remote == account["remote"], "Account mismatch")
    return token, label
