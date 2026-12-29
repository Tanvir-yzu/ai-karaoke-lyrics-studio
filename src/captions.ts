import type { Line, Style } from "./model";

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const words = new Intl.Segmenter(undefined, { granularity: "word" });
const closing = /^[，。、！？；：,.!?;:।）」』】]/u;

// Keep complete words where possible. Split oversized tokens only between clusters.
export function wrapText(
  text: string,
  limit: number,
  measure: (s: string) => number,
) {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const tokens: string[] = [];
    for (const { segment } of words.segment(paragraph.trim())) {
      if (tokens.length && closing.test(segment))
        tokens[tokens.length - 1] += segment;
      else tokens.push(segment);
    }
    const pieces = tokens.flatMap((token) =>
      measure(token) <= limit
        ? [token]
        : Array.from(graphemes.segment(token), (g) => g.segment),
    );
    const pack = (width: number) => {
      const rows: string[] = [];
      let row = "";
      for (const piece of pieces) {
        if (row.trim() && measure((row + piece).trim()) > width) {
          rows.push(row.trim());
          row = "";
        }
        row += piece;
      }
      if (row.trim()) rows.push(row.trim());
      return rows;
    };
    let best = pack(limit);
    if (best.length > 1) {
      let lo = 0,
        hi = limit;
      for (let i = 0; i < 7; i++) {
        const mid = (lo + hi) / 2;
        const rows = pack(mid);
        if (rows.length > best.length) lo = mid;
        else {
          best = rows;
          hi = mid;
        }
      }
    }
    lines.push(...best);
  }
  return lines;
}

export function lyricRows(
  chars: Line["chars"],
  widths: number[],
  limit: number,
) {
  const rows: { start: number; end: number; width: number }[] = [];
  let remaining = widths.reduce((a, b) => a + b, 0);
  for (let start = 0; start < chars.length;) {
    const count = Math.max(1, Math.ceil(remaining / limit - 1e-8));
    const target = remaining / count;
    const minimum = remaining - (count - 1) * limit;
    let width = 0,
      best = Infinity,
      end = start + 1,
      chosen = widths[start];
    for (let j = start; j < chars.length; j++) {
      width += widths[j];
      if (width > limit) break;
      const next = chars[j + 1];
      const penalty = !next
        ? 0
        : closing.test(next.text)
          ? limit * 3
          : closing.test(chars[j].text) || /\s/u.test(chars[j].text)
            ? 0
            : chars[j].wordId && chars[j].wordId === next.wordId
              ? limit * 0.14
              : limit * 0.055;
      const cost =
        Math.abs(width - target) +
        penalty +
        (width < minimum - 0.001 ? limit * 2 : 0);
      if (cost < best) {
        best = cost;
        end = j + 1;
        chosen = width;
      }
    }
    rows.push({ start, end, width: chosen });
    remaining -= chosen;
    start = end;
  }
  return rows;
}

type Subtitle = { key: string; size: number; rows: string[] };
let subtitles = new WeakMap<Line, Subtitle>();
export function subtitleFor(
  line: Line,
  family: string,
  available: number,
  vh: number,
  u: number,
  ctx: CanvasRenderingContext2D,
  font: (size: number, bold?: boolean) => void,
) {
  const key = JSON.stringify([family, available, vh, u]);
  const hit = subtitles.get(line);
  if (hit?.key === key) return hit;
  let size = 40 * u;
  const measure = (str: string) => ctx.measureText(str).width;
  font(size, true);
  let rows = wrapText(line.text, available, measure);
  while (rows.length * size * 1.32 > vh * 0.48 && size > u) {
    size *= 0.9;
    font(size, true);
    rows = wrapText(line.text, available, measure);
  }
  const result = { key, size, rows };
  if (document.fonts.status === "loaded") subtitles.set(line, result);
  return result;
}

type Layout = ReturnType<typeof fit>;
let cache = new WeakMap<Line, { key: string; layout: Layout }>();
if (typeof document !== "undefined")
  document.fonts?.addEventListener("loadingdone", () => {
    cache = new WeakMap();
    subtitles = new WeakMap();
  });

export function layoutFor(
  line: Line,
  s: Style,
  targets: string[],
  width: number,
  height: number,
  u: number,
  ctx: CanvasRenderingContext2D,
  font: (size: number, bold?: boolean) => void,
) {
  const key = JSON.stringify([
    width,
    height,
    u,
    s.size,
    s.font,
    s.spacing,
    s.pinyin,
    s.translations,
    s.typography,
    targets,
  ]);
  const hit = cache.get(line);
  if (hit?.key === key) return hit.layout;
  font(100, true);
  const han = line.chars.map((c) => ctx.measureText(c.text).width / 100);
  font(46);
  const widths = line.chars.map(
    (c, i) =>
      Math.max(
        han[i],
        s.pinyin ? ctx.measureText(c.pinyin).width / 100 : 0,
        0.52,
      ) +
      s.spacing / s.size,
  );
  font(61);
  const layout = fit(line, widths, s, targets, width, height, u, (str, key) => {
    const spec = s.typography?.[key];
    font(spec?.scale ?? 61);
    if (spec?.font)
      ctx.font =
        spec.scale +
        'px "' +
        spec.font +
        '", "Noto Sans Bengali","Noto Sans Arabic",sans-serif';
    return ctx.measureText(str).width / 100;
  });
  if (typeof document === "undefined" || document.fonts.status === "loaded")
    cache.set(line, { key, layout });
  return layout;
}

function fit(
  line: Line,
  widths: number[],
  s: Style,
  targets: string[],
  width: number,
  height: number,
  u: number,
  measure: (s: string, key: string) => number,
) {
  const translations = s.translations
    ? targets.filter((k) => line.translations[k])
    : [];
  const pitch = s.pinyin ? 2.13 : 1.42;
  const at = (size: number) => {
    const limit = width / size;
    const rows = lyricRows(line.chars, widths, limit);
    const tr = translations.flatMap((key) =>
      wrapText(line.translations[key], limit, (str) => measure(str, key)).map(
        (text) => ({
          key,
          text,
        }),
      ),
    );
    let block = rows.length * pitch;
    const positioned = tr.map((row) => {
      const spec = s.typography?.[row.key],
        step = Math.max(spec?.leading ?? 91, (spec?.scale ?? 61) * 1.15) / 100;
      const y = block + step / 2;
      block += step;
      return { ...row, y };
    });
    return { rows, tr: positioned, widths, pitch, size, block };
  };
  let max = s.size * u;
  for (const w of widths) max = Math.min(max, width / w);
  const single = width / widths.reduce((a, b) => a + b, 0);
  if (single > max * 0.84) max = Math.min(max, single * 0.999);
  let layout = at(max);
  if (layout.block * max <= height) return layout;
  let lo = 0,
    hi = max;
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) / 2;
    const test = at(mid);
    if (test.block * mid <= height) {
      lo = mid;
      layout = test;
    } else hi = mid;
  }
  return lo ? layout : at(Math.min(hi, height / Math.max(1, layout.block)));
}
