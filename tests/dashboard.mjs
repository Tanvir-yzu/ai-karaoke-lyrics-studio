import { chromium } from "playwright-core";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ colorScheme: "dark" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const time = new Date().toISOString();
  const run = {
    id: 42,
    head_branch: "v1.2.3",
    head_sha: "1234567",
    status: "in_progress",
    run_started_at: time,
    created_at: time,
  };
  const start = { status: "in_progress", started_at: time };
  let jobs = [];
  await page.route("https://api.github.com/**", (route) => {
    const url = route.request().url();
    const json = url.endsWith("/jobs")
      ? { jobs }
      : url.endsWith("/latest")
        ? { tag_name: "v1.2.2", published_at: time, assets: [] }
        : { workflow_runs: [run] };
    return route.fulfill({
      json,
      headers: { "access-control-allow-origin": "*" },
    });
  });
  await page.goto(pathToFileURL(resolve("docs/index.html")).href);
  page.setDefaultTimeout(4000);
  await page.waitForSelector("#steps li");
  for (const [name, task, effect] of [
    ["Validate release", "Verify release tag", "validate"],
    ["Test / Windows checks", "Test desktop interface", "test"],
    ["Build and sign", "Run actions/checkout", "download"],
    ["Build and sign", "Run ./.github/actions/windows-build", "setup"],
    ["Build and sign", "Build Windows installer", "build"],
    ["Build and sign", "Sign and verify updater artifact", "sign"],
    [
      "Publish release",
      "Validate transfer, verify draft asset digests and publish",
      "publish",
    ],
  ]) {
    jobs = [
      { id: 100, name, ...start, steps: [{ name: task, number: 1, ...start }] },
    ];
    await page.click("#refresh");
    await page.waitForSelector('[data-effect="' + effect + '"]');
    assert(
      await page
        .locator("#scene")
        .evaluate((el) => el.getAnimations({ subtree: true }).length > 0),
    );
    if (effect === "sign")
      assert.equal(
        await page
          .locator("#steps .step.running")
          .innerText()
          .then((v) => v.split("\n")[0]),
        "Sign",
      );
  }
  await page.click("summary");
  assert.equal(await page.locator("#tasks li").count(), 1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await page
      .locator("#scene")
      .evaluate((el) => el.getAnimations({ subtree: true }).length),
    0,
  );
  for (const width of [320, 390, 768, 820, 1024, 1440]) {
    await page.setViewportSize({ width, height: 860 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      String(width),
    );
  }
  jobs[0].conclusion = "failure";
  jobs[0].steps[0].conclusion = "failure";
  await page.click("#refresh");
  await page.waitForSelector('[data-effect="failed"]');
  assert.deepEqual(errors, []);
  console.log(
    "Release motion, stages, reduced motion, failure and layout passed",
  );
} finally {
  await browser.close();
}
