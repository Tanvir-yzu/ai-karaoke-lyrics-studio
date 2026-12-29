import { useMemo, useState } from "react";
import { useStudio, typography, type Line, S } from "./model";
import { Wave } from "./Timeline";
import { worker } from "./services";
import { inspect, suggest, diff, mergeSuggestion, eligible } from "./diagnose";
import type { Run } from "./Inspector";
import { Button as B } from "./components/ui/button";
export function Doctor({
  duration,
  time,
  selected,
  seek,
  choose,
  run,
  open,
  repeat,
  playing,
  play,
  loop,
}: {
  duration: number;
  time: number;
  selected?: Line;
  seek: (t: number) => void;
  choose: (l: Line) => void;
  run: Run;
  open: (s: string) => void;
  repeat: (b: boolean) => void;
  playing: boolean;
  play: () => void;
  loop: boolean;
}) {
  const { p, edit, past, future, undo, redo } = useStudio(),
    [q, Q] = useState(""),
    [issues, I] = useState(false),
    [ids, D] = useState<string[]>([]),
    [changes, C] = useState<{ before: Line; after: Line; detail: string }[]>(
      [],
    ),
    [lang, L] = useState(p.targets[0] || "English"),
    [replace, R] = useState(""),
    [note, N] = useState("");
  const spec = p.style.typography?.[lang] ?? typography;
  function change(value: Partial<typeof typography>) {
    edit({
      style: {
        ...p.style,
        typography: { ...p.style.typography, [lang]: { ...spec, ...value } },
      },
    });
  }
  const report = useMemo(() => inspect(p, duration), [p, duration]);
  const song = p.assets.find((a) => a.id === p.audio);
  const rows = report.filter(
    ({ l, low, errors, warnings }) =>
      (!issues || low || errors.length || warnings.length) &&
      [l.original, l.text, ...Object.values(l.translations)]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const region = rows
    .map((x) => x.l)
    .filter((l) => (ids.length ? ids.includes(l.id) : l === selected))
    .filter((l) => !l.locked && !p.locked);
  const proposals = changes.filter(
    (c) => p.lines.includes(c.before) && !p.locked,
  );
  function preview(lines: Line[]) {
    const items = lines.flatMap((after) => {
      const before = p.lines.find((l) => l.id === after.id);
      if (!before || before.locked || p.locked) return [];
      const detail = diff(before, after);
      return detail ? [{ before, after, detail }] : [];
    });
    C(items);
    N(items.length ? "" : "No eligible changes. Check locks and cue bounds.");
  }
  function apply() {
    edit({
      lines: p.lines.map(
        (l) => proposals.find((x) => x.before === l)?.after || l,
      ),
      corrections: [
        ...(p.corrections || []),
        ...proposals.map((x) => ({
          at: new Date().toISOString(),
          details: x.before.text + " · " + x.detail,
        })),
      ].slice(-200),
    });
    C([]);
  }
  function request(op: "align" | "pinyin") {
    const lines = region.filter((l) => op === "pinyin" || eligible(l));
    if (!lines.length) return N("Select unlocked cues first.");
    if (
      op === "align" &&
      p.language !== "zh" &&
      !confirm("WhisperX may download alignment weights. Continue?")
    )
      return;
    run("Reviewing " + op, async () => {
      const result = await worker<Line[]>(
        op,
        op === "align"
          ? {
              asset: p.audio,
              device: p.alignmentDevice,
              language: p.language,
              vocals: p.vocals,
              lines,
            }
          : { lines, style: "tone" },
      );
      preview(
        lines.map((l) =>
          mergeSuggestion(
            l,
            result.find((r) => r.id === l.id)!,
            op === "pinyin",
          ),
        ),
      );
    });
  }
  return (
    <div className="stack doctor">
      <div className="row">
        <strong>{p.lines.length} cues</strong>
        <small>
          Minimum measured score · red below 55% · grey unknown · warnings are
          heuristic
        </small>
        <div className="grow" />
        <B disabled={!past.length} onClick={undo}>
          Undo
        </B>
        <B disabled={!future.length} onClick={redo}>
          Redo
        </B>
      </div>
      <button
        className="heat"
        aria-label="Seek waveform"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          seek((duration * (e.clientX - r.left)) / r.width);
        }}
      >
        <div
          style={{
            width:
              song && duration
                ? (song.duration / duration) * 100 + "%"
                : "100%",
            height: "100%",
          }}
        >
          <Wave peaks={song?.peaks || []} />
        </div>
        {duration > 0 &&
          report.map(({ l, score, low }) => (
            <i
              key={l.id}
              style={{
                left: (l.start / duration) * 100 + "%",
                width: ((l.end - l.start) / duration) * 100 + "%",
                background:
                  score === undefined
                    ? "var(--muted)"
                    : low
                      ? "var(--error)"
                      : "var(--success)",
              }}
            />
          ))}
        <b style={{ left: (time / (duration || 1)) * 100 + "%" }} />
      </button>
      <div className="row">
        <input
          className="grow"
          placeholder="Search lyrics and translations"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <label>
          <input type="checkbox" checked={issues} onChange={() => I(!issues)} />{" "}
          Issues only
        </label>
        <B onClick={() => D(ids.length ? [] : rows.map((r) => r.l.id))}>
          {ids.length ? "Clear selection" : "Select filtered"}
        </B>
        <B disabled={!selected} onClick={() => open("Edit lyrics")}>
          Edit timing & text
        </B>
        <B
          disabled={!selected || !duration}
          onClick={() => {
            if (selected) {
              choose(selected);
              repeat(!loop);
              if ((!loop && !playing) || (loop && playing)) play();
            }
          }}
        >
          {loop ? "Stop loop" : "Loop cue"}
        </B>
      </div>
      <div className="matrix">
        <table>
          <thead>
            <tr>
              {[
                "Select",
                "Time · s",
                "Diagnosis",
                "Original",
                "Lyrics",
                "Pinyin",
                ...p.targets,
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ l, score, low, errors, warnings }) => (
              <tr key={l.id} className={l === selected ? "chosen" : ""}>
                <td>
                  <input
                    aria-label={"Select " + l.text}
                    type="checkbox"
                    checked={ids.includes(l.id)}
                    onChange={() =>
                      D(
                        ids.includes(l.id)
                          ? ids.filter((id) => id !== l.id)
                          : [...ids, l.id],
                      )
                    }
                  />
                </td>
                <td>
                  <button className="link" onClick={() => choose(l)}>
                    {(l.start / S).toFixed(3)}–{(l.end / S).toFixed(3)}
                  </button>
                </td>
                <td>
                  <button onClick={() => choose(l)}>
                    <strong
                      style={{
                        color:
                          low || errors.length
                            ? "var(--error)"
                            : "var(--muted)",
                      }}
                    >
                      {score === undefined
                        ? "Unscored"
                        : (score * 100).toFixed(1) + "%"}{" "}
                      {errors.join(" · ")}
                    </strong>
                    <small style={{ color: "var(--warning)" }}>
                      {warnings.join(" · ")}
                    </small>
                  </button>
                </td>
                <td dir="auto">{l.original}</td>
                <td>
                  <button dir="auto" onClick={() => choose(l)}>
                    {l.text}
                  </button>
                </td>
                <td>{l.chars.map((c) => c.pinyin).join(" ")}</td>
                {p.targets.map((k) => (
                  <td key={k}>
                    <textarea
                      rows={2}
                      aria-label={k + " " + l.text}
                      dir="auto"
                      disabled={l.locked || p.locked}
                      value={l.translations[k] || ""}
                      onChange={(e) =>
                        edit({
                          lines: p.lines.map((a) =>
                            a === l
                              ? {
                                  ...a,
                                  translations: {
                                    ...a.translations,
                                    [k]: e.target.value,
                                  },
                                }
                              : a,
                          ),
                        })
                      }
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <p>
          {p.lines.length
            ? "No matching cues"
            : "Import audio and lyrics to analyze timing."}
        </p>
      )}
      <div className="row">
        <strong>{region.length} editable</strong>
        <B disabled={!region.length || !song} onClick={() => request("align")}>
          WhisperX preview
        </B>
        <B disabled={!region.length} onClick={() => request("pinyin")}>
          Suggest Pinyin
        </B>
        <B
          disabled={!region.length}
          onClick={() =>
            preview(
              suggest(p.lines, duration).filter((l) =>
                region.some((x) => x.id === l.id),
              ),
            )
          }
        >
          Suggest timing repairs
        </B>
      </div>
      {!!p.targets.length && (
        <div className="row">
          <select value={lang} onChange={(e) => L(e.target.value)}>
            {p.targets.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <input
            placeholder="Replace search term with…"
            value={replace}
            onChange={(e) => R(e.target.value)}
          />
          <B
            disabled={!q || !region.length}
            onClick={() =>
              preview(
                region.map((l) => ({
                  ...l,
                  translations: {
                    ...l.translations,
                    [lang]: (l.translations[lang] || "").split(q).join(replace),
                  },
                })),
              )
            }
          >
            Review replacements
          </B>
        </div>
      )}
      {note && <p>{note}</p>}
      {!!proposals.length && (
        <section className="stack card">
          <strong>Before → after · µs</strong>
          {proposals.map((x) => (
            <div key={x.before.id}>
              {x.before.text} · {x.detail}{" "}
              <button
                className="link"
                onClick={() => C(changes.filter((c) => c !== x))}
              >
                Exclude
              </button>
            </div>
          ))}
          <div className="row">
            <B variant="default" onClick={apply}>
              Apply {proposals.length} reviewed
            </B>
            <B onClick={() => C([])}>Discard</B>
          </div>
        </section>
      )}
      {!!p.targets.length && (
        <details>
          <summary>{lang} typography</summary>
          <div className="row">
            <select
              aria-label="Translation font"
              value={spec.font}
              onChange={(e) => change({ font: e.target.value })}
            >
              {[
                "",
                "Inter",
                "Noto Sans SC",
                "Noto Sans Bengali",
                "Noto Sans Arabic",
              ].map((k) => (
                <option key={k} value={k}>
                  {k || "Project font"}
                </option>
              ))}
            </select>
            {(["scale", "leading"] as const).map((k) => (
              <label key={k}>
                {k} {spec[k]}%{" "}
                <input
                  type="range"
                  min={k === "scale" ? 35 : 55}
                  max={k === "scale" ? 100 : 180}
                  value={spec[k]}
                  onChange={(e) => change({ [k]: +e.target.value })}
                />
              </label>
            ))}
            <select
              aria-label="Translation alignment"
              value={spec.align}
              onChange={(e) =>
                change({ align: e.target.value as typeof spec.align })
              }
            >
              {["left", "center", "right"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </div>
        </details>
      )}
      <details>
        <summary>Correction history</summary>
        {p.corrections?.map((x, i) => (
          <p key={i}>
            {x.at} · {x.details}
          </p>
        ))}
      </details>
    </div>
  );
}
