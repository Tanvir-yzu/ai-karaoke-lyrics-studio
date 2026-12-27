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

export function shiftGlyph(l: Line, index: number, delta: number) {
  const c = l.chars[index];
  if (l.locked || !c || c.locked) throw Error("Unlock before shifting");
  const start = c.start + delta,
    end = c.end + delta;
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    end <= start ||
    start < l.start ||
    end > l.end
  )
    throw Error("Shift must fit inside the line");
  const chars = l.chars.slice();
  const prev = chars[index - 1],
    next = chars[index + 1];
  const manual = { locked: true, source: "manual", confidence: undefined };
  if (prev && prev.end > start) {
    if (prev.locked || prev.start >= start)
      throw Error("Shift would overwrite the previous character");
    chars[index - 1] = { ...prev, end: start, ...manual };
  }
  if (next && next.start < end) {
    if (next.locked || next.end <= end)
      throw Error("Shift would overwrite the next character");
    chars[index + 1] = { ...next, start: end, ...manual };
  }
  chars[index] = { ...c, start, end, ...manual };
  return { ...l, chars };
}
export function region(l: Line, first: number, last: number) {
  const chars = l.chars.slice(first, last + 1);
  if (
    l.locked ||
    first < 0 ||
    last >= l.chars.length ||
    !chars.length ||
    chars.some((c) => c.locked)
  )
    throw Error("Select consecutive unlocked characters");
  const start = first ? l.chars[first - 1].end : l.start;
  const end = l.chars[last + 1]?.start ?? l.end;
  if (end - start < 100000) throw Error("Select at least 100 ms of audio");
  return {
    ...l,
    start,
    end,
    chars,
    text: chars.map((c) => c.text).join(""),
    words: [],
  };
}
export function mergeRegion(l: Line, selected: Line, aligned: Line) {
  const matches = new Map(aligned.chars.map((c) => [c.id, c]));
  const ids = new Set(selected.chars.map((c) => c.id));
  if (aligned.id !== l.id || aligned.chars.length !== ids.size)
    throw Error("Alignment mismatch");
  const chars = l.chars.map((c) => {
    if (!ids.has(c.id) || c.locked) return c;
    const a = matches.get(c.id);
    if (
      !a ||
      a.text !== c.text ||
      a.start < selected.start ||
      a.end > selected.end ||
      a.end <= a.start
    )
      throw Error("Check region bounds");
    return {
      ...c,
      start: a.start,
      end: a.end,
      source: a.source,
      confidence: a.confidence,
    };
  });
  return { ...l, chars };
}
