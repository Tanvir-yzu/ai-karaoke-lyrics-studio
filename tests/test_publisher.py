"""Local publisher tests. No external account, OAuth flow, or network."""

import sys
import uuid
from pathlib import Path

import pytest

sys.path.insert(0, str(Path("ai-engine").resolve()))
import publish_auth as auth
import publish_browser as browser
import publisher as pub


def test_api_destinations():
    for url in [
        "http://www.googleapis.com/",
        "https://www.googleapis.com.evil.com/",
        "https://localhost/",
        "https://example.com@graph.facebook.com/",
    ]:
        with pytest.raises(browser.Issue):
            auth.checked_url(url)
        with pytest.raises(browser.Issue):
            pub.run("openPost", {"url": url})
    with pytest.raises(browser.Issue):
        pub.video_id("abc?query")
    with pytest.raises(browser.Issue):
        pub.range_end({"range": "bytes=0-12"}, 12)


@pytest.mark.skipif(sys.platform != "win32", reason="Windows DPAPI")
def test_vault(monkeypatch, tmp_path):
    monkeypatch.setattr(auth, "ROOT", tmp_path)
    key = str(uuid.uuid4())
    auth.vault(key, {"example": "sample-fixture"})
    assert b"sample-fixture" not in next(tmp_path.iterdir()).read_bytes()
    assert auth.vault(key) == {"example": "sample-fixture"}
    auth.vault(key, remove=True)
    with pytest.raises(browser.Issue):
        auth.vault(key)


def test_resume(tmp_path, monkeypatch):
    clip = tmp_path / "fixture"
    clip.write_bytes(b"abcdefgh")
    calls = []
    cache = {}

    def vault(key, value=None, remove=False):
        if remove:
            return cache.pop(key)
        if value:
            cache[key] = value
        return cache[key]

    def request(method, url, token, data, headers, **kwargs):
        if method == "POST":
            assert data["status"]["privacyStatus"] == "private"
            return (
                200,
                {"location": "https://www.googleapis.com/upload/youtube/v3/videos?x=1"},
                {},
            )
        calls.append((headers["Content-Range"], data))
        if len(calls) == 1:
            raise TimeoutError()
        if len(calls) == 2:
            return 308, {"range": "bytes=0-2"}, {}
        return 201, {}, {"id": "clip"}

    monkeypatch.setattr(pub, "vault", vault)
    monkeypatch.setattr(pub, "request", request)
    monkeypatch.setattr(pub.time, "sleep", lambda _: None)
    p = {"job": {"id": "test", "digest": "fixture"}, "timeout": 60, "retry": 2}
    body = {
        "title": "Demo",
        "caption": "Demo",
        "tags": "",
        "hashtags": "",
        "description": "",
        "audience": "Not for kids",
    }
    assert pub.google_upload(p, "", clip, body) == "clip"
    assert calls == [
        ("bytes 0-7/8", b"abcdefgh"),
        ("bytes */8", b""),
        ("bytes 3-7/8", b"defgh"),
    ]
    assert not cache


def test_platform_guard_and_identity(monkeypatch):
    meta = {
        "width": 1080,
        "height": 1920,
        "video": "h264",
        "audio": "aac",
        "seconds": 10,
        "bytes": 10000,
        "fps": "30/1",
    }
    b = {"privacy": "public", "format": "Reel", "caption": "", "hashtags": ""}
    for site in ["Facebook", "Instagram"]:
        pub.validate_media(site, meta, b)
        with pytest.raises(browser.Issue):
            pub.validate_media(site, meta, {**b, "privacy": "private"})
    monkeypatch.setattr(
        pub, "get", lambda *_: {"items": [{"snippet": {"channelId": "other"}}]}
    )
    with pytest.raises(browser.Issue):
        pub.status("YouTube", "clip", "", "channel")


def test_reel_upload_does_not_publish(tmp_path, monkeypatch):
    path = tmp_path / "fixture"
    path.write_bytes(b"example")
    calls = []

    def request(method, url, *args, **kwargs):
        calls.append(url)
        if len(calls) == 1:
            return 200, {}, {"id": "111"}
        assert kwargs["source"] == path
        return 200, {}, {"success": True}

    monkeypatch.setattr(pub, "request", request)
    p = {"account": {"platform": "Instagram", "remote": "22"}, "timeout": 600}
    assert (
        pub.meta_upload(
            p, "", path, {"privacy": "public", "caption": "练习", "hashtags": ""}
        )
        == "111"
    )
    assert calls == [
        auth.GRAPH + "/22/media",
        "https://rupload.facebook.com/ig-api-upload/111",
    ]


def test_expired_session_blocks_transfer(monkeypatch):
    def expired(account):
        raise browser.Issue("Login Required")

    monkeypatch.setattr(pub, "authenticate", expired)
    monkeypatch.setattr(pub, "request", lambda *_: pytest.fail("unexpected transfer"))
    with pytest.raises(browser.Issue, match="Login Required"):
        pub.run("publish", {"account": {"platform": "Facebook"}})


def test_schedule_acknowledgement(monkeypatch):
    monkeypatch.setattr(pub.time, "time", lambda: 1900000000)
    p = {
        "account": {"platform": "YouTube", "remote": "channel"},
        "job": {"due": 1900003600},
    }

    def receive(method, url, token, data):
        assert method == "PUT"
        assert data["status"]["privacyStatus"] == "private"
        assert data["status"]["publishAt"].endswith("+00:00")
        return 200, {}, data

    monkeypatch.setattr(pub, "status", lambda *_: "Ready to Publish")
    monkeypatch.setattr(pub, "request", receive)
    assert pub.publish(
        p, "", "id", {"privacy": "public", "audience": "Not for kids"}
    ) == {"stage": "Scheduled", "remote": "id"}


def test_browser_failure_and_manual_fallback(monkeypatch):
    monkeypatch.setattr(browser, "browsers", dict)
    with pytest.raises(browser.Issue, match="unavailable"):
        browser.launch({"browser": "Chrome", "platform": "YouTube"})
    opened = []
    monkeypatch.setattr(browser, "default_browser", opened.append)
    result = pub.run(
        "launch",
        {"account": {"platform": "YouTube", "browser": "Default", "mode": "Smart"}},
    )
    assert opened == ["https://studio.youtube.com/"] and not result


def test_processing_timeout_is_not_success(monkeypatch):
    checks = []
    monkeypatch.setattr(pub, "authenticate", lambda _: ("", ""))
    monkeypatch.setattr(pub, "status", lambda *_: "Processing Video")
    monkeypatch.setattr(pub.time, "sleep", checks.append)
    response = pub.run(
        "status",
        {
            "account": {"platform": "Instagram", "remote": "123"},
            "job": {"remote": "456", "body": {}},
        },
    )
    assert response == {"stage": "Processing Video", "remote": "456"}
    assert checks == [60] * 4


@pytest.mark.parametrize("site", ["YouTube", "Instagram", "Facebook"])
def test_publication_rechecks_readiness(monkeypatch, site):
    monkeypatch.setattr(pub, "status", lambda *_: "Processing Video")
    monkeypatch.setattr(pub, "request", lambda *_: pytest.fail("premature publication"))
    with pytest.raises(browser.Issue, match="processing"):
        pub.publish(
            {"account": {"platform": site, "remote": "a"}, "job": {}},
            "",
            "id",
            {"privacy": "public"},
        )


def test_slow_transfer_and_unicode(monkeypatch, tmp_path):
    path = tmp_path / "fixture"
    path.write_bytes(b"x" * (8 * 1024 * 1024 + 1))
    ticks = [0]
    reports = []
    monkeypatch.setattr(pub.time, "monotonic", lambda: ticks[0])
    monkeypatch.setattr(auth, "event", lambda stage, **fields: reports.append(fields))
    monkeypatch.setattr(pub, "vault", lambda *a, **k: None)

    def request(method, url, token, data, headers, **kwargs):
        if method == "POST":
            assert data["snippet"]["description"] == "শুভ সকাল 🎵\n\n練習\n\n#गीत"
            return (
                200,
                {
                    "location": "https://www.googleapis.com/upload/youtube/v3/videos?test=1"
                },
                {},
            )
        ticks[0] += 10800
        if ticks[0] == 10800:
            return 308, {"range": "bytes=0-8388607"}, {}
        return 201, {}, {"id": "video"}

    monkeypatch.setattr(pub, "request", request)
    body = {
        "title": "曲",
        "caption": "শুভ সকাল 🎵",
        "description": "練習",
        "hashtags": "#गीत",
        "tags": "",
        "audience": "For kids",
    }
    assert (
        pub.google_upload(
            {"job": {"id": "x", "digest": "hash"}, "timeout": 900, "retry": 0},
            "",
            path,
            body,
        )
        == "video"
    )
    assert [r["elapsed"] for r in reports] == [10800, 21600]
    assert all(r["confirmed"] for r in reports)


def test_facebook_completed_transfer_is_not_readiness(monkeypatch):
    monkeypatch.setattr(
        pub,
        "get",
        lambda *_: {
            "status": {
                "uploading_phase": {"status": "complete"},
                "video_status": "processing",
            }
        },
    )
    assert pub.status("Facebook", "video", "", "page") == "Processing Video"


def test_readback_rejects_wrong_account(monkeypatch):
    item = {
        "id": "post",
        "owner": {"id": "123"},
        "permalink": "https://www.instagram.com/reel/test/",
    }
    monkeypatch.setattr(pub, "get", lambda *_: item)
    with pytest.raises(browser.Issue):
        pub.verify_result("Instagram", "post", "", "456", {})
    assert (
        pub.verify_result("Instagram", "post", "", "123", {})["evidence"]
        == "API read-back"
    )


def test_smart_without_grant_never_uses_api(monkeypatch):
    monkeypatch.setattr(pub, "authenticate", lambda *_: pytest.fail("unapproved API"))
    with pytest.raises(browser.Issue, match="official API"):
        pub.run(
            "upload",
            {"account": {"mode": "Smart", "platform": "YouTube", "remote": ""}},
        )
    with pytest.raises(browser.Issue, match="Unsupported"):
        pub.run("autofill", {"account": {"platform": "Instagram"}})


def test_browser_mode_requires_explicit_route(monkeypatch):
    import publish_forms

    account = {"platform": "YouTube", "mode": "Browser Automation"}
    with pytest.raises(browser.Issue, match="official API"):
        pub.run("upload", {"account": account})
    with pytest.raises(browser.Issue, match="Choose Browser Automation"):
        pub.run("automate", {"account": {**account, "mode": "Assisted"}})
    monkeypatch.setattr(publish_forms, "automate", lambda *args: args)
    assert pub.run(
        "automate",
        {
            "account": account,
            "file": "fixture.mp4",
            "job": {"body": {}},
            "timeout": 120,
        },
    ) == (account, "fixture.mp4", {}, 120)


def test_browser_profile_isolation(tmp_path, monkeypatch):
    monkeypatch.setattr(browser, "ROOT", tmp_path)
    account = {"id": str(uuid.uuid4()), "browser": "Chrome"}
    first = browser.profile(account)
    assert browser.profile(account) == first
    assert first != browser.profile({**account, "id": str(uuid.uuid4())})
    for name in ("Brave", "Edge", "Chromium"):
        assert first != browser.profile({**account, "browser": name})
    with pytest.raises(ValueError):
        browser.profile({**account, "id": "../unsafe"})
    with pytest.raises(browser.Issue):
        browser.profile({**account, "browser": "Default"})


@pytest.mark.parametrize("name", ["Chrome", "Brave", "Edge"])
def test_launch_selected_browser(name, tmp_path, monkeypatch):
    monkeypatch.setattr(browser, "ROOT", tmp_path)
    monkeypatch.setenv("PROGRAMFILES", str(tmp_path))
    for rel in browser.INSTALLED_BROWSERS.values():
        exe = tmp_path / rel
        exe.parent.mkdir(parents=True)
        exe.touch()
    calls = []

    def launch(args, **kwargs):
        calls.append(args)
        return type("Process", (), {"pid": 42})()

    monkeypatch.setattr(browser.subprocess, "Popen", launch)
    account = {"id": str(uuid.uuid4()), "browser": name, "platform": "YouTube"}
    browser.launch(account)
    assert len(calls) == 1
    assert Path(calls[0][0]) == tmp_path / browser.INSTALLED_BROWSERS[name]
    assert "--user-data-dir=" + str(browser.profile(account)) in calls[0]
