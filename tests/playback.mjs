import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  await page.goto(
    pathToFileURL(resolve(process.argv[2] || "samples/Mandarin-practice.mp4"))
      .href,
  );
  console.log(
    await page.evaluate(
      async (speed) => {
        const v = document.querySelector("video");
        v.muted = true;
        v.playbackRate = speed;
        v.currentTime = 0;
        await v.play();
        await new Promise((ok, fail) => {
          v.onended = ok;
          v.onerror = fail;
          setTimeout(
            () => fail(Error("Playback timed out")),
            20000 + (1000 * v.duration) / speed,
          );
        });
        const stats = v.getVideoPlaybackQuality();
        if (
          !v.ended ||
          stats.totalVideoFrames < 290 ||
          v.videoWidth !== 1080 ||
          v.videoHeight !== 1920
        )
          throw Error("Incomplete playback");
        return {
          duration: v.duration,
          frames: stats.totalVideoFrames,
          dropped: stats.droppedVideoFrames,
        };
      },
      Number(process.argv[3] || 1),
    ),
  );
} finally {
  await browser.close();
}
