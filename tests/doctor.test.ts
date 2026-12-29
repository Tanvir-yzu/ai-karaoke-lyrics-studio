import { test, expect } from "vitest";
import { fresh, manualLine, S, useStudio } from "../src/model";
import {
  inspect,
  minimum,
  mergeSuggestion,
  suggest,
  diff,
} from "../src/diagnose";
test("scores stay unknown until measured and zero is retained", () => {
  const l = manualLine("你好", 0, S);
  expect(minimum(l)).toBeUndefined();
  l.words = [{ id: "a", text: "你好", start: 0, end: S, probability: 0 }];
  const [row] = inspect({ ...fresh(), lines: [l] }, S);
  expect(row.low).toBe(true);
  expect(row.score).toBe(0);
  expect(row.warnings).toContain("Missing Pinyin");
});
test("review only repairs, undo, redo, manual and pronunciation locks", () => {
  const a = manualLine("ab", 0, 2 * S),
    b = manualLine("cd", S, 3 * S);
  const p = { ...fresh(), lines: [a, b] };
  expect(inspect(p, 3 * S)[1].errors).toContain("Overlap");
  const [fixed] = suggest(p.lines, 3 * S);
  expect(diff(a, fixed)).toContain("2000000 → 1000000");
  expect(a.end).toBe(2 * S);
  const store = useStudio.getState();
  store.load(p);
  store.edit({ lines: [fixed, b] });
  store.undo();
  expect(useStudio.getState().p.lines[0]).toBe(a);
  store.redo();
  expect(useStudio.getState().p.lines[0]).toBe(fixed);
  a.chars[0].locked = true;
  a.chars[0].pyLocked = true;
  expect(suggest(p.lines, 3 * S)).toEqual([]);
  expect(
    mergeSuggestion(
      a,
      { ...fixed, chars: fixed.chars.map((c) => ({ ...c, pinyin: "a" })) },
      true,
    ).chars[0],
  ).toEqual(a.chars[0]);
});
test("invalid spans and repeated decoding are flagged", () => {
  const l = manualLine("啦啦啦啦啦啦啦啦", 0, S);
  l.end = -1;
  l.chars.pop();
  const [row] = inspect({ ...fresh(), lines: [l] }, S);
  expect(row.errors).toContain("Glyph mismatch");
  expect(row.errors).toContain("Missing or invalid cue bounds");
  expect(row.warnings).toContain("Repeated phrase");
});
