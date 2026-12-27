import { Wave } from "./Timeline";
import { offsetLines, resetTiming, wordTime } from "./timing";
import { useState } from "react";
import {
  useStudio,
  S,
  retime,
  manualLine,
  sorted,
  type Line,
  type Glyph,
} from "./model";
import { Button as B } from "./components/ui/button";
import { Lock, Unlock, Play, Check } from "lucide-react";
import { worker } from "./services";
export function replaceLine(
  l: Line,
  text: string,
  start: number,
  end: number,
): Line {
  const next = manualLine(text, start, end);
  return {
    ...next,
    id: l.id,
    original: l.original,
    translations: l.translations,
    chars: next.chars.map((c) => ({ ...c, lineId: l.id })),
  };
}
export function splitLine(l: Line, time: number) {
  const i = l.chars.findIndex((c) => c.start >= time);
  if (
    i <= 0 ||
    time <= l.start ||
    time >= l.end ||
    l.locked ||
    l.chars.some((c) => c.locked)
  )
    throw Error(
      "Choose an interior character boundary and unlock timing first.",
    );
  const cut = l.chars[i].start;
  return [l.chars.slice(0, i), l.chars.slice(i)].map((part, j) => {
    const text = part.map((c) => c.text).join("");
    const r = manualLine(text, j ? cut : l.start, j ? l.end : cut);
    return {
      ...r,
      original: l.original,
      chars: part.map((c) => ({
        ...c,
        lineId: r.id,
        end: Math.min(c.end, r.end),
      })),
      words: l.words.filter((w) => part.some((c) => c.wordId === w.id)),
    };
  });
}
export function Editor({
  line,
  t,
  duration,
  seek,
  close,
  fail,
  play,
  speed,
  rate,
  loop,
  repeat,
}: {
  rate: number;
  speed: (v: number) => void;
  loop: boolean;
  repeat: (v: boolean) => void;
  line?: Line;
  t: number;
  duration: number;
  seek: (n: number) => void;
  close: () => void;
  fail: (e: unknown) => void;
  play: () => void;
}) {
  const { p, edit } = useStudio();
  const [l, L] = useState<Line>(
    () =>
      line || {
        ...manualLine(
          "…",
          Math.min(t, duration - 10000),
          Math.min(duration, t + 4 * S),
        ),
        text: "",
        chars: [],
      },
  );
  const [text, T] = useState(l.text),
    [start, A] = useState(l.start / S),
    [end, E] = useState(l.end / S);
  const [delta, Delta] = useState(0),
    [global, Global] = useState(false);
  const peaks = p.assets.find((a) => a.id === p.audio)?.peaks || [];
  const slice = peaks.slice(
    Math.floor((l.start / duration) * peaks.length),
    Math.ceil((l.end / duration) * peaks.length),
  );
  const [idx, I] = useState(0);
  const patch = (c: Glyph, v: Partial<Glyph>) =>
    L({
      ...l,
      chars: l.chars.map((x) => (x.id === c.id ? { ...x, ...v } : x)),
    });
  async function save() {
    try {
      if (p.locked || (line?.locked && l.locked))
        throw Error("Unlock lyrics before editing");
      const a = Math.round(start * S),
        b = Math.round(end * S);
      if (a < 0 || b > duration || b - a < 10000 || !text.trim())
        throw Error("Check lyrics and bounds");
      let next = l;
      if (text.trim() !== l.text || !l.chars.length) {
        if (l.chars.some((c) => c.locked || c.pyLocked))
          throw Error("Unlock character corrections before replacing text");
        next = replaceLine(l, text, a, b);
        if (!line) next.original = next.text;
        next.locked = l.locked;
        const [generated] = await worker<Line[]>("pinyin", {
          lines: [next],
          style: "tone",
        });
        next = generated;
      } else if (l.start !== a || l.end !== b) next = retime(l, a, b, duration);
      if (next.chars.some((c) => c.start < a || c.end > b || c.end <= c.start))
        throw Error("Each character must fit inside its line");
      const lines = sorted([...p.lines.filter((x) => x.id !== l.id), next]);
      edit({
        lines: delta
          ? offsetLines(
              lines,
              Math.round(delta * 1000),
              duration,
              global ? undefined : l.id,
            )
          : lines,
      });
      close();
    } catch (e) {
      fail(e);
    }
  }
  return (
    <div className="stack">
      <div className="row">
        <B onClick={play}>
          <Play />
          {(t / S).toFixed(3)} s
        </B>
        <B onClick={() => L({ ...l, locked: !l.locked })}>
          {l.locked ? <Lock /> : <Unlock />}Line
        </B>
        <span className="grow" />
        <B variant="default" onClick={save}>
          <Check />
          Apply edits
        </B>
      </div>
      <label>
        Lyrics
        <input autoFocus value={text} onChange={(e) => T(e.target.value)} />
      </label>
      {line && <small>Original · {line.original}</small>}
      <div className="row">
        {[start, end].map((n, i) => (
          <label key={i}>
            {i ? "End" : "Start"} in seconds
            <input
              type="number"
              step=".01"
              value={n}
              onChange={(e) => (i ? E : A)(+e.target.value)}
            />
            <B onClick={() => (i ? E : A)(t / S)}>Use playhead</B>
          </label>
        ))}
      </div>
      {p.targets.map((k) => (
        <label key={k}>
          {k}
          <input
            value={l.translations[k] || ""}
            onChange={(e) =>
              L({
                ...l,
                translations: { ...l.translations, [k]: e.target.value },
              })
            }
          />
        </label>
      ))}
      {l.chars.length > 0 && text === l.text && (
        <>
          <div className="row">
            <B onClick={() => seek(t - S / p.fps)}>− frame</B>
            <B onClick={() => seek(t + S / p.fps)}>+ frame</B>
            <select value={rate} onChange={(e) => speed(+e.target.value)}>
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((x) => (
                <option value={x} key={x}>
                  {x}×
                </option>
              ))}
            </select>
            <label className="row">
              <input
                type="checkbox"
                checked={loop}
                onChange={() => repeat(!loop)}
              />
              Loop line
            </label>
          </div>
          <div
            style={{
              position: "relative",
              height: 74,
              background: "#102829",
              color: "#59d692",
              cursor: "crosshair",
            }}
            onPointerDown={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              seek(
                l.start + ((l.end - l.start) * (e.clientX - r.left)) / r.width,
              );
            }}
          >
            <Wave peaks={slice} />
            {l.chars.map((c, j) => (
              <button
                key={c.id}
                title={"Drag start · " + c.text}
                style={{
                  position: "absolute",
                  left: (100 * (c.start - l.start)) / (l.end - l.start) + "%",
                  top: 0,
                  bottom: 0,
                  borderLeft: "2px solid " + (c.locked ? "#cc99ff" : "#fff9"),
                  color: "white",
                  cursor: "ew-resize",
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const r =
                    e.currentTarget.parentElement!.getBoundingClientRect();
                  document.onpointermove = (ev) => {
                    const n = Math.round(
                      l.start +
                        ((ev.clientX - r.left) * (l.end - l.start)) / r.width,
                    );
                    if (n >= l.start && n < c.end)
                      L({
                        ...l,
                        chars: l.chars.map((x, k) =>
                          k === j
                            ? {
                                ...x,
                                start: n,
                                locked: true,
                                source: "manual",
                                confidence: undefined,
                              }
                            : x,
                        ),
                      });
                  };
                  document.onpointerup = () => {
                    document.onpointerup = document.onpointermove = null;
                  };
                }}
              >
                {c.text}
              </button>
            ))}
            {t >= l.start && t < l.end && (
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  width: 2,
                  left: (100 * (t - l.start)) / (l.end - l.start) + "%",
                  background: "#ffb52b",
                  pointerEvents: "none",
                }}
              />
            )}
          </div>
          <div className="row">
            <label>
              Timing offset in ms
              <input
                type="number"
                value={delta}
                onChange={(e) => Delta(+e.target.value)}
              />
            </label>
            <label className="row">
              <input
                type="checkbox"
                checked={global}
                onChange={() => Global(!global)}
              />
              All lines
            </label>
            <B
              onClick={() => {
                try {
                  L(resetTiming(l));
                } catch (e) {
                  fail(e);
                }
              }}
            >
              Estimate unlocked
            </B>
          </div>
          {l.words.length > 0 && (
            <details>
              <summary>Edit word boundaries</summary>
              {l.words.map((w) => (
                <div key={w.id} className="row">
                  <button className="grow" onClick={() => seek(w.start)}>
                    {w.text}
                  </button>
                  {(["start", "end"] as const).map((k) => (
                    <label key={k}>
                      {k}
                      <input
                        type="number"
                        step=".01"
                        defaultValue={w[k] / S}
                        onBlur={(e) => {
                          const n = Math.round(+e.target.value * S);
                          if (n === w[k]) return;
                          try {
                            L(
                              wordTime(
                                l,
                                w.id,
                                k === "start" ? n : w.start,
                                k === "end" ? n : w.end,
                              ),
                            );
                          } catch (err) {
                            e.target.value = String(w[k] / S);
                            fail(err);
                          }
                        }}
                      />
                    </label>
                  ))}
                </div>
              ))}
            </details>
          )}
          <h3>Character timing</h3>
          <small>
            Times in seconds. Editing time or pronunciation locks that
            correction. Tap during playback to set successive starts.
          </small>
          <div className="row">
            <B
              disabled={idx >= l.chars.length}
              onClick={() => {
                const c = l.chars[idx];
                if (
                  t < l.start ||
                  t >= l.end ||
                  (idx && t <= l.chars[idx - 1].start)
                )
                  return fail("Tap inside the line in increasing order");
                L({
                  ...l,
                  chars: l.chars.map((x, j) =>
                    j === idx
                      ? {
                          ...c,
                          start: t,
                          end: l.end,
                          locked: true,
                          source: "manual",
                          confidence: undefined,
                        }
                      : j === idx - 1
                        ? { ...x, end: t }
                        : x,
                  ),
                });
                I(idx + 1);
              }}
            >
              Tap · {l.chars[idx]?.text}
            </B>
            <B onClick={() => I(0)}>Restart taps</B>
            <B
              onClick={() =>
                L({
                  ...l,
                  chars: l.chars.map((c) => ({
                    ...c,
                    locked: false,
                    pyLocked: false,
                  })),
                })
              }
            >
              Unlock all
            </B>
          </div>
          {l.chars.map((c) => (
            <div className="timing" key={c.id}>
              <button onClick={() => seek(c.start)}>{c.text}</button>
              <input
                aria-label="Pinyin"
                value={c.pinyin}
                onChange={(e) =>
                  patch(c, { pinyin: e.target.value, pyLocked: true })
                }
              />
              {(["start", "end"] as const).map((k) => (
                <input
                  key={k}
                  aria-label={k}
                  type="number"
                  step=".01"
                  value={c[k] / S}
                  onChange={(e) =>
                    patch(c, {
                      [k]: Math.round(+e.target.value * S),
                      source: "manual",
                      locked: true,
                      confidence: undefined,
                    })
                  }
                />
              ))}
              <small className={c.source}>
                {c.source} {c.confidence?.toFixed(2)}
              </small>
              <button onClick={() => patch(c, { locked: !c.locked })}>
                {c.locked ? <Lock /> : <Unlock />}
              </button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
export function Bulk({
  close,
  fail,
  duration,
}: {
  close: () => void;
  fail: (e: unknown) => void;
  duration: number;
}) {
  const { p, edit } = useStudio(),
    [text, T] = useState(""),
    [report, R] = useState("");
  async function apply() {
    try {
      if (p.locked || !text.trim()) throw Error("Unlock lyrics and enter text");
      if (/^\[\d+:/.test(text.trim())) {
        const rows = text
          .trim()
          .split(/\r?\n/)
          .map((x) => {
            const m = x.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.+)$/);
            if (!m) throw Error("Use [mm:ss.xx] followed by text");
            return { time: Math.round((+m[1] * 60 + +m[2]) * S), text: m[3] };
          });
        if (p.lines.some((l) => l.locked || l.chars.some((c) => c.locked)))
          throw Error("Unlock timing before replacing lyrics");
        if (rows.some((r) => r.time >= duration))
          throw Error("LRC exceeds duration");
        edit({
          lines: rows.map((r, i) =>
            manualLine(r.text, r.time, rows[i + 1]?.time ?? duration),
          ),
        });
        close();
      } else {
        const r = await worker<{ lines: Line[]; unmatched: string[] }>(
          "match",
          { text, lines: p.lines },
        );
        edit({ lines: r.lines });
        if (r.unmatched.length)
          R("Unmatched or locked · " + r.unmatched.join(" / "));
        else close();
      }
    } catch (e) {
      fail(e);
    }
  }
  return (
    <div className="stack">
      <p>
        Paste plain text to match existing transcription in order, or timed LRC
        to replace the track. Character subdivisions are estimates until
        aligned.
      </p>
      <input
        type="file"
        accept=".txt,.lrc"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) T(await f.text());
        }}
      />
      <textarea rows={12} value={text} onChange={(e) => T(e.target.value)} />
      <B onClick={apply}>Apply lyrics</B>
      <p>{report}</p>
    </div>
  );
}
