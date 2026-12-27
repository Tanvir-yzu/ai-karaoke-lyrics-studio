import { type Line, retime, sorted } from "./model";
export function offsetLines(
  lines: Line[],
  dt: number,
  duration: number,
  only?: string,
) {
  return sorted(
    lines.map((l) => {
      if (only && only !== l.id) return l;
      if (l.locked || l.chars.some((c) => c.locked))
        throw Error("Unlock corrections before shifting timing.");
      return retime(l, l.start + dt, l.end + dt, duration);
    }),
  );
}
export function wordTime(l: Line, id: string, start: number, end: number) {
  const word = l.words.find((w) => w.id === id);
  if (
    !word ||
    start < l.start ||
    end <= start ||
    end > l.end ||
    word.end <= word.start
  )
    throw Error("Invalid word bounds");
  const scale = (n: number) =>
    Math.round(
      start +
        (end - start) *
          Math.min(1, Math.max(0, (n - word.start) / (word.end - word.start))),
    );
  const chars = l.chars.map((c) => {
    if (c.wordId !== id) return c;
    if (c.locked && c.source !== "manual") throw Error("Unlock the word first");
    const a = scale(c.start),
      b = scale(c.end);
    if (a >= b) throw Error("Word is too short");
    return {
      ...c,
      start: a,
      end: b,
      locked: true,
      source: "manual",
      confidence: undefined,
    };
  });
  return {
    ...l,
    chars,
    words: l.words.map((w) =>
      w === word ? { ...w, start, end, source: "manual" } : w,
    ),
  };
}
export function resetTiming(l: Line) {
  if (l.locked) throw Error("Unlock the line first");
  const chars = l.chars.slice();
  for (let i = 0; i < chars.length;) {
    if (chars[i].locked) {
      i++;
      continue;
    }
    const first = i;
    while (i < chars.length && !chars[i].locked) i++;
    const a = first ? chars[first - 1].end : l.start,
      b = i < chars.length ? chars[i].start : l.end;
    if (b - a < i - first)
      throw Error("Insufficient time between locked characters");
    const time = (j: number) =>
      a + Math.round(((j - first) * (b - a)) / (i - first));
    for (let j = first; j < i; j++)
      chars[j] = {
        ...chars[j],
        start: time(j),
        end: time(j + 1),
        source: "estimated",
        confidence: undefined,
      };
  }
  return { ...l, chars };
}
