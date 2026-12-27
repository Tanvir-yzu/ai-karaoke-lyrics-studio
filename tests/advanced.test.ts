import { test, expect } from "vitest";
import { fresh, manualLine, uid, S, type Layer } from "../src/model";
import { moveClip, splitClip, mix } from "../src/Layers";
import { wordTime, resetTiming, offsetLines } from "../src/timing";
import { portable, parseStyle } from "../src/portable";
import { csv } from "../src/Usage";
const layer: Layer = {
  kind: "audio",
  asset: "a".repeat(64),
  id: uid(),
  offset: 250000,
  start: 0,
  end: 2 * S,
  volume: 80,
  visible: true,
  mute: false,
  solo: false,
  locked: false,
  height: 44,
  x: 0,
  y: 0,
  scale: 100,
  text: "",
};
test("split, trim and move retain source offsets", () => {
  const [a, b] = splitClip(layer, S);
  expect(a.end).toBe(b.start);
  expect(b.offset).toBe(1250000);
  expect(moveClip(a, 250000, S, 2 * S, true).offset).toBe(500000);
  expect(() => splitClip({ ...layer, locked: true }, S)).toThrow();
});
test("solo and mute update mix", () => {
  const layers = [layer, { ...layer, id: uid(), solo: true }];
  expect(mix({ ...fresh(), layers }).map((c) => c.volume)).toEqual([0, 80]);
});
test("word mapping, manual locks, global offset", () => {
  const line = manualLine("中文", 0, 2 * S),
    id = uid();
  line.words = [{ id, text: line.text, start: 0, end: 2 * S }];
  line.chars.forEach((c) => (c.wordId = id));
  const corrected = wordTime(line, id, 0, S);
  expect(corrected.chars[1].start).toBe(500000);
  expect(resetTiming(corrected).chars).toEqual(corrected.chars);
  expect(() => offsetLines([corrected], 1000, 3 * S)).toThrow();
  expect(offsetLines([line], 5000, 3 * S)[0].chars[1].start).toBe(1005000);
});
test("portable data excludes account settings and rejects unsafe fields", () => {
  const p = {
    ...fresh(),
    lines: [manualLine("我我", 0, S)],
    apiKey: "private",
    prompt: "private",
    style: { ...fresh().style, custom: "private" },
  };
  const restored = portable(p);
  expect(JSON.stringify(restored)).not.toContain("private");
  expect(restored.lines).toEqual(p.lines);
  expect(() => parseStyle({ rows: 0 })).toThrow();
  expect(() => parseStyle({ font: "url(file)" })).toThrow();
  expect(() => portable({ ...p, width: 999999 })).toThrow();
});
test("usage CSV neutralizes formulas and quotes", () =>
  expect(csv([["=sum(1)", 'a"b']])).toBe('"\'=sum(1)","a""b"'));

test("estimates fill only available space between manual locks", () => {
  const l = manualLine("学中文", 0, 3 * S);
  Object.assign(l.chars[1], {
    start: 400000,
    end: 2500000,
    locked: true,
    source: "manual",
  });
  const result = resetTiming(l);
  expect(result.chars.map((c) => [c.start, c.end])).toEqual([
    [0, 400000],
    [400000, 2500000],
    [2500000, 3000000],
  ]);
  expect(result.chars[1]).toBe(l.chars[1]);
  l.chars[1].start = 0;
  expect(() => resetTiming(l)).toThrow();
});
