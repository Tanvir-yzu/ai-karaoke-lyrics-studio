import { S, type Line, type Project, type Span } from "./model";
import { resetTiming } from "./timing";
export function minimum(l: Line) {
  const scores = [
    ...l.words.map((w) => w.probability),
    ...l.chars.map((c) => c.confidence),
  ].filter((v): v is number => typeof v === "number" && v >= 0 && v <= 1);
  return scores.length ? Math.min(...scores) : undefined;
}
function valid(s: Span) {
  return (
    Number.isSafeInteger(s.start) &&
    Number.isSafeInteger(s.end) &&
    s.start >= 0 &&
    s.end > s.start
  );
}
function broken(parts: Span[], l: Line) {
  return parts.some(
    (c, i) =>
      !valid(c) ||
      c.start < l.start ||
      c.end > l.end ||
      (i > 0 && parts[i - 1].end > c.start),
  );
}
const norm = (s: string) => s.normalize().replace(/\s/gu, "");
export function inspect(p: Project, duration: number) {
  const { style: s, width, height } = p,
    u = Math.min(width, height) / 1080;
  const ctx =
    typeof document === "undefined"
      ? null
      : document.createElement("canvas").getContext("2d");
  if (ctx) ctx.font = "700 " + s.size * u + 'px "' + s.font + '"';
  let lastEnd = 0;
  return p.lines.map((l, i) => {
    const errors: string[] = [],
      warnings: string[] = [],
      score = minimum(l);
    if (!valid(l) || (duration > 0 && l.end > duration))
      errors.push("Missing or invalid cue bounds");
    if (l.start < lastEnd) errors.push("Overlap");
    if (valid(l)) lastEnd = Math.max(lastEnd, l.end);
    if (
      !l.text.trim() ||
      l.chars.map((c) => c.text).join("") !== l.text ||
      l.chars.some((c) => c.lineId !== l.id)
    )
      errors.push("Glyph mismatch");
    if (broken(l.chars, l)) errors.push("Invalid glyph timing");
    if (
      l.words.length &&
      (broken(l.words, l) ||
        norm(l.words.map((w) => w.text).join("")) !== norm(l.text))
    )
      errors.push("Word mismatch");
    if (l.end - l.start < 250000 || l.end - l.start > 12 * S)
      warnings.push("Unusual duration");
    if (
      /(.{2,24})\1{3}/u.test(l.text) ||
      (i >= 2 &&
        l.text === p.lines[i - 1].text &&
        l.text === p.lines[i - 2].text)
    )
      warnings.push("Repeated phrase");
    if (
      s.pinyin &&
      l.chars.some((c) => /\p{Script=Han}/u.test(c.text) && !c.pinyin.trim())
    )
      warnings.push("Missing Pinyin");
    for (const k of p.targets)
      if (!l.translations[k]?.trim()) warnings.push("Missing " + k);
    if (
      ctx &&
      s.subtitles &&
      ctx.measureText(l.text).width > width - 4 * s.margin * u
    )
      warnings.push("Subtitle may wrap or shrink");
    return {
      l,
      errors,
      warnings,
      score,
      low: score !== undefined && score < 0.55,
    };
  });
}
export function eligible(l: Line) {
  return (
    !l.locked &&
    valid(l) &&
    l.chars.length > 0 &&
    !l.chars.some((c) => c.locked || c.source === "manual")
  );
}
export function suggest(lines: Line[], duration: number) {
  return lines.flatMap((l, i) => {
    if (!eligible(l)) return [];
    const end = Math.min(duration, lines[i + 1]?.start ?? duration, l.end);
    if (
      end <= l.start ||
      (!broken(l.chars, l) && end === l.end) ||
      l.words.some((w) => w.end > end)
    )
      return [];
    try {
      return [resetTiming({ ...l, end })];
    } catch {
      return [];
    }
  });
}
export function diff(a: Line, b: Line) {
  const rows: string[] = [];
  if (a.end !== b.end) rows.push("End " + a.end + " → " + b.end);
  a.chars.forEach((c, i) => {
    const d = b.chars[i];
    if (d && (c.start !== d.start || c.end !== d.end || c.pinyin !== d.pinyin))
      rows.push(
        c.text +
          " " +
          c.start +
          "–" +
          c.end +
          " " +
          c.pinyin +
          " → " +
          d.start +
          "–" +
          d.end +
          " " +
          d.pinyin,
      );
  });
  for (const k of Object.keys(b.translations))
    if (a.translations[k] !== b.translations[k])
      rows.push(
        k + " " + (a.translations[k] || "∅") + " → " + b.translations[k],
      );
  return rows.join(" · ");
}
export function mergeSuggestion(l: Line, result: Line, pronunciation: boolean) {
  if (
    l.locked ||
    l.id !== result.id ||
    l.chars.length !== result.chars.length ||
    l.chars.some((c, i) => c.id !== result.chars[i].id)
  )
    throw Error("Source changed");
  const chars = l.chars.map((c, i) => {
    const d = result.chars[i];
    return pronunciation
      ? c.pyLocked
        ? c
        : { ...c, pinyin: d.pinyin }
      : c.locked || c.source === "manual"
        ? c
        : {
            ...c,
            start: d.start,
            end: d.end,
            confidence: d.confidence,
            source: d.source,
          };
  });
  if (!pronunciation && broken(chars, l))
    throw Error("Alignment conflicts with existing boundaries");
  return { ...l, chars };
}
