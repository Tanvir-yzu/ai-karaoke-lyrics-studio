"""Offline tests using intercepted browser requests and disposable profiles."""

import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ai-engine"))
import publish_forms as forms

EDITORS = {
    "YouTube": """<ytcp-uploads-dialog>
    <div id="title-textarea"><textarea id="textbox"></textarea></div>
    <div id="description-textarea"><textarea id="textbox"></textarea></div>
    <button>Publish</button></ytcp-uploads-dialog>""",
    "Instagram": """<div role="dialog"><button onclick="this.remove();document.querySelector('textarea').hidden=false">Next</button><textarea hidden></textarea><button>Share</button></div>""",
    "Facebook": """<main><textarea></textarea><button>Share now</button></main>""",
}


def exercise(page, path, site):
    page.goto(forms.SITES[site])
    picker = '<input type="file" accept="video/*">'
    if site == "YouTube":
        picker = (
            """<button id="create-icon" onclick="document.querySelector('#upload').hidden=false">Create</button>
        <button id="upload" hidden onclick="document.querySelector('template').replaceWith(document.querySelector('template').content)">Upload videos</button>
        <template>"""
            + picker
            + "</template>"
        )
    page.set_content(picker + EDITORS[site])
    page.evaluate(
        "window.submits=0; Array.from(document.querySelectorAll('button')).at(-1).onclick=()=>window.submits++; void 0"
    )
    forms.check_page(page, site)
    forms.upload_control(page, site).set_input_files(path)
    assert page.locator("input").evaluate("e=>e.files[0].name") == path.name
    forms.fill_post(
        page,
        site,
        dict(title="Song", caption="গান", description="練習", hashtags="#test"),
    )
    assert page.locator("textarea").last.input_value() == "গান\n\n練習\n\n#test"
    if site == "YouTube":
        assert page.locator("textarea").first.input_value() == "Song"
    for approved in (False, True):
        forms.confirm = lambda message: approved
        forms.review(page, site, "test", 3)
        assert page.evaluate("window.submits") == int(approved)


with tempfile.TemporaryDirectory() as folder, sync_playwright() as engine:
    path = Path(folder) / "test.mp4"
    path.write_bytes(b"fixture")
    forms.report = lambda *args, **kwargs: None
    installed = forms.browsers()
    assert installed
    for name, exe in installed.items():
        browser = engine.chromium.launch(executable_path=str(exe), headless=True)
        page = browser.new_page(service_workers="block")
        page.route(
            "**/*",
            lambda route: route.fulfill(content_type="text/html", body="<body></body>"),
        )
        for site in EDITORS:
            exercise(page, path, site)
        page.goto("https://studio.youtube.com.invalid/")
        try:
            forms.check_page(page, "YouTube")
        except forms.Issue:
            pass
        else:
            raise AssertionError("wrong origin accepted")
        browser.close()
        print(name, "passed all three offline editors and consent checks")
