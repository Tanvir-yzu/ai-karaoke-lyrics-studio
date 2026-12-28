"""Single-request isolated HTTPS importer. All media processing is owned by Rust."""

import base64
import hashlib
import ipaddress
import json
import os
import re
import shutil
import sys
import time
import urllib.request as http
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

LIMIT = 2 * 1024**3
PIN = "76b13e5485f34841bf10807be1103bb9d8e0551c0aef9aedbfd0e8eb69d9d974"
WHEEL = "yt_dlp-2026.12.12-py3-none-any.whl"
HOSTS = {
    "YouTube": ("youtube.com", "youtu.be"),
    "Facebook": ("facebook.com", "fb.watch"),
    "Instagram": ("instagram.com",),
}
SUFFIXES = (".mp4", ".mov", ".webm", ".mkv")


def emit(**fields):
    print(json.dumps(fields, allow_nan=False), flush=True)


def check_url(url):
    u = urlsplit(url)
    if (
        len(url) > 4096
        or re.search(r"[\s\\\x00-\x1f]", url)
        or u.scheme != "https"
        or u.port not in (None, 443)
        or u.username is not None
        or not u.hostname
        or "." not in u.hostname
        or u.hostname.endswith(".")
        or not re.fullmatch("[a-z0-9.-]+", u.hostname)
    ):
        raise ValueError("Use a public HTTPS URL without credentials on port 443.")
    if re.fullmatch(r"[0-9.]+", u.hostname) or u.hostname.endswith(
        (".local", ".internal", ".localhost")
    ):
        raise ValueError("Use a public domain name.")
    return u


def platform(url):
    u = check_url(url)
    for name, hosts in HOSTS.items():
        if any(u.hostname == h or u.hostname.endswith("." + h) for h in hosts):
            return name
    if u.path.lower().endswith(SUFFIXES):
        return "Direct"
    raise ValueError("Use a supported post or a direct MP4, WebM, MOV or MKV URL.")


def guard(event, args):
    if event == "socket.connect":
        addr = args[1]
        ip = ipaddress.ip_address(addr[0])
        if (
            addr[1] != 443
            or not ip.is_global
            or ip.is_multicast
            or (
                ip.version == 6
                and (
                    ip not in ipaddress.ip_network("2000::/3")
                    or ip.sixtofour
                    or ip.teredo
                )
            )
        ):
            raise PermissionError("Non-public destination blocked")
    elif event == "urllib.Request":
        check_url(args[0])
    elif event in ("subprocess.Popen", "os.system", "os.startfile"):
        raise PermissionError("External execution blocked")


class Redirect(http.HTTPRedirectHandler):
    max_redirections = 4

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url, headers=None):
    check_url(url)
    opener = http.build_opener(http.ProxyHandler({}), Redirect())
    return opener.open(http.Request(url, headers=headers or {}), timeout=18)


class FacebookRedirect(Redirect):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if platform(newurl) != "Facebook":
            raise ValueError("Facebook redirected outside the platform.")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def facebook_url(url):
    source = check_url(url)
    if source.hostname not in ("fb.watch", "www.fb.watch") and not re.fullmatch(
        r"/share/[vr]/[A-Za-z0-9_-]+/?", source.path
    ):
        return url
    if platform(url) != "Facebook":
        raise ValueError("Use a Facebook share link.")
    emit(stage="Resolving Facebook share link")
    opener = http.build_opener(http.ProxyHandler({}), FacebookRedirect())
    try:
        with opener.open(http.Request(url), timeout=15) as response:
            dest = check_url(response.geturl())
    except OSError:
        raise ValueError(
            "Cannot open this share link. Paste the original public Reel or video URL."
        ) from None
    if platform(dest.geturl()) != "Facebook":
        raise ValueError("Invalid Facebook destination.")
    reel = re.fullmatch(r"/reels?/([0-9]+)/?", dest.path)
    if reel:
        return "https://www.facebook.com/reel/" + reel[1]
    video = re.fullmatch(r"/[^/]+/videos/(?:[^/]+/)?([0-9]+)/?", dest.path)
    if video:
        return "https://www.facebook.com/watch/?v=" + video[1]
    if dest.path.rstrip("/") in ("/watch", "/video.php"):
        video_id = parse_qs(dest.query).get("v", [""])[0]
        if re.fullmatch("[0-9]+", video_id):
            return "https://www.facebook.com/watch/?v=" + video_id
    raise ValueError(
        "Facebook did not return a public video. Paste its original Reel URL or import a local file."
    )


def downloader(folder):
    wheel = folder / WHEEL
    if not wheel.exists():
        wheel = Path(__file__).with_name(WHEEL)
    if wheel.exists():
        if hashlib.sha256(wheel.read_bytes()).hexdigest() != PIN:
            raise ValueError("Downloader integrity check failed.")
        sys.path.insert(0, str(wheel))
    elif Path(__file__).parent.name == "engine":
        raise ValueError("Verified downloader is missing.")
    import yt_dlp
    from yt_dlp.globals import plugin_dirs

    plugin_dirs.value = []
    return yt_dlp


def extract(url, site, folder):
    y = downloader(folder)
    from yt_dlp.extractor.facebook import FacebookIE, FacebookReelIE
    from yt_dlp.extractor.instagram import InstagramIE
    from yt_dlp.extractor.youtube import YoutubeIE

    classes = {
        "Facebook": (FacebookReelIE, FacebookIE),
        "Instagram": (InstagramIE,),
        "YouTube": (YoutubeIE,),
    }
    with y.YoutubeDL(
        {
            "quiet": True,
            "no_warnings": True,
            "proxy": "",
            "cachedir": False,
            "js_runtimes": {},
            "remote_components": set(),
            "noplaylist": True,
            "socket_timeout": 15,
            "geo_bypass": False,
            "extractor_retries": 1,
            "skip_download": True,
            "allow_unplayable_formats": False,
            "extractor_args": {"youtube": {"player_skip": ["js"]}},
        },
        auto_init=False,
    ) as dl:
        for ie in classes[site]:
            dl.add_info_extractor(ie())
        info = dl.extract_info(url, download=False)
    if (
        not info
        or info.get("_type", "video") != "video"
        or info.get("is_live")
        or info.get("availability") not in (None, "public", "unlisted")
    ):
        raise ValueError("Only accessible single videos are supported.")
    return info


def usable(info):
    return [
        f
        for f in info.get("formats", [])
        if f.get("protocol") == "https"
        and not f.get("has_drm")
        and not f.get("fragments")
        and f.get("url", "").startswith("https://")
        and (f.get("height") or f.get("acodec") not in (None, "none"))
    ]


def select(formats, mode, quality):
    video = [
        f
        for f in formats
        if f.get("height") and (not quality or f["height"] == quality)
    ]
    audio = [f for f in formats if f.get("acodec") not in (None, "none")]
    if (mode != "audio" and not video) or (mode != "video" and not audio):
        raise ValueError("Unavailable streams. Analyze again or select another output.")
    if mode == "audio":
        return [max(audio, key=lambda x: (not x.get("height"), x.get("abr") or 0))]
    v = max(video, key=lambda x: (x["height"], x.get("tbr") or 0))
    return [v] if mode == "video" or v in audio else [v, audio[-1]]


def metadata(info, formats):
    result = {
        "title": str(info.get("title") or "")[:240],
        "creator": info.get("uploader") or info.get("channel"),
        "duration": info.get("duration"),
        "formats": [
            {
                k: f.get(k)
                for k in (
                    "height",
                    "ext",
                    "vcodec",
                    "acodec",
                    "filesize",
                    "filesize_approx",
                )
            }
            for f in formats[:200]
        ],
    }
    if info.get("thumbnail"):
        try:
            with fetch(info["thumbnail"]) as r:
                mime = r.headers.get_content_type()
                data = r.read(400001)
                if (
                    mime in ("image/jpeg", "image/png", "image/webp")
                    and len(data) <= 400000
                ):
                    result["thumbnail"] = (
                        "data:" + mime + ";base64," + base64.b64encode(data).decode()
                    )
        except (OSError, ValueError, http.http.client.HTTPException):
            return result
    return result


def transfer(url, dest, remaining, index, count, headers):
    tag = None
    for attempt in range(3):
        start = dest.stat().st_size if tag and dest.exists() else 0
        request = dict(headers)
        if start:
            request.update({"Range": f"bytes={start}-", "If-Range": tag})
        try:
            with fetch(url, request) as r:
                if r.status == 206:
                    if not r.headers.get("Content-Range", "").startswith(
                        f"bytes {start}-"
                    ):
                        raise ValueError("Invalid server range")
                elif r.status == 200:
                    start = 0
                else:
                    raise ValueError("Unexpected response")
                tag = r.headers.get("ETag") or r.headers.get("Last-Modified")
                total = (
                    int(r.headers.get("Content-Length", 0)) + start
                    if r.headers.get("Content-Length")
                    else None
                )
                if total and total > remaining:
                    raise ValueError("Download exceeds 2 GiB limit")
                n, begin, last = start, time.monotonic(), 0
                with dest.open("ab" if start else "wb") as out:
                    while block := r.read(131072):
                        n += len(block)
                        if n > remaining:
                            raise ValueError("Download exceeds 2 GiB limit")
                        out.write(block)
                        now = time.monotonic()
                        if now - last > 0.35 or n == total:
                            speed = int((n - start) / max(0.001, now - begin))
                            emit(
                                progress={
                                    "stream": index,
                                    "count": count,
                                    "bytes": n,
                                    "total": total,
                                    "speed": speed,
                                    "eta": round((total - n) / speed)
                                    if total and speed
                                    else None,
                                }
                            )
                            last = now
                if not n or (total and n != total):
                    raise OSError("Incomplete")
                return n
        except (OSError, http.http.client.HTTPException):
            if attempt == 2:
                raise
            emit(stage="Network retry " + str(attempt + 1))
            time.sleep(1 << attempt)


def run(data, folder):
    op = data["action"]
    work = Path(sys.argv[2]) if len(sys.argv) > 2 else Path.cwd()
    if op == "status":
        return {"version": downloader(folder).version.__version__}
    if op in ("check", "update"):
        with fetch("https://pypi.org/pypi/yt-dlp/json") as r:
            doc = json.loads(r.read(6000000))
        if op == "check":
            return {"latest": doc["info"]["version"]}
        package = next(
            i for i in doc["releases"]["2026.12.12"] if i["filename"] == WHEEL
        )
        if check_url(package["url"]).hostname != "files.pythonhosted.org":
            raise ValueError("Unexpected package source")
        with fetch(package["url"]) as r:
            raw = r.read(5000000)
        if hashlib.sha256(raw).hexdigest() != PIN:
            raise ValueError("Invalid package")
        (work / "verified.whl").write_bytes(raw)
        os.replace(work / "verified.whl", folder / WHEEL)
        return {"version": downloader(folder).version.__version__}
    url = data["url"]
    site = platform(url)
    if site != data["platform"] or data.get("permission") is not True:
        raise ValueError("Confirm platform and permission first.")
    emit(stage="Reading source metadata")
    if site == "Direct":
        if op == "analyze":
            with fetch(url, {"Range": "bytes=0-4194303"}) as r:
                size = r.headers.get("Content-Range", "").split("/")[
                    -1
                ] or r.headers.get("Content-Length")
                if r.headers.get_content_type() in ("text/html", "application/json"):
                    raise ValueError("Expected a media file")
                (work / "sample").write_bytes(r.read(4194304))
                return {
                    "title": unquote(urlsplit(url).path.split("/")[-1])[:240],
                    "size": int(size) if size and size.isdigit() else None,
                    "formats": [],
                }
        streams = [{"url": url}]
    else:
        if site == "Facebook":
            url = facebook_url(url)
        info = extract(url, site, folder)
        formats = usable(info)
        if not formats:
            raise ValueError("No unrestricted HTTPS streams. Use local import.")
        if op == "analyze":
            return metadata(info, formats)
        streams = select(formats, data["mode"], data["quality"])
    if (
        shutil.disk_usage(folder).free < LIMIT * 2
        or shutil.disk_usage(work).free < LIMIT * 2
    ):
        raise ValueError("Free at least 4 GiB on the download drive.")
    remaining = LIMIT
    for i, f in enumerate(streams):
        headers = {
            k: v
            for k, v in f.get("http_headers", {}).items()
            if k.lower() in ("user-agent", "referer", "origin")
        }
        remaining -= transfer(
            f["url"], work / str(i), remaining, i + 1, len(streams), headers
        )
    return {"streams": len(streams)}


if __name__ == "__main__":
    sys.addaudithook(guard)
    try:
        emit(result=run(json.load(sys.stdin), Path(sys.argv[1])))
    except ValueError as e:
        emit(
            error=str(e)[:180]
            if type(e) is ValueError and "http" not in str(e)
            else "Unsupported response"
        )
    except Exception:  # noqa: BLE001 - never return sensitive network exception details
        emit(
            error="Source unavailable or restricted. Check network and platform support, retry or import a local file."
        )
