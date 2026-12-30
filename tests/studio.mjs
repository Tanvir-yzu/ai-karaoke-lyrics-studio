import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4188, strictPort: true },
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1.25,
  });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const fixture = existsSync(".local/studio-fixture.json")
    ? JSON.parse(readFileSync(".local/studio-fixture.json", "utf8"))
    : null;
  if (fixture) {
    execFileSync(process.env.FFMPEG || ".local/resources/bin/ffmpeg.exe", [
      "-loglevel",
      "error",
      "-y",
      "-i",
      ".local/night.mp4",
      "-frames:v",
      "1",
      "-vf",
      "scale=360:-2",
      ".local/poster08.jpg",
    ]);
    await page.route("**/exercise/poster.jpg", (r) =>
      r.fulfill({ path: ".local/poster08.jpg", contentType: "image/jpeg" }),
    );
    await page.route("**/exercise/audio.wav", (r) =>
      r.fulfill({ path: ".local/audio.wav", contentType: "audio/wav" }),
    );
    await page.route("**/exercise/night.mp4", (r) =>
      r.fulfill({ path: ".local/night.mp4", contentType: "video/mp4" }),
    );
  }
  await page.addInitScript((fixture) => {
    window.__TAURI_INTERNALS__ = {
      metadata: {
        currentWindow: { label: "main" },
        currentWebview: { label: "main" },
      },
      transformCallback: () => 1,
      invoke: async (cmd, args) =>
        cmd === "encoders"
          ? ["libx264", "h264_nvenc"]
          : cmd === "levels"
            ? {
                seconds: window.shortAudio ? 1 : fixture.duration / 1e6,
                peak: null,
              }
            : cmd === "project" && args.action === "list"
              ? [{ name: "Reading exercise", id: "demo", updated: 1 }]
              : cmd === "project" && args.action === "open"
                ? fixture
                  ? {
                      name: "Mandarin practice",
                      id: "demo",
                      lines: fixture.lines,
                      audio: "voice",
                      visual: "night",
                      assets: [
                        {
                          id: "voice",
                          name: "Mandarin · Huihui",
                          kind: "audio",
                          audio: {},
                          dir: "/exercise",
                          peaks: fixture.peaks,
                          duration: fixture.duration,
                          format: {},
                        },
                        {
                          id: "night",
                          name: "Night skyline",
                          kind: "video",
                          video: {},
                          src: "/exercise/night.mp4",
                          thumb: "/exercise/poster.jpg",
                          peaks: [],
                          duration: fixture.duration,
                          format: {},
                        },
                      ],
                    }
                  : {
                      name: "Reading exercise",
                      id: "demo",
                      lines: ["清晨", "你好", "明天"].map((text, i) => ({
                        text,
                        original: text,
                        id: String(i),
                        start: i * 1000000,
                        end: (i + 1) * 1000000,
                        locked: false,
                        words: [],
                        translations: {
                          Bengali: ["ভোর", "হ্যালো", "আগামীকাল"][i],
                          English: ["Morning", "Hello", "Tomorrow"][i],
                        },
                        chars: [...text].map((text, j) => ({
                          id: String(i * 2 + j),
                          lineId: String(i),
                          text,
                          start: i * 1000000 + j * 500000,
                          end: i * 1000000 + (j + 1) * 500000,
                          source: "estimated",
                          locked: false,
                          pinyin: "",
                        })),
                      })),
                    }
                : args?.action === "studio_status"
                  ? null
                  : [],
      convertFileSrc: (p) => p,
    };
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  }, fixture);
  await page.goto("http://127.0.0.1:4188");
  await page.waitForSelector(".timeline");
  await page.keyboard.press("Control+k");
  await page.getByLabel("Find command").fill("settings");
  await page.keyboard.press("Enter");
  await page.waitForSelector("h2:text('Settings')");
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings
    .getByRole("button", { name: "Downloads", exact: true })
    .click();
  await settings.getByText("Download folder", { exact: true }).waitFor();
  await settings
    .getByRole("button", { name: "Workspace", exact: true })
    .click();
  const resolution = settings.getByLabel("Preview resolution");
  const previousResolution = await resolution.inputValue();
  await resolution.selectOption("1");
  await settings.getByRole("button", { name: "Updates", exact: true }).click();
  await settings.getByLabel("Update channel").waitFor();
  await settings
    .getByRole("button", { name: "Workspace", exact: true })
    .click();
  assert.equal(await resolution.inputValue(), "1");
  await resolution.selectOption(previousResolution);
  await page.keyboard.press("Escape");
  await page.getByLabel("Application Updates").click();
  await settings.getByLabel("Update channel").waitFor();
  await page.keyboard.press("Escape");
  await page.getByLabel("Resize library").press("ArrowRight");
  await page.getByLabel("Navigation language").selectOption("bn");
  await page.getByTitle("Toggle theme").click();
  await page.reload();
  await page.waitForSelector('[data-theme="light"] nav[lang="bn"]');
  assert.equal(
    await page.getByLabel("Resize library").getAttribute("aria-valuenow"),
    "24",
  );
  await page.screenshot({ path: ".local/light08.png" });
  await page.getByTitle("Toggle theme").click();
  await page.getByLabel("Navigation language").selectOption("en");
  await page.evaluate(() => document.fonts.ready);
  await page.setViewportSize({ width: 3840, height: 2160 });
  assert.equal(
    await page.locator("main").evaluate((x) => x.scrollWidth <= x.clientWidth),
    true,
  );
  await page.setViewportSize({ width: 1440, height: 920 });
  await page.getByTitle("My Projects", { exact: true }).click();
  await page.getByText("Reading exercise", { exact: true }).click();
  await page.waitForSelector(".timeline .clip");
  if (fixture) {
    await page.waitForSelector(".film img");
    await page.locator(".timeline .clip").nth(1).click();
    await page.waitForTimeout(600);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: "samples/studio.png" });
  }
  await page.getByTitle("AI Sync Doctor", { exact: true }).click();
  await page.waitForSelector(".matrix td");
  assert.ok(
    await page
      .locator(".heat")
      .evaluate(
        (el) =>
          el.querySelector("svg").getBoundingClientRect().width >=
          el.clientWidth * 0.99,
      ),
  );
  await page.evaluate(() => document.fonts.ready);
  if (fixture) {
    await page.waitForTimeout(260);
    await page.screenshot({ path: "samples/doctor.png" });
  }
  await page.getByPlaceholder("Search lyrics and translations").fill("Hello");
  await page.getByText("Select filtered").click();
  await page.locator(".doctor select").first().selectOption("English");
  await page
    .getByPlaceholder("Replace search term", { exact: false })
    .fill("Hi");
  await page.getByText("Review replacements").click();
  await page.getByText("Apply 1 reviewed").click();
  await page.locator(".doctor").getByText("Undo", { exact: true }).click();
  assert.equal(await page.locator(".matrix tbody tr").count(), 1);
  if (fixture) {
    await page.keyboard.press("Escape");
    await page.getByTitle("Toggle beat at playhead").click();
    assert.match(
      await page.getByTitle("Toggle beat at playhead").innerText(),
      /1$/,
    );
    await page.getByTitle("Zoom in").click();
    await page
      .getByRole("button", { name: "Export Video", exact: true })
      .click();
    await page.getByText("720×720", { exact: true }).click();
    await page.waitForSelector("button:enabled:text('Render 2 full quality')");
    const exportDialog = page.getByRole("dialog", { name: "Export video" });
    const codec = exportDialog.getByLabel("Encoder", { exact: true });
    await codec.selectOption("auto");
    const speed = exportDialog.getByLabel("NVIDIA speed");
    assert.equal(await speed.inputValue(), "h264_nvenc_p2");
    await speed.selectOption("h264_nvenc_p1");
    await codec.selectOption("libx264");
    assert.equal(await speed.count(), 0);
    assert.ok(await page.getByLabel("After export").isDisabled());
    await page.keyboard.press("Escape");
    await page.evaluate(() => {
      window.shortAudio = true;
    });
    await page
      .getByRole("button", { name: "Export Video", exact: true })
      .click();
    await page.getByText("Audio is shorter", { exact: false }).waitFor();
    assert.ok(await page.getByText("Render 1 full quality").isDisabled());
  }
  assert.deepEqual(errors, []);
  console.log("Studio workflow passed");
} finally {
  await browser.close();
  server.httpServer.close();
}
