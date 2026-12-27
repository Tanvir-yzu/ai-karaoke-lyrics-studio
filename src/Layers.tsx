import { useState } from "react";
import { S, uid, active, useStudio, type Layer, type Project } from "./model";
import { Button as B } from "./components/ui/button";
export const isAudio = (l: Layer) =>
  ["audio", "vocals", "instrumental"].includes(l.kind);
export function mix(p: Project) {
  const all = p.layers.filter(isAudio);
  return all.map((l) => ({
    asset: l.asset,
    kind: l.kind,
    start: l.start,
    end: l.end,
    offset: l.offset,
    volume:
      !l.visible || l.mute || (!l.solo && all.some((x) => x.solo))
        ? 0
        : l.volume,
  }));
}
export function splitClip(l: Layer, t: number) {
  if (l.locked || !Number.isSafeInteger(t) || t <= l.start || t >= l.end)
    throw Error("Choose a point inside an unlocked clip.");
  return [
    { ...l, end: t },
    { ...l, id: uid(), start: t, offset: l.offset + t - l.start },
  ];
}
export function moveClip(
  l: Layer,
  a: number,
  b: number,
  duration: number,
  trim = false,
) {
  const offset = l.offset + (trim ? a - l.start : 0);
  if (
    l.locked ||
    offset < 0 ||
    a < 0 ||
    b > duration ||
    b <= a ||
    ![a, b].every(Number.isSafeInteger)
  )
    throw Error("Clip exceeds source or project bounds.");
  return { ...l, start: a, end: b, offset };
}
export function Layers({
  t,
  duration,
  seek,
  zoom,
  fail,
}: {
  t: number;
  duration: number;
  seek: (n: number) => void;
  zoom: number;
  fail: (e: unknown) => void;
}) {
  const { p, edit } = useStudio(),
    [selected, D] = useState(""),
    [snap, N] = useState(true),
    [ripple, R] = useState(false);
  const list = p.layers,
    clip = list.find((x) => x.id === selected),
    index = list.findIndex((x) => x.id === selected);
  const commit = (layers: Layer[]) => {
    if (layers.length > 128) return fail("Limit of 128 clips");
    edit({ layers });
  };
  const change = (l: Layer, v: Partial<Layer>) =>
    commit(list.map((x) => (x.id === l.id ? { ...x, ...v } : x)));
  function add(value: string) {
    if (!p.audio) return fail("Import a soundtrack first");
    const [kind, asset = ""] = value.split(":") as [Layer["kind"], string];
    const start = t >= duration ? 0 : t;
    const text = kind === "text" ? prompt("Overlay text") : "";
    if (kind === "text" && !text) return;
    const layer: Layer = {
      kind,
      asset,
      id: uid(),
      start,
      end: duration,
      offset: 0,
      text: text || "",
      x: 50,
      y: 20,
      scale: kind === "image" ? 25 : 100,
      volume: 100,
      mute: false,
      solo: false,
      visible: true,
      locked: false,
      height: 42,
    };
    D(layer.id);
    commit([...list, layer]);
  }
  function reorder(delta: number) {
    if (
      !clip ||
      clip.locked ||
      !list[index + delta] ||
      list[index + delta].locked
    )
      return;
    const next = list.slice();
    next.splice(index, 1);
    next.splice(index + delta, 0, clip);
    commit(next);
  }
  function drag(e: React.PointerEvent, l: Layer) {
    e.stopPropagation();
    D(l.id);
    if (l.locked) return;
    const node = e.currentTarget as HTMLElement,
      rect = node.getBoundingClientRect(),
      width = node.parentElement!.clientWidth,
      x = e.clientX;
    const left = x - rect.left < 8,
      right = rect.right - x < 8;
    document.onpointermove = (ev) =>
      (node.style.transform = "translateX(" + (ev.clientX - x) + "px)");
    document.onpointerup = (ev) => {
      document.onpointermove = document.onpointerup = null;
      node.style.transform = "";
      const step = snap ? 10000 : 1,
        delta = Math.round(((ev.clientX - x) * duration) / width / step) * step;
      if (!delta) {
        seek(l.start);
        return;
      }
      try {
        change(
          l,
          moveClip(
            l,
            l.start + (right ? 0 : delta),
            l.end + (left ? 0 : delta),
            duration,
            left,
          ),
        );
      } catch (err) {
        fail(err);
      }
    };
  }
  return (
    <div className="layerEditor">
      <div className="row layerBar">
        <select value="" onChange={(e) => add(e.target.value)}>
          <option value="" disabled>
            + Add clip
          </option>
          <option value="text">Text overlay</option>
          {p.assets.flatMap((a) =>
            [
              ...(a.video ? ["background", a.kind] : []),
              ...(a.audio ? ["audio"] : []),
              ...(a.stems ? ["vocals", "instrumental"] : []),
            ].map((kind) => (
              <option key={kind + a.id} value={kind + ":" + a.id}>
                {kind} · {a.name}
              </option>
            )),
          )}
        </select>
        <label>
          <input type="checkbox" checked={snap} onChange={() => N(!snap)} />{" "}
          Snap
        </label>
        <label>
          <input type="checkbox" checked={ripple} onChange={() => R(!ripple)} />{" "}
          Ripple delete
        </label>
        <small>
          Adding audio clips replaces the base mix. Add the original clip to
          layer it.
        </small>
      </div>
      {clip && (
        <div className="row layerBar">
          <B onClick={() => change(clip, { locked: !clip.locked })}>
            {clip.locked ? "Unlock" : "Lock"}
          </B>
          <fieldset disabled={clip.locked} className="row">
            <button onClick={() => change(clip, { visible: !clip.visible })}>
              {clip.visible ? "Hide" : "Show"}
            </button>
            <button
              title="Earlier layer"
              disabled={index === 0}
              onClick={() => reorder(-1)}
            >
              ↑
            </button>
            <button
              title="Later layer"
              disabled={index === list.length - 1}
              onClick={() => reorder(1)}
            >
              ↓
            </button>
            <button
              onClick={() => {
                try {
                  commit(
                    list.flatMap((l) => (l === clip ? splitClip(l, t) : l)),
                  );
                } catch (e) {
                  fail(e);
                }
              }}
            >
              Split
            </button>
            <button
              onClick={() => {
                const next = { ...clip, id: uid() };
                D(next.id);
                commit([...list, next]);
              }}
            >
              Duplicate
            </button>
            <button
              onClick={() =>
                commit(
                  list
                    .filter((l) => l !== clip)
                    .map((l) =>
                      ripple && !l.locked && l.start >= clip.end
                        ? moveClip(
                            l,
                            l.start - clip.end + clip.start,
                            l.end - clip.end + clip.start,
                            duration,
                          )
                        : l,
                    ),
                )
              }
            >
              Delete
            </button>
            {isAudio(clip) ? (
              <>
                {(["mute", "solo"] as const).map((k) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={clip[k]}
                      onChange={() => change(clip, { [k]: !clip[k] })}
                    />
                    {k}
                  </label>
                ))}
              </>
            ) : (
              clip.kind === "text" && (
                <input
                  value={clip.text}
                  onChange={(e) => change(clip, { text: e.target.value })}
                />
              )
            )}
            {(["start", "end", "offset"] as const).map((k) => (
              <label key={k}>
                {k}
                <input
                  type="number"
                  step=".01"
                  value={clip[k] / S}
                  onChange={(e) => {
                    const n = Math.round(+e.target.value * S);
                    if (
                      n < 0 ||
                      n > duration ||
                      (k === "start" && n >= clip.end) ||
                      (k === "end" && n <= clip.start)
                    )
                      return;
                    change(clip, { [k]: n });
                  }}
                />
              </label>
            ))}
            {(
              [
                "height",
                ...(isAudio(clip) ? ["volume"] : ["x", "y", "scale"]),
              ] as ("height" | "volume" | "x" | "y" | "scale")[]
            ).map((k) => (
              <label key={k}>
                {k}
                <input
                  type="number"
                  value={clip[k]}
                  onChange={(e) =>
                    change(clip, {
                      [k]: Math.max(
                        k === "height" ? 30 : 0,
                        Math.min(
                          +e.target.value,
                          {
                            height: 180,
                            x: 100,
                            y: 100,
                            scale: 300,
                            volume: 200,
                          }[k],
                        ),
                      ),
                    })
                  }
                />
              </label>
            ))}
          </fieldset>
        </div>
      )}
      <div className="layerScroll">
        <div
          style={{ width: zoom * 100 + "%", position: "relative" }}
          onPointerDown={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            seek((duration * (e.clientX - r.left)) / r.width);
          }}
        >
          {list.length === 0 && (
            <p>
              Add a background, visual overlay or audio clip. Drag the middle to
              move and the edges to trim.
            </p>
          )}
          {list.map((l) => (
            <div
              key={l.id}
              style={{
                height: l.height,
                position: "relative",
                borderBottom: "1px solid #343347",
              }}
            >
              <div
                className={"clip " + (l === clip ? "chosen" : "")}
                onPointerDown={(e) => drag(e, l)}
                style={{
                  opacity: l.visible ? 1 : 0.5,
                  left: (l.start / duration) * 100 + "%",
                  width: ((l.end - l.start) / duration) * 100 + "%",
                  background: isAudio(l) ? "#176345" : undefined,
                }}
              >
                {l.locked ? "🔒 " : ""}
                {l.kind} ·{" "}
                {l.text || p.assets.find((a) => a.id === l.asset)?.name}
              </div>
            </div>
          ))}
          <div
            style={{
              position: "absolute",
              left: (t / duration) * 100 + "%",
              top: 0,
              bottom: 0,
              width: 2,
              background: "#cb8cff",
              pointerEvents: "none",
            }}
          />
        </div>
      </div>
    </div>
  );
}
type Source = HTMLVideoElement | HTMLImageElement;
export type MediaMap = Map<string, Source>;
export function sync(
  media: MediaMap,
  p: Project,
  t: number,
  playing: boolean,
  speed: number,
  fail: (e: unknown) => void,
) {
  for (const l of p.layers) {
    const v = media.get(l.id);
    if (!(v instanceof HTMLVideoElement) || !v.duration) continue;
    const use = l.visible && active(l, t);
    if (use) {
      const time = ((t - l.start + l.offset) / S) % v.duration;
      if (
        !v.seeking &&
        Math.abs(v.currentTime - time) > (playing ? 0.06 : 0.008)
      )
        v.currentTime = time;
    }
    if (playing && use) {
      v.playbackRate = speed;
      if (v.paused) v.play().catch(fail);
    } else v.pause();
  }
}
