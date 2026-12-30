// Local browser test. Mock IPC prevents any native or provider access.
import { build } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const result = await build({
  configFile: false,
  logLevel: "error",
  define: { "process.env.NODE_ENV": "'production'" },
  plugins: [
    {
      name: "publisher-test",
      resolveId(id) {
        if (id.endsWith("publisher-test")) return "\0publisher-test";
      },
      load(id) {
        if (id === "\0publisher-test")
          return [
            'import React from "react";',
            'import {createRoot} from "react-dom/client";',
            'import {Publisher} from "/src/Publisher.tsx";',
            'import "/src/style.css";',
            'createRoot(document.querySelector(".modal")).render(React.createElement(Publisher,{notify:()=>{}}));',
          ].join("\n");
      },
    },
  ],
  esbuild: { jsx: "automatic" },
  build: {
    write: false,
    lib: { entry: "publisher-test", name: "publisherTest", formats: ["iife"] },
  },
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) =>
    route.request().isNavigationRequest()
      ? route.fulfill({
          contentType: "text/html",
          body: '<body><div class="panel modal publisher-modal"></div></body>',
        })
      : route.abort(),
  );
  await page.goto("http://localhost/publisher.html");
  await page.evaluate(() => {
    const accounts = [];
    window.saved = [];
    window.__TAURI_INTERNALS__ = {
      convertFileSrc: (x) => x,
      transformCallback: () => 1,
      invoke: async (cmd, payload) => {
        if (cmd === "publisher" && payload.action === "pick")
          return {
            id: "clip",
            path: "test.mp4",
            thumb: "test.png",
            bytes: 1024,
            width: 1080,
            height: 1920,
            seconds: 30,
            video: "h264",
            audio: "aac",
            fps: "30",
          };
        if (cmd === "publisher" && payload.action === "add") {
          accounts.push({ ...payload.data, id: "local", remote: "" });
          return "local";
        }
        if (cmd === "publisher" && payload.action === "enqueue")
          return window.saved.push(payload.data);
        if (cmd === "publisher" && payload.action === "list")
          return {
            accounts,
            exports: [],
            jobs: [
              {
                id: "fixture",
                account: "test",
                platform: "Instagram",
                mode: "Smart",
                actor: "123",
                label: "Fixture",
                state: "Processing Video",
                progress: {},
                body: {
                  title: "Test",
                  caption: "練習",
                  description: "গান",
                  hashtags: "#歌",
                },
                updated: 1,
                path: "local",
                thumb: "",
                remote: "video",
              },
            ],
          };
        if (cmd.startsWith("plugin:event")) return 1;
        throw Error("Unexpected IPC request: " + cmd);
      },
    };
  });
  for (const output of result[0].output) {
    if (output.type === "asset" && output.fileName.endsWith(".css"))
      await page.addStyleTag({ content: output.source });
    if (output.type === "chunk" && output.isEntry)
      await page.addScriptTag({ content: output.code });
  }
  assert.deepEqual(errors, []);
  await page.locator(".pub-grid").waitFor({ timeout: 5000 });
  for (const width of [1440, 1050]) {
    await page.setViewportSize({ width, height: 800 });
    assert.ok(
      await page
        .locator(".modal")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
  }
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 5000 });
  await page.getByText("Design a local thumbnail").click();
  const png = await page.evaluate(
    () => document.createElement("canvas").toDataURL().split(",")[1],
  );
  await page.getByLabel("Thumbnail image").setInputFiles({
    name: "fixture.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await page.waitForSelector("canvas:not([hidden])");
  await click("Instagram");
  await click("Suggest hashtags");
  assert.ok(
    await page
      .locator("input")
      .evaluateAll((els) =>
        els.some((el) => el.value === "#Karaoke #English #Instagram"),
      ),
  );
  await click("Calendar");
  await page.getByLabel("Plan month").waitFor();
  await page.getByText("Unscheduled · 1").click();
  await click("Queue");
  assert.equal(await page.locator("progress:not([value])").count(), 1);
  assert.equal(await page.getByText("Review & publish").count(), 0);
  assert.ok((await page.locator(".pub-preview").textContent()).includes("গান"));
  for (const tab of ["History", "Settings", "Compose"]) await click(tab);
  const draft = page.getByRole("button", { name: "Save draft" });
  const prepare = page.getByRole("button", { name: /Prepare Upload/ });
  assert.ok(await draft.isDisabled());
  await click("Add Instagram account");
  const label = page.getByLabel("Account label");
  assert.ok(await label.evaluate((el) => el === document.activeElement));
  await label.fill("Test channel");
  await page
    .getByRole("combobox", { name: "Mode", exact: true })
    .selectOption("Browser Automation");
  assert.ok(
    await page
      .getByRole("button", { name: "Add account", exact: true })
      .isDisabled(),
  );
  await page
    .getByRole("combobox", { name: "Browser", exact: true })
    .selectOption("Brave");
  await click("Add account");
  const account = page.getByRole("checkbox", { name: /Test channel/ });
  await account.waitFor({ timeout: 5000 });
  assert.ok(await account.isChecked());
  assert.ok(
    (await page.locator(".pub-account").innerText()).includes(
      "Browser Automation · Brave",
    ),
  );
  assert.ok(await prepare.isDisabled());
  await click("Choose video");
  await page
    .locator(".pub-actions .pub-required")
    .waitFor({ state: "detached", timeout: 5000 });
  assert.ok(await prepare.isEnabled());
  await account.uncheck();
  assert.ok(await draft.isDisabled());
  assert.ok(await prepare.isDisabled());
  await click("Select account");
  assert.ok(await account.evaluate((el) => el === document.activeElement));
  await account.check();
  await click("Save draft");
  assert.deepEqual(
    await page.evaluate(() =>
      window.saved.map(({ media, account, draft }) => [media, account, draft]),
    ),
    [["clip", "local", true]],
  );
  assert.deepEqual(errors, []);
  console.log("Publisher layout, hashtags and tabs passed in local Chrome");
} finally {
  await browser.close();
}
