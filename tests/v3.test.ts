import { test, expect } from "vitest";
import { manualLine, S, fresh, uid, type Layer } from "../src/model";
import { captionPasses } from "../src/paint";
import { splitClip, laneOf, snapTo, moveClip } from "../src/Layers";
import { portable } from "../src/portable";
import { shiftGlyph, region, mergeRegion } from "../src/timing";
const layer: Layer = {
  asset: "",
  kind: "English",
  start: S,
  end: 3 * S,
  id: uid(),
  visible: true,
  locked: false,
  mute: false,
  solo: false,
  height: 40,
  volume: 100,
  offset: 0,
  x: 50,
  y: 50,
  scale: 100,
  text: "",
};
test("independent language source clocks and visibility", () => {
  const p = {
    ...fresh(),
    layers: [
      layer,
      { ...layer, id: uid(), kind: "pinyin" as const, visible: false },
    ],
  };
  const passes = captionPasses(portable(p), S);
  expect([...passes.get(S)!]).toEqual(["hanzi", "Bengali"]);
  expect([...passes.get(0)!]).toEqual(["English"]);
  expect(
    captionPasses(p, 3 * S)
      .get(3 * S)
      ?.has("English"),
  ).toBe(false);
});
test("split lane retains its source and membership on round trip", () => {
  const layers = splitClip(layer, 2 * S);
  const p = portable({ ...fresh(), layers });
  expect(laneOf(p.layers[0])).toEqual(laneOf(p.layers[1]));
  expect(
    captionPasses(p, 2 * S)
      .get(S)
      ?.has("English"),
  ).toBe(true);
  expect(moveClip(layers[1], 2 * S + 1, 3 * S, 4 * S, true).offset).toEqual(
    S + 1,
  );
  expect(snapTo(3 * S - 20, layers, 5 * S, 30)).toEqual(3 * S);
  expect(snapTo(3 * S - 40, layers, 5 * S, 30)).toEqual(3 * S - 40);
});
test("independent clip ids and required media", () => {
  expect(() => portable({ ...fresh(), layers: [layer, layer] })).toThrow();
  expect(() =>
    portable({ ...fresh(), layers: [{ ...layer, kind: "main" }] }),
  ).toThrow();
});
test("glyph shift adjusts adjacent edge without altering locks", () => {
  const l = manualLine("第一天", 0, 3 * S);
  const next = shiftGlyph(l, 1, 25000);
  expect(next.chars[2].start).toEqual(2 * S + 25000);
  expect(next.chars[0]).toBe(l.chars[0]);
  expect(() => shiftGlyph(next, 1, -1)).toThrow();
  l.chars[2].locked = true;
  expect(() => shiftGlyph(l, 1, 25000)).toThrow();
});
test("regional alignment preserves untouched text and timing", () => {
  const l = manualLine("第一天", 0, 3 * S);
  l.chars[0].locked = true;
  const part = region(l, 1, 2);
  expect(part.start).toBe(S);
  expect(() => region(l, 0, 2)).toThrow();
  const changed = {
    ...part,
    chars: part.chars.map((c) => ({
      ...c,
      start: c.start + 5,
      source: "acoustic",
    })),
  };
  const merged = mergeRegion(l, part, changed);
  expect(merged.chars[0]).toBe(l.chars[0]);
  expect(merged.chars[1].start).toEqual(S + 5);
  expect(merged.text).toBe(l.text);
  expect(() => mergeRegion(l, part, { ...changed, id: uid() })).toThrow();
});
