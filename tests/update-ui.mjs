// Local browser test. An empty IPC fixture prevents any native or provider access.
import { build } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const result = await build({
  configFile: false,
  logLevel: "error",
  define: { "process.env.NODE_ENV": "'production'" },
  plugins: [
    {
      name: "update-test",
      resolveId(id) {
        if (id.endsWith("update-test")) return "\0update-test";
      },
      load(id) {
        if (id === "\0update-test")
          return [
            'import React from "react";',
            'import {createRoot} from "react-dom/client";',
            'import {useUpdates} from "/src/Updates.tsx";',
            'import "/src/style.css";',
            'createRoot(document.querySelector(".modal")).render(React.createElement(function App(){const u=useUpdates(async f=>{window.steps.push("save");await f()},()=>{});return React.createElement("section",{},u.bell,u.toast,u.panel)}));',
          ].join("\n");
      },
    },
  ],
  esbuild: { jsx: "automatic" },
  build: {
    write: false,
    lib: { entry: "update-test", name: "publisherTest", formats: ["iife"] },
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
  await page.goto("http://localhost/updates.html");
  await page.evaluate(() => {
    window.isTauri = true;
    window.steps = [];
    let attempts = 0;
    window.__TAURI_INTERNALS__ = {
      transformCallback: () => 1,
      invoke: async (cmd, payload) => {
        if (
          cmd.startsWith("plugin:event") ||
          cmd.startsWith("plugin:resources")
        )
          return 1;
        if (cmd === "plugin:updater|check")
          return {
            rid: 1,
            rawJson: {
              version: "99.0.0",
              notes: "Fixture",
              pub_date: "2026-12-29T00:00:00Z",
              platforms: {
                "windows-x86_64": {
                  url: "https://github.com/Tanvir-yzu/ai-karaoke-lyrics-studio/releases/download/v99.0.0/KaraFlow_99.0.0_x64-setup.exe",
                  signature: "fixture",
                },
              },
            },
          };
        if (cmd === "publisher") {
          window.steps.push("notify");
          return;
        }
        if (cmd === "application_update") {
          if (payload.action === "history") return [];
          if (payload.action === "cached") return null;
          window.steps.push(payload.action);
          if (payload.action === "download" && !attempts++)
            throw "Download Failed";
          if (payload.action === "install") throw "Installation cancelled";
          return;
        }
        throw Error("Unexpected IPC " + cmd);
      },
    };
  });
  for (const output of result[0].output) {
    if (output.type === "asset" && output.fileName.endsWith(".css"))
      await page.addStyleTag({ content: output.source });
    if (output.type === "chunk" && output.isEntry)
      await page.addScriptTag({ content: output.code });
  }

  page.setDefaultTimeout(10000);
  await page.locator("aside.updateCard").waitFor();
  await page.getByLabel("Application Updates").click();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Download and Install");
  await page.getByText("Download Failed", { exact: true }).waitFor();
  await click("Download Update");
  await page.getByText("Ready to Install", { exact: true }).waitFor();
  await click("Install Update");
  await page.waitForFunction(() => window.steps.includes("install"));
  assert.deepEqual(await page.evaluate(() => window.steps), [
    "notify",
    "download",
    "download",
    "save",
    "install",
  ]);
  assert.deepEqual(errors, []);
  console.log(
    "PASS simulated notification, failure, retry, deferred install and cancellation",
  );
} finally {
  await browser.close();
}
