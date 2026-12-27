import { build } from "vite";
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const temp = mkdtempSync(join(tmpdir(), "akls-sync-"));
const bundle = await build({
  configFile: false,
  define: { "process.env.NODE_ENV": "'production'" },
  logLevel: "error",
  build: {
    write: false,
    lib: { entry: "tests/sync-entry.ts", name: "studio", formats: ["iife"] },
  },
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.route("http://localhost/**", (r) =>
    r.fulfill({ contentType: "text/html", body: "<body></body>" }),
  );
  await page.goto("http://localhost/check.html");
  page.on("pageerror", console.error);
  await page.addScriptTag({ content: bundle[0].output[0].code });
  const { images, preview } = await page.evaluate(async () => {
    const { paint, frameTime, fresh } = window.studio;
    const p = fresh();
    Object.assign(p.style, {
      mode: "Character",
      active: "#00ff00",
      completed: "#222222",
      progress: false,
      showVideo: false,
      rows: 1,
      margin: 0,
      size: 140,
      spacing: 70,
    });
    p.width = p.height = 360;
    const chars = [
      [0.2, 0.5],
      [0.7, 1.7],
    ].map(([start, end]) => ({
      start: start * 1e6,
      end: end * 1e6,
      text: "好",
      pinyin: "hǎo",
    }));
    p.lines = [{ start: 0, end: 2e6, chars, words: [], translations: {} }];
    const images = [],
      preview = [];
    for (const width of [180, 360]) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = width;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      for (let i = 0; i < 60; i++) {
        paint(canvas, p, frameTime(i, 30));
        if (width === 360) {
          images.push(canvas.toDataURL().split(",")[1]);
          continue;
        }
        const pixels = ctx.getImageData(0, 0, width, width).data;
        let mask = 0;
        for (let j = 0; j < pixels.length; j += 4)
          if (
            pixels[j + 1] - pixels[j] > 90 &&
            pixels[j + 1] - pixels[j + 2] > 90
          )
            mask |=
              1 <<
              (((j / 4) % width >= width / 2 ? 1 : 0) +
                (j / 4 / width >= width / 2 - 4 ? 2 : 0));
        preview.push(mask);
      }
    }
    return { images, preview };
  });
  const filename = join(temp, "sync.mp4");
  const ff = process.env.FFMPEG || ".local/resources/bin/ffmpeg.exe";
  execFileSync(
    ff,
    [
      "-loglevel",
      "error",
      "-framerate",
      "30",
      "-f",
      "image2pipe",
      "-i",
      "pipe:0",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      filename,
    ],
    { input: Buffer.concat(images.map((s) => Buffer.from(s, "base64"))) },
  );
  const raw = execFileSync(
    ff,
    [
      "-loglevel",
      "error",
      "-i",
      filename,
      "-pix_fmt",
      "rgb24",
      "-f",
      "rawvideo",
      "pipe:1",
    ],
    { maxBuffer: 30000000 },
  );
  assert.equal(raw.length, 60 * 360 * 360 * 3);
  for (let i = 0; i < 60; i++) {
    let mask = 0;
    for (let j = 0; j < 360 * 360; j++) {
      const k = (i * 360 * 360 + j) * 3;
      if (raw[k + 1] - raw[k] > 90 && raw[k + 1] - raw[k + 2] > 90)
        mask |= 1 << ((j % 360 >= 180 ? 1 : 0) + (j / 360 >= 172 ? 2 : 0));
    }
    const expected = i >= 6 && i < 15 ? 5 : i >= 21 && i < 51 ? 10 : 0;
    assert.equal(preview[i], expected, "preview frame " + i);
    assert.equal(mask, expected, "encoded frame " + i);
  }
  console.log(
    "60/60 frames matched. Hanzi and Pinyin transitions at 6, 15, 21 and 51.",
  );
} finally {
  await browser.close();

  rmSync(temp, { recursive: true });
}
