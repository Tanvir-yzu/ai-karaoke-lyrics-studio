import io
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path("ai-engine").resolve()))
import social


@pytest.mark.parametrize(
    ("host", "site"),
    [
        ("youtu.be/abc", "YouTube"),
        ("www.youtube.com/shorts/abc", "YouTube"),
        ("www.facebook.com/reel/12", "Facebook"),
        ("facebook.com/user/videos/123", "Facebook"),
        ("instagram.com/reel/abc", "Instagram"),
        ("www.instagram.com/p/abc", "Instagram"),
        ("example.org/天空.mp4?sig=abc", "Direct"),
    ],
)
def test_platform(host, site):
    assert social.platform("https://" + host) == site


@pytest.mark.parametrize(
    "url",
    [
        "file:///a.mp4",
        "https://u:p@example.org/video.mp4",
        "http://youtube.com/",
        "https://youtube.com.evil.org/",
        "https://host.org:5000/a.mp4",
        "https://example.org/a.mp4\n",
        "https://localhost/a.mp4",
    ],
)
def test_invalid(url):
    with pytest.raises(ValueError):
        social.platform(url)


@pytest.mark.parametrize(
    "ip",
    [
        "127.0.0.1",
        "10.0.0.1",
        "169.254.169.254",
        "::1",
        "fc00::1",
        "::ffff:127.0.0.1",
        "224.0.0.1",
    ],
)
def test_rebinding(ip):
    with pytest.raises(PermissionError):
        social.guard("socket.connect", (None, (ip, 443)))


def test_no_downgrade():
    with pytest.raises(ValueError):
        social.Redirect().redirect_request(
            None, None, 302, None, None, "http://example.org/a.mp4"
        )


def test_quality():
    v = {
        "url": "https://example.org/v",
        "height": 1080,
        "protocol": "https",
        "acodec": "none",
    }
    a = {"url": "https://example.org/a", "protocol": "https", "acodec": "aac"}
    formats = social.usable(
        {"formats": [v, a, dict(v, has_drm=True), dict(v, protocol="m3u8")]}
    )
    assert social.select(formats, "both", 1080) == [v, a]
    assert social.select(formats, "audio", 0) == [a]
    with pytest.raises(ValueError):
        social.select(formats, "video", 2160)


class Response(io.BytesIO):
    status = 200
    headers = {"Content-Length": "6", "ETag": "tag"}


def test_resume(monkeypatch, tmp_path, capsys):
    def request(url, headers):
        if not headers:
            return Response(b"abc")
        assert headers["Range"] == "bytes=3-"
        result = Response(b"def")
        result.status = 206
        result.headers = {"Content-Range": "bytes 3-5/6", "Content-Length": "3"}
        return result

    monkeypatch.setattr(social, "fetch", request)
    monkeypatch.setattr(social.time, "sleep", lambda _: None)
    file = tmp_path / "part"
    assert social.transfer("url", file, 12, 1, 1, {}) == 6
    assert file.read_bytes() == b"abcdef"
    assert (
        json.loads(capsys.readouterr().out.splitlines()[-1])["progress"]["bytes"] == 6
    )


def test_network_failure(monkeypatch, tmp_path):
    def offline(*args):
        raise OSError("offline")

    monkeypatch.setattr(social, "fetch", offline)
    monkeypatch.setattr(social.time, "sleep", lambda _: None)
    with pytest.raises(OSError):
        social.transfer("url", tmp_path / "part", 12, 1, 1, {})


def test_bad_package(tmp_path):
    (tmp_path / social.WHEEL).write_bytes(b"wrong")
    with pytest.raises(ValueError):
        social.downloader(tmp_path)
