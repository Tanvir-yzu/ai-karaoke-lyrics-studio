"""Run with the staged Python using -I -B. Only temporary, offline browser profiles."""

import sys
import tempfile
import uuid
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ai-engine"))
import publish_browser as browser


def visit(engine, executable, account, expected):
    context = engine.chromium.launch_persistent_context(
        str(browser.profile(account)),
        executable_path=str(executable),
        headless=True,
        service_workers="block",
        args=["--disable-background-networking"],
    )
    try:
        context.route(
            "**/*",
            lambda route: route.fulfill(
                content_type="text/html", body="<textarea></textarea>"
            ),
        )
        page = context.new_page()
        page.goto("https://karaflow.invalid/")
        assert page.evaluate("localStorage.getItem('fixture')") == expected
        page.evaluate("localStorage.setItem('fixture', 'local')")
        page.locator("textarea").fill("練習 · গান 🎤")
        assert page.locator("textarea").input_value() == "練習 · গান 🎤"
    finally:
        context.close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as engine:
        browser.ROOT = Path(tmp)
        for name, executable in browser.browsers().items():
            first = {"browser": name, "id": str(uuid.uuid4())}
            second = {"browser": name, "id": str(uuid.uuid4())}
            visit(engine, executable, first, None)
            visit(engine, executable, second, None)
            visit(engine, executable, first, "local")
            print(name, "isolated storage, restart and Unicode passed")
