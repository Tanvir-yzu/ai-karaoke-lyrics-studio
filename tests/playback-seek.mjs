import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(resolve(process.argv[2])).href);
  console.log(
    await page.evaluate(async () => {
      const video = document.querySelector("video");
      video.muted = true;
      video.pause();
      const results = [];
      for (const at of [0.1, video.duration / 2, video.duration - 5]) {
        const ready = new Promise((resolve) =>
          video.addEventListener("seeked", resolve, { once: true }),
        );
        video.currentTime = at;
        await ready;
        const before = video.getVideoPlaybackQuality();
        await video.play();
        await new Promise((resolve) => setTimeout(resolve, 4500));
        video.pause();
        const after = video.getVideoPlaybackQuality();
        if (
          video.currentTime - at < 4 ||
          after.totalVideoFrames - before.totalVideoFrames < 115
        )
          throw Error("Playback stalled");
        results.push({
          at,
          frames: after.totalVideoFrames - before.totalVideoFrames,
          dropped: after.droppedVideoFrames - before.droppedVideoFrames,
        });
      }
      return results;
    }),
  );
} finally {
  await browser.close();
}
