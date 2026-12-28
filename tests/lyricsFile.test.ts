import { it, expect } from "vitest";
import { fresh, manualLine, S } from "../src/model";
import { readLyrics } from "../src/lyricsFile";
import { serialize } from "../src/subtitles";

it("times plain lyrics on an empty track but keeps existing matching", () => {
  expect(readLyrics("One\nTwo", 4 * S, [], false)?.map((l) => l.start)).toEqual(
    [0, 2 * S],
  );
  expect(readLyrics("One\nTwo", 4 * S, [], true)).toBeNull();
});
it("reads LRC metadata and rejects invalid timing", () => {
  expect(
    readLyrics("[ti:Title]\n[00:01.25]test", 3 * S, [], false)?.[0].start,
  ).toBe(1250000);
  expect(() => readLyrics("[00:05]test", 3 * S, [], false)).toThrow();
  expect(() => readLyrics("test", 0, [], false)).toThrow();
});
it("round-trips timed SRT and locked JSON lyrics", () => {
  const p = fresh(),
    l = manualLine("天空", S, 2 * S);
  l.locked = true;
  l.translations.Bengali = "আকাশ";
  l.chars[0].pyLocked = true;
  p.lines = [l];
  const srt = readLyrics(serialize(p, "srt"), 3 * S, p.targets, false);
  expect(srt?.[0]).toMatchObject({
    text: l.text,
    translations: l.translations,
    start: S,
    end: 2 * S,
  });
  const json = readLyrics(serialize(p, "json"), 3 * S, p.targets, false);
  expect(json).toEqual(p.lines);
});
import { timedLyrics, translationLanguages } from "../src/subtitles";

it("exports millisecond ranges and only the requested translations", () => {
  const line = manualLine("天空", S + 234000, 3 * S);
  line.translations = { English: "Sky", Bengali: "আকাশ", French: " " };
  expect(translationLanguages([line], ["Bengali"])).toEqual([
    "Bengali",
    "English",
  ]);
  expect(timedLyrics([line], ["Bengali"])).toBe(
    "00:00:01.234 --> 00:00:03.000\n天空\nBengali: আকাশ",
  );
  expect(timedLyrics([line], [])).toBe("00:00:01.234 --> 00:00:03.000\n天空");
});
it("keeps missing translations aligned and escapes spreadsheet fields", () => {
  const line = manualLine('Hello, "Sky"', 3600 * S, 3601 * S);
  line.translations = { English: "=1+2" };
  const keys = ["Bengali", "English"];
  expect(timedLyrics([line], keys)).toContain(
    "Bengali: [missing]\nEnglish: =1+2",
  );
  const csv = timedLyrics([line], keys, true);
  expect(csv).toBe(
    '\uFEFF"Start","End","Main text","Bengali","English"\r\n"01:00:00.000","01:00:01.000","Hello, ""Sky""","","\'=1+2"',
  );
});
