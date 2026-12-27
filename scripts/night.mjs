import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage();
const ff = spawn(
  "ffmpeg",
  [
    "-v",
    "error",
    "-y",
    "-f",
    "image2pipe",
    "-framerate",
    "30",
    "-i",
    "pipe:0",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-preset",
    "fast",
    ".local/night.mp4",
  ],
  { stdio: ["pipe", "inherit", "inherit"] },
);
await page.evaluate(() => {
  const c = document.createElement("canvas");
  c.width = 960;
  c.height = 540;
  const g = c.getContext("2d");
  let seed = 53;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const dot = (x, y, r, col) => {
    g.fillStyle = col;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  const rect = (x, y, w, h, col) => {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  };
  const glow = (x, y, r, color) => {
    const a = g.createRadialGradient(x, y, 0, x, y, r);
    a.addColorStop(0, color);
    a.addColorStop(1, "transparent");
    dot(x, y, r, a);
  };
  const sky = g.createLinearGradient(0, 0, 0, 540);
  ["#080e22", "#182747", "#435477", "#101a36", "#030a18"].forEach((x, i) =>
    sky.addColorStop(i / 4, x),
  );
  rect(0, 0, 960, 540, sky);
  glow(310, 113, 124, "#d1dbff74");
  dot(310, 113, 23, "#fff9e4");
  for (let j = 0; j < 180; j++)
    dot(rand() * 960, rand() * 265, rand() * 1.2, "#e7f1ffaa");
  for (let i = 0; i < 110; i++) {
    const x = rand() * 960,
      y = 272 - rand() ** 3 * 112,
      w = 12 + rand() * 37;
    rect(x, y, w, 301 - y, "#141d32");
    for (let j = y + 4; j < 294; j += 8)
      for (let k = x + 4; k < x + w - 3; k += 6)
        if (rand() < 0.24)
          rect(k, j, 2, 3, rand() < 0.5 ? "#fbc482" : "#769ab8");
  }
  rect(0, 300, 960, 240, "#0d1727");
  for (let j = 0; j < 95; j++) {
    const x = rand() * 960,
      r = rand() * 3;
    glow(x, 298, 17, "#ffac57");
    dot(x, 297, r, "#ffe9b5");
    for (let k = 0; k < 34; k++) {
      const y = rand() ** 2 * 165;
      rect(
        x + ((rand() - 0.5) * y) / 5,
        304 + y,
        2 + rand() * 11,
        1,
        "#e5aa583c",
      );
    }
  }
  for (let j = 0; j < 13; j++) {
    const x = 399 + j * 57,
      y = 550 - 15 * j;
    rect(x, y, 12, 120, "#060912");
    rect(x - 1, y, 15, 4, "#a8b7d4");
  }
  g.beginPath();
  g.moveTo(397, 552);
  g.lineTo(962, 401);
  g.strokeStyle = "#070a11";
  g.lineWidth = 12;
  g.stroke();
  g.strokeStyle = "#a8b7d4";
  g.lineWidth = 4;
  g.stroke();
  rect(726, 112, 7, 310, "#0a0d16");
  rect(678, 112, 55, 6, "#0a0d16");
  rect(681, 112, 4, 16, "#0a0d16");
  rect(662, 128, 42, 8, "#100e1a");
  rect(671, 136, 24, 30, "#ffe9a4");
  glow(683, 150, 150, "#ff912fb8");
  glow(683, 150, 48, "#ffab54");
  dot(683, 149, 11, "#fff8dc");
  const base = g.getImageData(0, 0, 960, 540);
  const snow = Array.from({ length: 610 }, () => [
    rand() * 960,
    rand() * 540,
    0.4 + rand() ** 3 * 3,
  ]);
  window.frame = (t) => {
    g.putImageData(base, 0, 0);
    for (const [x, y, r] of snow)
      dot(
        (x + 20 * r * t + 6 * Math.sin(y + t) + 960) % 960,
        (y + t * 39 * r) % 540,
        r,
        "#e6effeb0",
      );
    return c.toDataURL("image/jpeg", 0.94).split(",")[1];
  };
});
for (let i = 0; i < 300; i++) {
  const frame = await page.evaluate((t) => window.frame(t), i / 30);
  if (!ff.stdin.write(Buffer.from(frame, "base64")))
    await once(ff.stdin, "drain");
}
ff.stdin.end();
await once(ff, "close");
await browser.close();
