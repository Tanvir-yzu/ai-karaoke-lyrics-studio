"""Single-operation JSON-RPC 2.0 sidecar. Only Rust supplies local paths."""

import datetime
import http.client
import json
import re
import sys
import time
from fractions import Fraction
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parent))
import publish_browser as browser
from publish_auth import (
    GRAPH,
    YT,
    authenticate,
    checked_url,
    connect,
    get,
    monitor,
    request,
    vault,
)
from publish_browser import Issue, emit, event, require


def video_id(value):
    require(
        isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9_-]{1,100}", value),
        "Unexpected video identifier",
    )
    return value


def range_end(headers, total):
    raw = headers.get("range")
    if not raw:
        return 0
    match = re.fullmatch(r"bytes=0-(\d+)", raw)
    require(match and int(match[1]) < total, "Invalid acknowledged byte range")
    return int(match[1]) + 1


def google_upload(p, token, path, body):
    description = "\n\n".join(
        filter(None, [body["caption"], body["description"], body["hashtags"]])
    )
    require(
        0 < len(body["title"]) <= 100 and len(description.encode()) <= 5000,
        "Check YouTube title and description length",
    )
    require(
        body["audience"] in ("For kids", "Not for kids"), "Choose the YouTube audience"
    )
    meta = {
        "snippet": {
            "title": body["title"],
            "description": description,
            "tags": [t.strip() for t in body["tags"].split(",") if t.strip()],
        },
        "status": {
            "privacyStatus": "private",
            "selfDeclaredMadeForKids": body["audience"] == "For kids",
        },
    }
    total = path.stat().st_size
    job = p["job"]["id"]
    if p.get("resume"):
        cache = vault(job)
        require(cache["digest"] == p["job"]["digest"], "Resume file mismatch")
        session = cache["url"]
    else:
        _, headers, _ = request(
            "POST",
            "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=false",
            token,
            meta,
            {
                "X-Upload-Content-Type": "video/mp4",
                "X-Upload-Content-Length": str(total),
            },
        )
        session = headers["location"]
    u = checked_url(session)
    require(
        u.hostname in ("www.googleapis.com", "youtube.googleapis.com")
        and u.path.startswith("/upload/youtube/v3/videos"),
        "Invalid upload session",
    )
    vault(job, {"digest": p["job"]["digest"], "url": session})
    begin = time.monotonic()
    offset = attempts = 0
    probe = bool(p.get("resume"))
    with path.open("rb") as f:
        while True:
            try:
                if probe:
                    code, h, result = request(
                        "PUT",
                        session,
                        token,
                        b"",
                        {"Content-Range": f"bytes */{total}"},
                        timeout=p["timeout"],
                    )
                else:
                    f.seek(offset)
                    chunk = f.read(8 * 1024 * 1024)
                    require(chunk, "Remote finalization needs verification")
                    code, h, result = request(
                        "PUT",
                        session,
                        token,
                        chunk,
                        {
                            "Content-Type": "video/mp4",
                            "Content-Range": f"bytes {offset}-{offset + len(chunk) - 1}/{total}",
                        },
                        timeout=p["timeout"],
                    )
                if code in (200, 201):
                    remote = video_id(result.get("id"))
                    monitor(total, total, begin, True)
                    vault(job, remove=True)
                    return remote
                require(code == 308, "Unexpected upload response")
                next_byte = range_end(h, total)
                require(
                    probe or next_byte > offset,
                    "No upload progress. Verify the remote session.",
                )
                if next_byte > offset:
                    attempts = 0
                offset = next_byte
                monitor(offset, total, begin, True)
                probe = False
            except (OSError, http.client.HTTPException) as ex:
                if attempts >= p["retry"]:
                    raise
                wait = max(2**attempts, getattr(ex, "wait", 0))
                event("Waiting for Network", retryIn=wait)
                time.sleep(wait)
                probe = True
                attempts += 1
                event("Uploading", sent=offset, total=total, confirmed=True)


def meta_text(body):
    return "\n\n".join(
        filter(None, [body["caption"], body.get("description"), body["hashtags"]])
    )


def meta_upload(p, token, path, body):
    site = p["account"]["platform"]
    actor = p["account"]["remote"]
    text = meta_text(body)
    require(
        body["privacy"] == "public",
        "Meta API publishing here requires public visibility",
    )
    if site == "Facebook":
        info = request(
            "POST", f"{GRAPH}/{actor}/video_reels", token, {"upload_phase": "start"}
        )[2]
        remote = video_id(info["video_id"])
        url = info["upload_url"]
        require(
            url == f"https://rupload.facebook.com/video-upload/{remote}",
            "Unexpected Facebook upload endpoint",
        )
    else:
        args = {"media_type": "REELS", "caption": text, "upload_type": "resumable"}
        if body.get("cover"):
            args["thumb_offset"] = int(body["cover"])
        remote = video_id(
            request("POST", f"{GRAPH}/{actor}/media", token, args)[2]["id"]
        )
        url = f"https://rupload.facebook.com/ig-api-upload/{remote}"
    event("Uploading", remote=remote)
    response = request(
        "POST",
        url,
        headers={
            "Authorization": "OAuth " + token,
            "offset": "0",
            "file_size": str(path.stat().st_size),
            "Content-Type": "application/octet-stream",
        },
        source=path,
        timeout=p["timeout"],
    )[2]
    require(response.get("success") is True, "Check the remote upload before retrying")
    return remote


def status(site, remote, token, actor):
    if site == "YouTube":
        items = get(
            YT + "/videos?part=status,snippet,processingDetails&id=" + remote, token
        )["items"]
        require(
            len(items) == 1
            and items[0].get("id") == remote
            and items[0]["snippet"]["channelId"] == actor,
            "Verify the uploaded channel and video",
        )
        data = items[0]
        value = data["status"]["uploadStatus"]
        require(
            value not in ("failed", "rejected", "deleted"), "Video processing failed"
        )
        if (
            value == "processed"
            and data.get("processingDetails", {}).get("processingStatus", "succeeded")
            == "succeeded"
        ):
            return "Ready to Publish"
    elif site == "Instagram":
        value = get(f"{GRAPH}/{remote}?fields=status_code", token)["status_code"]
        require(value not in ("ERROR", "EXPIRED"), "Instagram container unavailable")
        if value == "FINISHED":
            return "Ready to Publish"
        if value == "PUBLISHED":
            return "Verification Required"
    else:
        data = get(f"{GRAPH}/{remote}?fields=status", token)["status"]
        phase = data.get("uploading_phase", {}).get("status")
        require(
            phase != "error" and data.get("video_status") != "error",
            "Facebook upload failed",
        )
        if data.get("video_status") == "ready":
            return "Ready to Publish"
    return "Processing Video"


def publish(p, token, remote, body):
    site = p["account"]["platform"]
    actor = p["account"]["remote"]
    due = p["job"].get("due")
    scheduled = bool(due and due > time.time())
    try:
        ready = status(site, remote, token, actor) == "Ready to Publish"
    except (Issue, OSError, http.client.HTTPException) as exc:
        raise Issue("Before submission: verify video processing and account.") from exc
    require(ready, "Before submission: verify video processing first")
    require(
        not p.get("scheduled") or due > time.time(),
        "Before submission: schedule elapsed. Review again",
    )
    if site == "YouTube":
        privacy = body["privacy"]
        require(privacy in ("private", "unlisted", "public"), "Invalid YouTube privacy")
        change = {
            "privacyStatus": privacy,
            "selfDeclaredMadeForKids": body["audience"] == "For kids",
        }
        if scheduled:
            require(privacy == "public", "Scheduled YouTube release must be public")
            change.update(
                privacyStatus="private",
                publishAt=datetime.datetime.fromtimestamp(
                    due, datetime.UTC
                ).isoformat(),
            )
        if p.get("thumbnail"):
            thumb = Path(p["thumbnail"])
            require(thumb.stat().st_size <= 2_000_000, "Thumbnail too large")
            request(
                "POST",
                "https://www.googleapis.com/upload/youtube/v3/thumbnails/set?uploadType=media&videoId="
                + remote,
                token,
                thumb.read_bytes(),
                {"Content-Type": "image/jpeg"},
            )
        result = request(
            "PUT", YT + "/videos?part=status", token, {"id": remote, "status": change}
        )[2]
        require(
            result["id"] == remote
            and result["status"]["privacyStatus"] == change["privacyStatus"],
            "Verify YouTube visibility in Studio",
        )
        if scheduled:
            require(
                datetime.datetime.fromisoformat(
                    result["status"]["publishAt"]
                ).timestamp()
                == due,
                "Verify native schedule",
            )
        return {"stage": "Scheduled" if scheduled else "Published", "remote": remote}
    require(body["privacy"] == "public", "Check public sharing")
    if site == "Facebook":
        data = {
            "upload_phase": "finish",
            "video_id": remote,
            "video_state": "SCHEDULED" if scheduled else "PUBLISHED",
            "description": meta_text(body),
            "title": body["title"],
        }
        if scheduled:
            require(
                600 < due - time.time() < 29 * 86400,
                "Review the Page scheduling window",
            )
            data["scheduled_publish_time"] = due
        ok = request("POST", f"{GRAPH}/{actor}/video_reels", token, data)[2]
        require(ok.get("success") is True, "Verify Facebook submission")
        return {
            "stage": "Scheduled" if scheduled else "Verification Required",
            "remote": remote,
        }
    require(not scheduled, "Instagram reminders require review at the scheduled time")
    published = video_id(
        request(
            "POST", f"{GRAPH}/{actor}/media_publish", token, {"creation_id": remote}
        )[2]["id"]
    )
    return {"stage": "Published", "remote": published}


def verify_result(site, remote, token, actor, body):
    remote = video_id(remote)
    if site == "YouTube":
        rows = get(YT + "/videos?part=status,snippet&id=" + remote, token)["items"]
        require(len(rows) == 1, "Check video in Studio")
        item = rows[0]
        require(
            item["id"] == remote
            and item["snippet"]["channelId"] == actor
            and item["status"]["uploadStatus"] == "processed"
            and item["status"]["privacyStatus"] == body["privacy"]
            and not item["status"].get("publishAt"),
            "Verify channel and visibility",
        )
        url = "https://www.youtube.com/watch?v=" + remote
    elif site == "Instagram":
        item = get(f"{GRAPH}/{remote}?fields=id,owner,permalink", token)
        url = item["permalink"]
        require(
            item["id"] == remote
            and item["owner"]["id"] == actor
            and url.startswith("https://www.instagram.com/"),
            "Verify Instagram post",
        )
    else:
        raise Issue("Check the live Page post manually")
    return {
        "stage": "Published",
        "remote": remote,
        "url": url,
        "evidence": "API read-back",
    }


def validate_media(site, m, b):
    require(m["video"] == "h264" and m["audio"] == "aac", "Convert to H.264 and AAC")
    w, h, t = m["width"], m["height"], m["seconds"]
    fps = Fraction(m["fps"])
    if site == "YouTube":
        require(
            b["privacy"] in ("private", "unlisted", "public")
            and b["format"] in ("Video", "Short"),
            "Check YouTube visibility and format",
        )
        if b["format"] == "Short":
            require(w <= h and t <= 180, "Review Shorts dimensions and duration")
        return
    require(b["format"] == "Reel" and b["privacy"] == "public", "Choose public Reel")
    if site == "Facebook":
        require(
            16 * w == 9 * h and w >= 540 and 24 <= fps <= 60 and 3 <= t <= 90,
            "Review Page Reel requirements",
        )
    else:
        require(
            23 <= fps <= 60
            and 3 <= t <= 900
            and m["bytes"] <= 300000000
            and w <= 1920
            and len(meta_text(b)) <= 2200
            and 0 <= int(b.get("cover") or 0) <= t * 1000,
            "Review Instagram Reel requirements",
        )


def run(method, p):
    if method == "openPost":
        url = p["url"]
        u = urlsplit(url)
        require(
            u.scheme == "https"
            and u.netloc
            in (
                "youtube.com",
                "www.youtube.com",
                "youtu.be",
                "facebook.com",
                "www.facebook.com",
                "instagram.com",
                "www.instagram.com",
            )
            and not any(c in url for c in ("\\", '"', " ")),
            "Use a verified platform link",
        )
        browser.default_browser(url)
        return {}
    if method == "diagnostics":
        return browser.diagnostics(p.get("probe", False))
    if method == "install":
        return browser.install()
    if method == "health":
        return {"alive": browser.health(p["pid"])}
    account = p["account"]
    site = account["platform"]
    require(site in browser.SITES, "Unsupported platform")
    if method == "launch":
        return browser.launch(account)
    if method == "automate":
        from publish_forms import automate

        require(account.get("mode") == "Browser Automation", "Choose Browser Automation")
        return automate(account, p["file"], p["job"]["body"], p["timeout"])
    if method == "connect":
        return connect(site, account["id"], p["file"], account.get("remote"))
    if method == "disconnect":
        vault(account["id"], remove=True)
        return {}
    require(
        method in ("upload", "status", "publish", "verify", "readback"),
        "Unsupported command",
    )
    require(
        account.get("mode") not in ("Assisted", "Browser Automation")
        and not (account.get("mode") == "Smart" and not account.get("remote")),
        "Connect an official API account first",
    )
    if method == "upload":
        validate_media(site, p["media"], p["job"]["body"])
    try:
        token, label = authenticate(account)
    except (Issue, OSError, http.client.HTTPException) as exc:
        if method == "publish":
            raise Issue(
                "Before submission: Login Required or connection unavailable. Verify the account."
            ) from exc
        raise
    if method == "verify":
        return {"label": label}
    job = p["job"]
    body = job["body"]
    if method == "readback":
        return verify_result(site, job["remote"], token, account["remote"], body)
    if method == "publish":
        result = publish(p, token, video_id(job["remote"]), body)
        if result["stage"] == "Published":
            # Keep the returned ID even when the subsequent read fails.
            event("Publishing", remote=result["remote"])
            return verify_result(site, result["remote"], token, account["remote"], body)
        return result
    if method == "upload":
        path = Path(p["file"])
        event("Uploading", sent=0, total=path.stat().st_size)
        remote = (google_upload if site == "YouTube" else meta_upload)(
            p, token, path, body
        )
        event("Processing Video", remote=remote)
    else:
        remote = video_id(job["remote"])
    for i in range(1 if p.get("single") else 5):
        if i:
            time.sleep(60 if site == "Instagram" else 5)
        state = status(site, remote, token, account["remote"])
        if state != "Processing Video":
            break
    return {"stage": state, "remote": remote}


if __name__ == "__main__":
    try:
        req = json.load(sys.stdin)
        browser.REQUEST = req["id"]
        require(req["jsonrpc"] == "2.0", "Invalid protocol")
        emit(result=run(req["method"], req["params"]))
    except Issue as exc:
        emit(error={"code": -32001, "message": str(exc)})
    except (OSError, http.client.HTTPException):
        emit(
            error={
                "code": -32002,
                "message": "Connection or file error. Verify remote state before retrying.",
            }
        )
    except Exception:  # noqa: BLE001
        emit(
            error={
                "code": -32003,
                "message": "Unexpected platform response or invalid configuration. Check account, permissions and media.",
            }
        )
