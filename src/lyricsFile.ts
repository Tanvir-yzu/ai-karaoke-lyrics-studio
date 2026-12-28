import { manualLine, S, type Line } from "./model";
import { parseLyrics } from "./portable";

export function readLyrics(
  input: string,
  duration: number,
  targets: string[],
  matchExisting: boolean,
): Line[] | null {
  const text = input.replace(/\r\n?/g, "\n").trim();
  if (!text) throw Error("Choose a non-empty lyrics file.");
  if (text.length > 32000000)
    throw Error("Lyrics file exceeds the size limit.");
  if (!duration) throw Error("Upload audio or video first to set the timing.");
  let lines: Line[];
  if (/^\[\s*(?:\{|\])/.test(text)) {
    lines = parseLyrics(JSON.parse(text));
  } else if (/^\d+\n\d+:\d\d:\d\d[,.]/.test(text)) {
    const seconds = (t: string) => {
      const [h, m, s] = t.replace(",", ".").split(":").map(Number);
      return Math.round((h * 3600 + m * 60 + s) * S);
    };
    lines = text.split(/\n\s*\n/).map((block) => {
      const [index, stamp, original, ...translations] = block.split("\n");
      const times = stamp?.match(
        /^(\d+:[0-5]\d:[0-5]\d[,.]\d{3})\s+-->\s+(\d+:[0-5]\d:[0-5]\d[,.]\d{3})\s*$/,
      );
      if (!/^\d+$/.test(index) || !times || !original)
        throw Error("Invalid SRT cue.");
      const l = manualLine(
        [original, ...translations.slice(targets.length)].join(" "),
        seconds(times[1]),
        seconds(times[2]),
      );
      targets.forEach((k, i) => {
        if (translations[i]) l.translations[k] = translations[i];
      });
      return l;
    });
  } else {
    const rows = text
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
    if (rows.length > 30000) throw Error("Too many lines.");
    if (rows.some((x) => /^\[\d+:/.test(x))) {
      const timed = rows
        .filter((x) => !/^\[(ar|al|ti|au|by|re|ve|length):/i.test(x))
        .map((x) => {
          const m = x.match(/^\[(\d+):([0-5]?\d(?:\.\d{1,3})?)\]\s*(.*)$/);
          if (!m) throw Error("Use [mm:ss.xx] followed by lyrics.");
          return { time: Math.round((+m[1] * 60 + +m[2]) * S), text: m[3] };
        });
      lines = timed.flatMap((r, i) =>
        r.text
          ? [manualLine(r.text, r.time, timed[i + 1]?.time ?? duration)]
          : [],
      );
    } else {
      if (matchExisting) return null;
      lines = rows.map((x, i) =>
        manualLine(
          x,
          Math.round((duration * i) / rows.length),
          Math.round((duration * (i + 1)) / rows.length),
        ),
      );
    }
  }
  if (
    !lines.length ||
    lines.some(
      (l, i) => l.end > duration || (i > 0 && l.start < lines[i - 1].start),
    )
  )
    throw Error("Check the lyric order and audio duration.");
  if (new Set(lines.map((l) => l.id)).size !== lines.length)
    throw Error("Duplicate lyric IDs.");
  return parseLyrics(lines);
}
