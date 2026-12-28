import { type Project, type Line, S } from "./model";
const two = (n: number) => String(n).padStart(2, "0");
function stamp(t: number, ext: string) {
  const ms = Math.floor(t / 1000),
    s = Math.floor(ms / 1000),
    min = Math.floor(s / 60);
  const end =
    two(s % 60) +
    (ext === "srt"
      ? "," + String(ms % 1000).padStart(3, "0")
      : "." + two(Math.floor((ms % 1000) / 10)));
  return ext === "lrc"
    ? "[" + two(min) + ":" + end + "]"
    : two(Math.floor(min / 60)) + ":" + two(min % 60) + ":" + end;
}
export function serialize(p: Project, ext: string) {
  if (ext === "json") return JSON.stringify(p.lines, null, 2);
  const ass =
    "[Script Info]\nScriptType: v4.00+\nPlayResX: " +
    p.width +
    "\nPlayResY: " +
    p.height +
    "\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Noto Sans SC,56,&H0080FF50,&H00FFFFFF,&H00000000,&H60000000,0,0,0,0,100,100,0,0,1,2,0,2,30,30,50,1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n";
  return (
    (ext === "ass" ? ass : "") +
    p.lines
      .map((l, i) => {
        const a = stamp(l.start, ext),
          b = stamp(l.end, ext);
        if (ext === "ass")
          return (
            "Dialogue: 0," +
            a +
            "," +
            b +
            ",Default,,0,0,0,," +
            l.chars
              .map(
                (c) =>
                  "{\\kt" +
                  Math.round(((c.start - l.start) * 100) / S) +
                  "\\kf" +
                  Math.round(((c.end - c.start) * 100) / S) +
                  "}" +
                  c.text.replace(/[{}\\]/g, ""),
              )
              .join("")
          );
        if (ext === "srt")
          return (
            i +
            1 +
            "\n" +
            a +
            " --> " +
            b +
            "\n" +
            [
              l.text,
              ...p.targets.map((k) => l.translations[k]).filter(Boolean),
            ].join("\n") +
            "\n"
          );
        return (ext === "lrc" ? a : "") + l.text;
      })
      .join("\n")
  );
}

export function translationLanguages(lines: Line[], targets: string[]) {
  const available = new Set<string>();
  for (const line of lines) {
    for (const [key, value] of Object.entries(line.translations)) {
      if (value.trim()) available.add(key);
    }
  }
  return [...new Set([...targets, ...available])].filter((key) =>
    available.has(key),
  );
}

function csvCell(value: string) {
  // Prevent spreadsheet applications from treating imported lyrics as formulas.
  const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function timedLyrics(lines: Line[], languages: string[], csv = false) {
  const time = (us: number) => stamp(us, "srt").replace(",", ".");
  if (csv) {
    const rows = [
      ["Start", "End", "Main text", ...languages],
      ...lines.map((l) => [
        time(l.start),
        time(l.end),
        l.text,
        ...languages.map((key) => l.translations[key] || ""),
      ]),
    ];
    return (
      "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n")
    );
  }
  return lines
    .map((l) =>
      [
        time(l.start) + " --> " + time(l.end),
        l.text,
        ...languages.map(
          (key) => key + ": " + (l.translations[key]?.trim() || "[missing]"),
        ),
      ].join("\n"),
    )
    .join("\n\n");
}
