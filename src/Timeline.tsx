import { Layers } from "./Layers";
import { convertFileSrc } from "@tauri-apps/api/core";
import { memo, useLayoutEffect, useRef, useState } from "react";
import {
  ZoomIn,
  ZoomOut,
  Lock,
  Unlock,
  Music,
  Film,
  Type,
  Eye,
  EyeOff,
  Undo2,
  Redo2,
  Trash2,
  Scissors,
} from "lucide-react";
import { Filmstrip } from "./Filmstrip";
import {
  validateEnd,
  useStudio,
  clock,
  retime,
  sorted,
  S,
  type Line,
} from "./model";
export const Wave = memo(function Wave({ peaks }: { peaks: number[] }) {
  const max = peaks.reduce((x, y) => Math.max(x, y), 1);
  return (
    <svg
      viewBox="0 0 1000 100"
      preserveAspectRatio="none"
      width="100%"
      height="100%"
    >
      <path
        stroke="currentColor"
        strokeWidth="1.1"
        d={peaks
          .map(
            (n, i) =>
              "M" +
              (i * 1000) / peaks.length +
              " " +
              (50 - (47 * n) / max) +
              "v" +
              (94 * n) / max,
          )
          .join(" ")}
      />
    </svg>
  );
});
export function Timeline({
  t,
  duration,
  seek,
  select,
  selected,
  remove,
  split,
  fail,
}: {
  t: number;
  duration: number;
  seek: (time: number) => void;
  select: (l: Line) => void;
  selected?: Line;
  remove: () => void;
  split: () => void;
  fail: (e: unknown) => void;
}) {
  const { p, edit, undo, redo, past, future } = useStudio(),
    [layers, L] = useState(false),
    [zoom, Z] = useState(1),
    [view, V] = useState([0, 1]),
    tracks = useRef<HTMLDivElement>(null);
  const a = p.assets.find((x) => x.id === p.audio),
    v = p.assets.find((x) => x.id === p.visual);
  useLayoutEffect(() => {
    const el = tracks.current?.parentElement;
    if (!el) return;
    el.scrollLeft = (t / duration) * el.scrollWidth - el.clientWidth / 2;
    V([
      el.scrollLeft / el.scrollWidth,
      (el.scrollLeft + el.clientWidth) / el.scrollWidth,
    ]);
  }, [zoom, layers]);
  const pct = (n: number) => (n / duration) * 100 + "%";
  const step =
    Math.max(0.1, 10 ** Math.floor(Math.log10(duration / S / zoom / 6))) * S;
  const interval = step * Math.ceil(duration / zoom / 12 / step);
  function drag(e: React.PointerEvent, l: Line, mode: string) {
    e.stopPropagation();
    select(l);
    if (p.locked || l.locked) return;
    const width = tracks.current!.clientWidth,
      origin = e.clientX,
      node = e.currentTarget.closest<HTMLElement>(".clip")!;
    function delta(x: number) {
      return Math.round((((x - origin) / width) * duration) / 10000) * 10000;
    }
    document.onpointermove = (ev) => {
      node.style.transform = "translateX(" + (ev.clientX - origin) + "px)";
    };
    document.onpointerup = (ev) => {
      document.onpointermove = document.onpointerup = null;
      node.style.transform = "";
      const dt = delta(ev.clientX);
      if (!dt) {
        seek(l.start);
        return;
      }
      try {
        if (l.chars.some((c) => c.locked))
          throw Error(
            "Unlock manual character timings before moving this lyric",
          );
        const next = retime(
          l,
          l.start + (mode === "end" ? 0 : dt),
          l.end + (mode === "start" ? 0 : dt),
          duration,
        );
        edit({ lines: sorted(p.lines.map((x) => (x.id === l.id ? next : x))) });
      } catch (e) {
        fail(e);
      }
    };
  }
  return (
    <section className="timeline panel">
      <div className="tools">
        <button title="Undo" disabled={!past.length} onClick={undo}>
          <Undo2 />
        </button>
        <button title="Redo" disabled={!future.length} onClick={redo}>
          <Redo2 />
        </button>
        <i />
        {!layers && (
          <>
            <button
              title="Split at playhead"
              disabled={!selected}
              onClick={split}
            >
              <Scissors />
            </button>
            <button title="Delete line" disabled={!selected} onClick={remove}>
              <Trash2 />
            </button>
          </>
        )}
        <button onClick={() => L(!layers)}>
          {layers ? "Main timeline" : "Layers · " + p.layers.length}
        </button>
        {a && (
          <>
            <button
              title="Set master duration in microseconds"
              onClick={() => {
                const value = prompt(
                  "Master end in µs · source " + a.duration,
                  String(duration),
                );
                if (value !== null)
                  try {
                    edit({ masterEnd: validateEnd(p, Number(value)) });
                  } catch (e) {
                    fail(e);
                  }
              }}
            >
              {t} / {duration} µs
            </button>
            <button
              title="Toggle beat at playhead"
              onClick={() =>
                edit({
                  beats: p.beats.includes(t)
                    ? p.beats.filter((b) => b !== t)
                    : [...p.beats, t],
                })
              }
            >
              Beat · {p.beats.length}
            </button>
          </>
        )}
        <span className="grow" />
        <button title="Zoom out" onClick={() => Z(Math.max(1, zoom / 2))}>
          <ZoomOut />
        </button>
        <input
          type="range"
          min="1"
          max="32"
          value={zoom}
          onChange={(e) => Z(+e.target.value)}
        />
        <button title="Zoom in" onClick={() => Z(Math.min(32, zoom * 2))}>
          <ZoomIn />
        </button>
      </div>
      {layers ? (
        <Layers t={t} seek={seek} duration={duration} zoom={zoom} fail={fail} />
      ) : (
        <div className="lanes">
          <div className="labels">
            <div />
            <div>
              <button
                title="Show video"
                onClick={() =>
                  edit({ style: { ...p.style, showVideo: !p.style.showVideo } })
                }
              >
                {p.style.showVideo ? <Eye /> : <EyeOff />}
              </button>
              <Film />
              Video
            </div>
            <div>
              <button
                title="Lock lyrics"
                onClick={() => edit({ locked: !p.locked })}
              >
                {p.locked ? <Lock /> : <Unlock />}
              </button>
              <Type />
              Lyrics
            </div>
            <div>
              <Music />
              Audio
            </div>
          </div>
          <div
            className="scroll"
            onScroll={(e) => {
              const x = e.currentTarget;
              V([
                x.scrollLeft / x.scrollWidth,
                (x.scrollLeft + x.clientWidth) / x.scrollWidth,
              ]);
            }}
          >
            <div
              className="tracks"
              style={{ width: zoom * 100 + "%" }}
              ref={tracks}
              onPointerDown={(e) => {
                const r = tracks.current!.getBoundingClientRect();
                const move = (x: number) =>
                  seek(((x - r.left) / r.width) * duration);
                move(e.clientX);
                document.onpointermove = (ev) => move(ev.clientX);
                document.onpointerup = () => {
                  document.onpointermove = document.onpointerup = null;
                };
              }}
            >
              <div className="ruler">
                {p.beats.map((n) => (
                  <span key={n} style={{ left: pct(n), color: "var(--cyan)" }}>
                    ◆
                  </span>
                ))}
                {Array.from(
                  { length: Math.ceil(duration / interval) },
                  (_, i) => (
                    <span key={i} style={{ left: pct(i * interval) }}>
                      {duration <= S
                        ? ((i * interval) / S).toFixed(1) + "s"
                        : clock(i * interval)}
                    </span>
                  ),
                )}
              </div>
              <div>
                {v && (
                  <div
                    className="film"
                    style={{
                      backgroundImage: 'url("' + convertFileSrc(v.thumb) + '")',
                    }}
                  >
                    {v.kind === "video" && (
                      <Filmstrip
                        source={convertFileSrc(v.src)}
                        duration={duration}
                        zoom={zoom}
                        start={view[0]}
                      />
                    )}
                    <strong style={{ position: "relative" }}>{v.name}</strong>
                  </div>
                )}
              </div>
              <div>
                {p.lines
                  .filter(
                    (l) =>
                      zoom === 1 ||
                      (l.end >= view[0] * duration &&
                        l.start <= (view[0] + 1 / zoom) * duration),
                  )
                  .map((l) => (
                    <div
                      className={
                        "clip " + (selected?.id === l.id ? "chosen" : "")
                      }
                      key={l.id}
                      style={{
                        left: pct(l.start),
                        width: pct(l.end - l.start),
                      }}
                      onPointerDown={(e) => drag(e, l, "move")}
                    >
                      <b onPointerDown={(e) => drag(e, l, "start")} />
                      {l.text}
                      <b onPointerDown={(e) => drag(e, l, "end")} />
                    </div>
                  ))}
              </div>
              <div>
                {a && (
                  <div className="wave" style={{ width: pct(a.duration) }}>
                    <Wave peaks={a.peaks} />
                  </div>
                )}
              </div>
              <aside style={{ left: pct(t) }} />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
