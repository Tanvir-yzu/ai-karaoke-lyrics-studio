import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 920 },
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/voice.wav", (r) =>
    r.fulfill({ path: ".local/motion.wav", contentType: "audio/wav" }),
  );
  await page.addInitScript(() => {
    localStorage.setItem("DeepSeekModel", "test-model");
    window.plans = [];
    function mockPlan(brief) {
      window.plans.push(brief);
      return JSON.stringify({
        version: 1,
        scenes: brief.scenes.map(({ sceneId }) => ({
          sceneId,
          approvedTemplateId: "Growth",
          visualDescription: "Test illustration",
          transition: "Fade",
          animationParameters: { speed: 1, zoom: 1.1 },
          styleProfile: { accent: "#abc123", font: "Arial", size: 42 },
          assetIds: [],
          layers: ["Artwork", "Captions"],
        })),
      });
    }
    window.__TAURI_INTERNALS__ = {
      metadata: {
        currentWindow: { label: "main" },
        currentWebview: { label: "main" },
      },
      transformCallback: () => 1,
      convertFileSrc: () => "/voice.wav",
      invoke: async (cmd, args) =>
        cmd === "gateway" && args.action === "motion"
          ? mockPlan(args.p.brief)
          : cmd === "job"
            ? true
            : cmd === "motion_voice"
              ? {
                  id: "a".repeat(64),
                  duration: 8633000,
                  name: "Voice",
                  kind: "audio",
                  audio: {},
                  format: {},
                  peaks: Array.from({ length: 500 }, (_, i) =>
                    Math.round(16000 * Math.abs(Math.sin(i / 3))),
                  ),
                }
              : cmd === "mix"
                ? "/voice.wav"
                : args?.action === "studio_status"
                  ? null
                  : [],
    };
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  });
  await page.goto("http://localhost:1420");
  await page.getByTitle("AI Motion Studio", { exact: true }).click();
  const studio = page.getByRole("dialog");
  const click = (name) =>
    studio.getByRole("button", { name, exact: true }).click();
  const plan = studio.getByRole("button", { name: "Plan visuals with AI" });
  const brief = studio.getByLabel("Style and audience");
  assert.ok(await plan.isDisabled());
  await brief.fill("   ");
  assert.ok(await plan.isDisabled());
  const script =
    "The future begins with innovation, creativity, and the courage to explore.";
  await brief.fill(script);
  assert.ok(await plan.isEnabled());
  assert.ok((await brief.boundingBox()).height > 100);
  await page.screenshot({ path: ".local/first-plan.png" });
  await plan.click();
  await studio
    .locator(".motionCard")
    .first()
    .getByText(/Growth/)
    .waitFor();
  assert.equal(
    await studio.getByPlaceholder("Paste your script").inputValue(),
    script,
  );
  assert.equal(await brief.inputValue(), "");
  const first = await page.evaluate(() => window.plans[0]);
  assert.equal(first.styleAndAudience, "");
  assert.equal(first.scenes[0].text, script);
  await brief.fill("Minimal illustrations");
  await plan.click();
  await page.waitForFunction(() => window.plans.length === 2);
  assert.deepEqual(await page.evaluate(() => window.plans[1]), {
    ...first,
    styleAndAudience: "Minimal illustrations",
  });
  await page.reload();
  await page.getByTitle("AI Motion Studio", { exact: true }).click();
  await click("Script");
  await studio
    .getByPlaceholder("Paste your script")
    .fill(
      "Look at the moon and the stars. Walk into the green forest. Listen to the waves of the ocean.",
    );
  await studio.getByLabel("Scene target").fill("3");
  await studio.getByLabel("Duration (s)").fill("9");
  assert.ok(await plan.isEnabled());
  await click("Build storyboard");
  await studio.getByTitle("Play", { exact: true }).waitFor();
  await studio.getByLabel("Seek", { exact: true }).fill("1550");
  await page.waitForTimeout(450);
  await studio.getByLabel("Project name").fill("Moonlight to shoreline");
  await studio.locator(".motionCard").last().scrollIntoViewIfNeeded();
  await page.screenshot({ path: ".local/motion-ui.png" });
  await click("Split");
  assert.equal(await studio.locator(".motionCard").count(), 4);
  await studio.getByTitle("Undo").click();
  assert.equal(await studio.locator(".motionCard").count(), 3);
  await studio.getByLabel("Reframe").selectOption("9:16");
  await page.setViewportSize({ width: 1050, height: 700 });
  await page.screenshot({ path: ".local/motion-small.png" });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
