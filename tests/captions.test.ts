import { test, expect } from "vitest";
import { lyricRows, wrapText, layoutFor } from "../src/captions";
import { manualLine, defaults } from "../src/model";

const length = (s: string) => Array.from(s).length;

test("balanced bilingual captions keep trailing punctuation with the word", () => {
  for (const text of [
    "এক দুই তিন চার।",
    "今天我们一起走。",
    "one two three four.",
  ]) {
    const limit = length(text) - 1;
    const wrapped = wrapText(text, limit, length);
    expect(wrapped).toHaveLength(2);
    expect(
      wrapped.every((row) => length(row) <= limit && !/^[।。.]/.test(row)),
    ).toBe(true);
    expect(wrapped.join("").replaceAll(" ", "")).toBe(text.replaceAll(" ", ""));
  }
});

test("oversized tokens split on grapheme boundaries and explicit breaks survive", () => {
  const cluster = "👩‍💻";
  expect(wrapText(cluster.repeat(4) + "\nok", 3, length)).toEqual([
    cluster,
    cluster,
    cluster,
    cluster,
    "ok",
  ]);
  expect(wrapText("abcdefghi", 3, length)).toEqual(["abc", "def", "ghi"]);
});

test("wrapped rows preserve timed glyph indices, including punctuation", () => {
  const l = manualLine("今天，明天，后天。", 0, 5e6);
  const rows = lyricRows(
    l.chars,
    l.chars.map(() => 1),
    4,
  );
  expect(
    rows.map((r) =>
      l.chars
        .slice(r.start, r.end)
        .map((c) => c.text)
        .join(""),
    ),
  ).toEqual(["今天，", "明天，", "后天。"]);
  expect(rows.every((r) => r.width <= 4)).toBe(true);
});

test("long Hanzi, Pinyin and translations fit a portrait slot together", () => {
  const line = manualLine("日月星辰".repeat(9), 0, 9e6);
  line.chars.forEach((c) => (c.pinyin = "hǎo"));
  line.translations = {
    English: "A very long subtitle ".repeat(5),
    Bengali: "আমার শহর ".repeat(7),
  };
  let size = 0;
  const ctx = {
    measureText: (s: string) => ({ width: length(s) * size * 0.8 }),
  } as CanvasRenderingContext2D;
  for (const width of [1002, 600]) {
    const layout = layoutFor(
      line,
      defaults,
      ["Bengali", "English"],
      width,
      356,
      1,
      ctx,
      (n) => {
        size = n;
      },
    );
    expect(layout.rows.length).toBeGreaterThan(1);
    expect(
      layout.rows.every((row) => row.width * layout.size <= width + 0.001),
    ).toBe(true);
    expect(layout.size * layout.block).toBeLessThanOrEqual(356);
    expect(new Set(layout.tr.map((t) => t.key))).toEqual(
      new Set(["English", "Bengali"]),
    );
  }
});
