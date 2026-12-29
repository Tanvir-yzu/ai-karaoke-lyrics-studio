import { test, expect } from "vitest";
import { outputs, estimate, checkGuide, shortMix } from "../src/Quality";
import { fresh, type Asset, S } from "../src/model";
test("batch preserves master, preview uses capped duration, even aspect and size budget", () => {
  const p = {
    ...fresh(),
    audio: "a",
    assets: [{ id: "a", duration: 20 * S } as Asset],
  };
  const [a, b] = outputs(p, ["720×720", "1920×1080"]);
  expect([a.width, b.height]).toEqual([720, 1080]);
  expect(estimate(a)).toBe(25480000);
  expect(outputs(p, ["1080×1920"], true)[0]).toMatchObject({
    masterEnd: 10 * S,
    width: 360,
    height: 640,
  });
  expect(p.masterEnd).toBe(0);
});

test("guide detects an overlay anchor under the Reels controls", () => {
  const p = fresh();
  p.layers.push({
    kind: "image",
    visible: true,
    x: 90,
    y: 70,
  } as (typeof p.layers)[number]);
  expect(checkGuide(p, "Reels").overlays).toBe(1);
  expect(checkGuide(p, "General").overlays).toBe(0);
});

test("preflight compares measured seconds to project microseconds with a 50 ms tolerance", () => {
  expect(shortMix(9.907937, 9907937)).toBe(false);
  expect(shortMix(9.95, 10 * S)).toBe(false);
  expect(shortMix(9.94, 10 * S)).toBe(true);
  expect(shortMix(Number.NaN, 10 * S)).toBe(true);
});
