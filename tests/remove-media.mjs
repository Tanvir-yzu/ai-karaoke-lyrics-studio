import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { resolve } from "node:path";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.host !== "localhost") return route.abort();
    return route
      .fulfill({ path: resolve("dist", url.pathname.slice(1) || "index.html") })
      .catch(() => route.abort());
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      "karaflow.update.resume",
      JSON.stringify({ id: "demo", from: "0.8.0" }),
    );

    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
    window.__TAURI_INTERNALS__ = {
      metadata: {
        currentWindow: { label: "main" },
        currentWebview: { label: "main" },
      },
      convertFileSrc: (x) => x,
      transformCallback: () => 1,
      invoke: async (cmd, payload) => {
        if (cmd === "project") {
          if (payload.action === "save") window.saved = payload.data;
          if (payload.action === "open")
            return {
              version: 1,
              id: "demo",
              name: "Previous project",
              audio: "v",
              visual: "v",
              assets: [
                {
                  id: "v",
                  name: "clip.mp4",
                  dir: "media",
                  src: "clip.mp4",
                  thumb: "thumb.png",
                  duration: 300000000,
                  kind: "video",
                  audio: {},
                  video: {},
                  peaks: [],
                  format: { size: "1" },
                },
              ],
              lines: [
                {
                  id: "l",
                  start: 0,
                  end: 299000000,
                  text: "Saved lyrics",
                  original: "Saved lyrics",
                  chars: [],
                  words: [],
                  translations: {},
                  locked: false,
                },
              ],
            };
        }
        if (cmd === "publisher") return { jobs: [], accounts: [] };
        return 1;
      },
    };
  });
  await page.goto("http://localhost/");
  await page.locator(".projectName input").waitFor({ timeout: 5000 });
  await page.locator("audio").evaluate((a) => {
    Object.defineProperty(a, "currentTime", { value: 257, writable: true });
    a.dispatchEvent(new Event("timeupdate"));
  });
  await page.getByText("4:17 / 5:00").waitFor();
  await page.locator(".media .tile").first().click();
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.getByText("0:00 / 0:00").waitFor();
  assert.equal(await page.locator(".screen canvas").count(), 0);
  assert(
    await page.getByRole("button", { name: "Play or pause" }).isDisabled(),
  );
  await page.getByText("No media selected").waitFor();
  await page.waitForFunction(() => window.saved?.assets.length === 0);
  assert.equal(
    await page.evaluate(() => window.saved.lines[0].text),
    "Saved lyrics",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Media removed, 4:17 reset, preview cleared and saved lyrics retained",
  );
} finally {
  await browser.close();
}
