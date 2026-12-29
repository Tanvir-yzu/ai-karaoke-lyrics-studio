import { useEffect, useState } from "react";
import { S, uid, active, useStudio, type Layer, type Project } from "./model";
import { convertFileSrc } from "@tauri-apps/api/core";
import { captionKinds } from "./paint";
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
export const laneOf = (l: Layer) => l.lane || l.id;
export function snapTo(
  edge: number,
  clips: Layer[],
  time: number,
  tolerance: number,
  beats: number[] = [],
) {
  const candidates = [
    0,
    time,
    ...beats,
    ...clips.flatMap((l) => [l.start, l.end]),
  ];
  const nearest = candidates.reduce((a, b) =>
    Math.abs(b - edge) < Math.abs(a - edge) ? b : a,
  );
  return Math.abs(nearest - edge) <= tolerance ? nearest : edge;
}
export function splitClip(l: Layer, t: number) {
  if (l.locked || !Number.isSafeInteger(t) || t <= l.start || t >= l.end)
    throw Error("Choose a point inside an unlocked clip.");
  return [
    { ...l, end: t },
    {
      ...l,
      lane: laneOf(l),
      id: uid(),
      start: t,
      offset: l.offset + t - l.start,
    },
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
export function transfer(clip: Layer, target: Layer) {
  if (clip.locked || target.locked || clip.kind !== target.kind)
    throw Error("Choose an unlocked track of the same type.");
  return {
    ...clip,
    lane: laneOf(target),
    height: target.height,
    visible: target.visible,
    solo: target.solo,
    mute: target.mute,
  };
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
    [group, G] = useState<string[]>([]),
    [mark, M] = useState<number>(),
    [beats, BT] = useState(true),
    [snap, N] = useState(true),
    [ripple, R] = useState(false),
    [rippleLanes, RL] = useState<string[]>([]);
  const list = p.layers,
    clip = list.find((x) => x.id === selected),
    lanes = Array.from(new Set(list.map(laneOf))),
    index = clip ? lanes.indexOf(laneOf(clip)) : -1;
  const commit = (layers: Layer[]) => {
    if (layers.length > 128) return fail("Limit of 128 clips");
    for (const item of layers) {
      if (
        layers.some(
          (other) =>
            other !== item &&
            laneOf(other) === laneOf(item) &&
            item.start < other.end &&
            other.start < item.end,
        )
      )
        return fail(
          "Clips on the same lane cannot overlap. Move or trim the adjacent clip first.",
        );
    }
    edit({ layers });
  };
  const change = (l: Layer, v: Partial<Layer>) =>
    commit(
      list.map((x) =>
        x.id === l.id ||
        (laneOf(l) === laneOf(x) &&
          Object.keys(v).length === 1 &&
          ["visible", "locked", "height", "solo", "mute", "volume"].includes(
            Object.keys(v)[0],
          ))
          ? { ...x, ...v }
          : x,
      ),
    );
  function add(value: string) {
    if (!p.audio) return fail("Import a soundtrack first");
    const [kind, asset = ""] = value.split(":") as [Layer["kind"], string];
    const start =
      t >= duration || captionKinds.includes(kind) || kind === "main" ? 0 : t;
    if (captionKinds.includes(kind) && !p.lines.length)
      return fail("Add lyrics first");
    if (
      ["English", "Bengali"].includes(kind) &&
      (!p.targets.includes(kind) || !p.lines.some((l) => l.translations[kind]))
    )
      return fail("Enable this target and add translated lines first");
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
      y: kind === "background" ? 50 : 20,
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
      !lanes[index + delta] ||
      list.some((l) => laneOf(l) === lanes[index + delta] && l.locked)
    )
      return;
    const order = lanes.slice();
    order.splice(index, 1);
    order.splice(index + delta, 0, laneOf(clip));
    commit(order.flatMap((k) => list.filter((l) => laneOf(l) === k)));
  }
  function command(op: string) {
    if (!clip || clip.locked) return;
    try {
      if (op === "split")
        return commit(list.flatMap((l) => (l === clip ? splitClip(l, t) : l)));
      if (op === "duplicate") {
        const len = clip.end - clip.start;
        const start =
          clip.end + len <= duration &&
          !list.some(
            (l) =>
              laneOf(l) === laneOf(clip) &&
              l.start < clip.end + len &&
              l.end > clip.end,
          )
            ? clip.end
            : clip.start;
        const next = {
          ...clip,
          id: uid(),
          lane: start === clip.start ? undefined : laneOf(clip),
          start,
          end: start + len,
        };
        D(next.id);
        return commit([...list, next]);
      }
      if (op === "delete")
        commit(
          list
            .filter((l) => l !== clip)
            .map((l) =>
              ripple &&
              (!rippleLanes.length || rippleLanes.includes(laneOf(l))) &&
              !l.locked &&
              l.start >= clip.end
                ? moveClip(
                    l,
                    l.start - clip.end + clip.start,
                    l.end - clip.end + clip.start,
                    duration,
                  )
                : l,
            ),
        );
    } catch (e) {
      fail(e);
    }
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        !clip ||
        e.repeat ||
        document.querySelector(".veil") ||
        (e.target as HTMLElement).matches(
          "input,textarea,select,[contenteditable]",
        )
      )
        return;
      const op =
        e.key === "Delete"
          ? "delete"
          : e.ctrlKey && e.key === "d"
            ? "duplicate"
            : e.ctrlKey && e.key === "b"
              ? "split"
              : "";
      if (op) {
        e.preventDefault();
        command(op);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function drag(e: React.PointerEvent, l: Layer) {
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey) {
      G(
        group.includes(l.id)
          ? group.filter((x) => x !== l.id)
          : [...group, l.id],
      );
      return;
    }
    const moving = group.includes(l.id) ? group : [l.id];
    if (!group.includes(l.id)) G([]);
    D(l.id);
    if (l.locked) {
      seek(l.start);
      return;
    }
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
      let delta = Math.round(((ev.clientX - x) * duration) / width);
      if (snap && delta) {
        const anchor = right ? l.end : l.start;
        delta =
          snapTo(
            anchor + delta,
            list.filter((x) => !moving.includes(x.id)),
            t,
            Math.round((duration * 6) / width),
            beats ? p.beats : [],
          ) - anchor;
      }
      const lane = document
        .elementsFromPoint(ev.clientX, ev.clientY)
        .find((x) => x.hasAttribute("data-lane"))
        ?.getAttribute("data-lane");
      const target =
        !left && !right && lane && lane !== laneOf(l)
          ? list.find((x) => laneOf(x) === lane)
          : undefined;
      if (target && list.some((x) => laneOf(x) === lane && x.locked))
        return fail("Destination track is locked");
      if (!delta && !target) {
        seek(l.start);
        return;
      }
      try {
        if (!left && !right) {
          if (target && moving.length > 1)
            throw Error("Transfer one clip at a time");
          return commit(
            list.map((item) => {
              if (!moving.includes(item.id)) return item;
              const next = moveClip(
                item,
                item.start + delta,
                item.end + delta,
                duration,
              );
              return target ? transfer(next, target) : next;
            }),
          );
        }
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
          {captionKinds.map((k) => (
            <option key={k} value={k}>
              {k === "hanzi" ? "Chinese lyrics" : k} timing
            </option>
          ))}
          {p.assets.flatMap((a) =>
            [
              ...(a.video ? ["main", "background", a.kind] : []),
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
        {ripple && (
          <button
            onClick={() =>
              RL(
                rippleLanes.length
                  ? []
                  : Array.from(
                      new Set(
                        list
                          .filter((x) => group.includes(x.id) || x === clip)
                          .map(laneOf),
                      ),
                    ),
              )
            }
          >
            {rippleLanes.length
              ? "Reset ripple group (" + rippleLanes.length + ")"
              : "Group selected lanes"}
          </button>
        )}
        <label>
          <input type="checkbox" checked={beats} onChange={() => BT(!beats)} />
          Beats
        </label>
        <button
          onClick={() => {
            if (mark === undefined) M(t);
            else {
              G(
                list
                  .filter(
                    (l) =>
                      l.end > Math.min(mark, t) && l.start < Math.max(mark, t),
                  )
                  .map((l) => l.id),
              );
              M(undefined);
            }
          }}
        >
          {mark === undefined ? "Mark range" : "Select to here"}
        </button>
        {!!group.length && (
          <>
            <button onClick={() => G([])}>Clear {group.length}</button>
            <button
              onClick={() => {
                try {
                  const items = list.filter((l) => group.includes(l.id));
                  if (!items.length || items.some((l) => l.locked))
                    throw Error("Select unlocked clips");
                  const lanes = new Map<string, string>();
                  const start = Math.min(...items.map((x) => x.start));
                  commit([
                    ...list,
                    ...items.map((l) => {
                      const key = laneOf(l);
                      if (!lanes.has(key)) lanes.set(key, uid());
                      return {
                        ...moveClip(
                          l,
                          l.start + t - start,
                          l.end + t - start,
                          duration,
                        ),
                        id: uid(),
                        lane: lanes.get(key),
                      };
                    }),
                  ]);
                } catch (e) {
                  fail(e);
                }
              }}
            >
              Duplicate at cursor
            </button>
          </>
        )}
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
              disabled={index === lanes.length - 1}
              onClick={() => reorder(1)}
            >
              ↓
            </button>
            <button onClick={() => command("split")}>Split · Ctrl+B</button>
            <button onClick={() => command("duplicate")}>
              Duplicate · Ctrl+D
            </button>
            <button onClick={() => command("delete")}>Delete</button>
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
                  step=".000001"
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
                    if (!Number.isSafeInteger(n)) return;
                    if (k === "start") {
                      try {
                        change(
                          clip,
                          moveClip(clip, n, clip.end, duration, true),
                        );
                      } catch (e) {
                        fail(e);
                      }
                    } else change(clip, { [k]: n });
                  }}
                />
              </label>
            ))}
            {(
              [
                "height",
                ...(isAudio(clip)
                  ? ["volume"]
                  : captionKinds.includes(clip.kind) || clip.kind === "main"
                    ? []
                    : ["x", "y", "scale"]),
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
      <div
        className="layerScroll"
        key={zoom}
        ref={(el) => {
          if (el && el.dataset.centered !== "1") {
            el.dataset.centered = "1";
            el.scrollLeft =
              (t / duration) * el.scrollWidth - el.clientWidth / 2;
          }
        }}
      >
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
          {lanes.map((k) => {
            const members = list.filter((l) => laneOf(l) === k);
            return (
              <div
                key={k}
                data-lane={k}
                style={{
                  height: members[0].height,
                  position: "relative",
                  borderBottom: "1px solid #343347",
                }}
              >
                {members.map((l) => {
                  const a = p.assets.find((a) => a.id === l.asset);
                  return (
                    <div
                      key={l.id}
                      role="button"
                      tabIndex={0}
                      aria-label={
                        l.kind + " " + l.start + " to " + l.end + " µs"
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          e.stopPropagation();
                          D(l.id);
                          seek(l.start);
                        }
                      }}
                      className={
                        "clip " +
                        (l === clip || group.includes(l.id) ? "chosen" : "")
                      }
                      onPointerDown={(e) => drag(e, l)}
                      style={{
                        opacity: l.visible ? 1 : 0.5,
                        height: "calc(100% - 4px)",
                        left: (l.start / duration) * 100 + "%",
                        width: ((l.end - l.start) / duration) * 100 + "%",
                        background: isAudio(l)
                          ? "#176345"
                          : a?.thumb
                            ? "linear-gradient(#13102770,#13102770),url(" +
                              convertFileSrc(a.thumb) +
                              ") center / auto 100%"
                            : undefined,
                      }}
                    >
                      {l.locked ? "🔒 " : ""}
                      {l.kind} ·{" "}
                      {l.text ||
                        a?.name ||
                        p.lines
                          .filter(
                            (r) =>
                              r.start >= l.offset &&
                              r.start < l.offset + l.end - l.start,
                          )
                          .slice(0, 4)
                          .map((r) =>
                            l.kind === "pinyin"
                              ? r.chars.map((c) => c.pinyin).join(" ")
                              : l.kind === "hanzi"
                                ? r.text
                                : r.translations[l.kind],
                          )
                          .filter(Boolean)
                          .join("   •   ")}
                      {isAudio(l) && a?.peaks.length ? (
                        <svg
                          viewBox="0 0 300 30"
                          preserveAspectRatio="none"
                          style={{ width: "65%", height: "90%" }}
                        >
                          <path
                            stroke="#59e9a1"
                            d={Array.from({ length: 300 }, (_, i) => {
                              const value =
                                a.peaks[
                                  Math.floor(
                                    ((l.offset +
                                      ((l.end - l.start) * i) / 300) /
                                      a.duration) *
                                      a.peaks.length,
                                  )
                                ] || 0;
                              const v = (14 * value) / 32768;
                              return "M" + i + " " + (15 - v) + "v" + 2 * v;
                            }).join(" ")}
                          />
                        </svg>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            );
          })}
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
