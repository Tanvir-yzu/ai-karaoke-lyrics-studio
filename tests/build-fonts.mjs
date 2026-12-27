import { readFileSync, readdirSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
const dir = "dist/assets";
const css = readdirSync(dir)
  .filter((f) => f.endsWith(".css"))
  .map((f) => readFileSync(dir + "/" + f, "utf8"))
  .join("\n");
assert.doesNotMatch(css, /data:font\//i, "Inlined font blocked by desktop CSP");
const fonts = [...css.matchAll(/url\(["']?(\/assets\/[^"')]+\.woff2)/g)];
assert.ok(fonts.length, "No bundled fonts found");
for (const [, file] of fonts)
  assert.ok(existsSync("dist" + file), "Missing " + file);
console.log("Verified local font references:", fonts.length);
