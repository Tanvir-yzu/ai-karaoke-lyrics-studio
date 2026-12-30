"""Visible, user-approved browser publishing. Never infer success from a click."""

import ctypes
import re
import time
from urllib.parse import urlsplit

from publish_browser import SITES, Issue, browsers, event, profile, require


def report(message, percent=None, **fields):
    event("Waiting for Browser", browserStep=message, browserPercent=percent, **fields)


def confirm(message):
    # Native Yes/No with No as the default. The website cannot answer this prompt.
    return (
        ctypes.windll.user32.MessageBoxW(
            None, message, "KaraFlow • Browser Automation", 0x10124
        )
        == 6
    )


def check_page(page, site):
    url = urlsplit(page.url)
    require(
        url.scheme == "https" and url.netloc == urlsplit(SITES[site]).netloc,
        "Open Browser, sign in on the official site, close the window and retry.",
    )
    if site == "Facebook":
        require(
            url.path.startswith("/reels/create"), "Open the Facebook Reel editor first."
        )


def upload_control(page, site):
    files = page.locator(
        'input[type=file][accept*="video" i], input[type=file][accept*=".mp4" i]'
    )
    if site == "YouTube":
        files = files.or_(
            page.locator(
                "ytcp-uploads-dialog input[type=file], ytcp-uploads-file-picker input[type=file]"
            )
        )
    if not files.count() and site == "YouTube":
        page.locator("#create-icon, #create-button").first.click()
        page.get_by_text("Upload videos", exact=True).first.click()
    elif not files.count() and site == "Instagram":
        page.locator(
            'a:has(svg[aria-label="New post"]), a:has(svg[aria-label="Create"]), [role=button]:has(svg[aria-label="New post"])'
        ).first.click()
        post = page.locator("a, [role=menuitem], [role=button]").filter(
            has_text=re.compile(r"^Post$")
        )
        files.or_(post).first.wait_for(state="attached")
        if not files.count() and post.count() == 1:
            post.click()
    files.first.wait_for(state="attached", timeout=15000)
    require(files.count() == 1, "Multiple upload forms found. Use Assisted mode.")
    return files.element_handle()


def editor(page, site):
    if site == "YouTube":
        return page.locator("ytcp-uploads-dialog")
    if site == "Instagram":
        return page.locator('[role="dialog"]:visible')
    return page.locator('[role="main"]:visible, main:visible')


def fill_post(page, site, body):
    scope = editor(page, site)
    caption = "\n\n".join(
        filter(None, (body.get(k) for k in ("caption", "description", "hashtags")))
    )
    if site == "YouTube":
        title = scope.locator("#title-textarea #textbox")
        title.wait_for(timeout=60000)
        check_page(page, site)
        if body.get("title"):
            title.fill(body["title"])
        if caption:
            scope.locator("#description-textarea #textbox").fill(caption)
        return
    box = scope.locator(
        "textarea:visible, [contenteditable=true][role=textbox]:visible"
    )
    for _ in range(2):
        if box.count():
            break
        forward = scope.get_by_role("button", name="Next", exact=True)
        forward.or_(box).first.wait_for(timeout=60000)
        if box.count():
            break
        check_page(page, site)
        forward.click(timeout=60000)
        page.wait_for_timeout(900)
    box.wait_for(timeout=60000)
    check_page(page, site)
    if caption:
        box.fill(caption)


def review(page, site, target, timeout):
    report(
        "Review the post, audience and visibility in the browser. Complete any required steps."
    )
    scope = editor(page, site)
    names = {
        "YouTube": "Publish",
        "Instagram": "Share",
        "Facebook": "Share now|Publish|Post",
    }
    final = scope.get_by_role(
        "button", name=re.compile("^(" + names[site] + ")$", re.IGNORECASE)
    )
    deadline = time.monotonic() + timeout
    last = None
    while time.monotonic() < deadline:
        check_page(page, site)
        meter = scope.locator("[role=progressbar][aria-valuenow]:visible")
        if meter.count() == 1:
            value = meter.get_attribute("aria-valuenow")
            maximum = meter.get_attribute("aria-valuemax") or "100"
            if (
                maximum == "100"
                and value
                and value.isdecimal()
                and int(value) <= 100
                and value != last
            ):
                report(
                    f"Site progress {value}% · Review the post in the browser.",
                    percent=int(value),
                )
                last = value
        if final.count() == 1 and final.is_visible() and final.is_enabled():
            button = final.element_handle()
            original = page.url
            if not confirm(
                f"Publish now on the account shown in this browser?\n{target}\nConfirm you reviewed the video, text, audience and visibility. No leaves the form open."
            ):
                return "Automatic submission declined. Finish manually or close the browser."
            check_page(page, site)
            require(
                page.url == original
                and final.count() == 1
                and final.evaluate("(el, original) => el === original", button),
                "Form changed. Review the post manually.",
            )
            button.click(timeout=5000)
            return "Submit clicked once. Check the site for completion before closing."
        page.wait_for_timeout(750)
    return "Review time elapsed. Finish manually in the browser."


def automate(account, path, body, timeout):
    try:
        from playwright.sync_api import Error, sync_playwright
    except ImportError as exc:
        raise Issue(
            "Playwright unavailable. Repair the KaraFlow installation."
        ) from exc
    site = account["platform"]
    exe = browsers().get(account["browser"])
    require(exe, "Choose an installed dedicated browser.")
    target = (
        f"{site} • {account['label']}\n{path}\n{body.get('title', '')}\n"
        f"Requested visibility: {body.get('privacy', '')}. Set visibility and audience on the site."
    )
    report("Opening the account profile. Check the signed-in account before approving.")
    with sync_playwright() as engine:
        try:
            ctx = engine.chromium.launch_persistent_context(
                str(profile(account)),
                executable_path=str(exe),
                headless=False,
                no_viewport=True,
            )
        except Error as exc:
            raise Issue(
                "Close this account’s browser windows and retry. Check Browser diagnostics."
            ) from exc
        try:
            page = ctx.pages[0] if ctx.pages else ctx.new_page()
            page.set_default_timeout(10000)
            page.goto(SITES[site], wait_until="domcontentloaded", timeout=60000)
            check_page(page, site)
            control = upload_control(page, site)
            page.bring_to_front()
            require(
                confirm(
                    f"Send this video and post text to the account visible in the browser now?\n{target}\nCheck the signed-in identity and your sharing rights. Publication requires separate approval."
                ),
                "Transfer declined. No file selected.",
            )
            check_page(page, site)
            report("Attaching video and filling post text.", browserTransfer=True)
            try:
                control.set_input_files(path, timeout=60000)
                fill_post(page, site, body)
                note = review(page, site, target, timeout)
            except (Error, Issue):
                note = "Automation stopped. Check the upload and finish manually. Do not upload twice."
            report(note + " Close the tab when finished to return to the queue.")
            try:
                if not page.is_closed():
                    page.wait_for_event("close", timeout=0)
            except Error:
                if not page.is_closed():
                    raise
            return {}
        except Error as exc:
            raise Issue(
                "Browser closed or editor unavailable. Check the site. Sign in via Open Browser, close it and retry only if nothing was uploaded."
            ) from exc
        finally:
            ctx.close()
