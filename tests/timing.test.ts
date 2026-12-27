import { expect, test } from "vitest";
import { active, manualLine, retime, useStudio, fresh, S } from "../src/model";
import { position, frameTime } from "../src/paint";
import { serialize } from "../src/subtitles";
const line = manualLine("你好你好", S, 3 * S);
test("half-open boundaries and repeated characters", () => {
  expect(
    line.chars.filter((c) => active(c, 1.5 * S)).map((c) => c.text),
  ).toEqual(["好"]);
  expect(active(line, 3 * S)).toBe(false);
  expect(new Set(line.chars.map((c) => c.id)).size).toBe(4);
});
test("retime is reversible through history", () => {
  const p = fresh();
  useStudio.getState().load({ ...p, lines: [line] });
  const moved = retime(line, 0, S, 4 * S);
  expect(moved.chars[2].start).toBe(500000);
  useStudio.getState().edit({ lines: [moved] });
  useStudio.getState().undo();
  expect(useStudio.getState().p.lines[0]).toBe(line);
  useStudio.getState().redo();
  expect(useStudio.getState().p.lines[0]).toBe(moved);
  expect(() => retime(line, -1, 0, S)).toThrow();
});
test("seek and smooth scroll are stateless", () => {
  const next = manualLine("再见", 4 * S, 6 * S);
  expect(position([line, next], 4200000, 400)).toBe(0.5);
  expect(position([line, next], 3500000, 400)).toBe(0);
  expect(frameTime(300, 30)).toBe(10 * S);
});
test("subtitles use real time", () => {
  const p = { ...fresh(), lines: [line] };
  expect(serialize(p, "srt")).toContain("00:00:01,000 --> 00:00:03,000");
  expect(serialize(p, "lrc")).toBe("[00:01.00]你好你好");
  expect(serialize(p, "ass")).toContain("\\kf50");
});
