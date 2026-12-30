import { useState, useEffect, useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Button as B } from "./components/ui/button";
import { masterDuration, S, type Project } from "./model";
import { mix } from "./Layers";
import { masterFor } from "./effects";
import { inspect } from "./diagnose";
import { safeInsets } from "./paint";
import { routes } from "./Publisher";
import { autoEncoder, nvModes, canEncodeDirect } from "./encoding";
import { loadFonts } from "./services";
export const sizes = [
  "720×1280",
  "1080×1920",
  "1280×720",
  "1920×1080",
  "720×720",
  "1080×1080",
];
export function outputs(p: Project, sizes: string[], preview = false) {
  return sizes.map((size) => {
    const [width, height] = size.split("×").map(Number);
    const scale = preview ? Math.min(1, 640 / Math.max(width, height)) : 1;
    return {
      ...p,
      width: 2 * Math.round((width * scale) / 2),
      height: 2 * Math.round((height * scale) / 2),
      bitrate: preview ? 2 : p.bitrate,
      masterEnd: preview ? Math.min(masterDuration(p), 10 * S) : p.masterEnd,
    };
  });
}
export function checkGuide(p: Project, guide: string) {
  const [right, bottom] = safeInsets(guide);
  const { width, height, style: s } = p,
    u = Math.min(width, height) / 1080,
    m = s.margin * u;
  const top =
    (s.showVideo
      ? Math.min((height * s.videoHeight) / 100, height * 0.9 - 2.5 * m)
      : 0) +
    1.5 * m;
  const slot = (height - top - m) / s.rows;
  const baseline =
    top +
    (Math.min(p.lines.length, s.rows) - 1) * slot +
    (slot * s.textY) / 100;
  const vertical =
    p.lines.length > 0 &&
    (baseline > height * (1 - bottom) ||
      top + (slot * s.textY) / 100 < height * 0.08);
  const overlays = p.layers.filter(
    (l) =>
      l.visible &&
      ["text", "image", "video"].includes(l.kind) &&
      (l.x < 8 ||
        l.x > 100 * (1 - right) ||
        l.y < 8 ||
        l.y > 100 * (1 - bottom)),
  );
  return { vertical, overlays: overlays.length };
}
export function shortMix(seconds: number, masterUs: number) {
  return (
    !Number.isFinite(seconds) ||
    seconds <= 0 ||
    Math.round(seconds * S) + 50000 < masterUs
  );
}
export function estimate(p: Project) {
  return Math.ceil((masterDuration(p) * (p.bitrate + 0.192)) / 8);
}
export function Quality({
  p,
  start,
}: {
  p: Project;
  start: (route: string, list: Project[]) => void;
}) {
  const [selected, select] = useState([p.width + "×" + p.height]),
    [fps, F] = useState(p.fps),
    [choice, E] = useState(p.encoder),
    [mode, setMode] = useState<keyof typeof nvModes>("h264_nvenc_p2"),
    [direct, setDirect] = useState(false),
    [codecs, H] = useState<string[]>(),
    [route, R] = useState(routes[0]),
    [error, X] = useState(""),
    [status, D] = useState("Checking prepared media, fonts and mix…"),
    [ready, Y] = useState(false);
  const codec = choice === "auto" ? autoEncoder(codecs ?? []) : choice;
  const encoder = codec === "h264_nvenc" ? mode : codec;
  const list = useMemo(
    () => outputs({ ...p, encoder, fps }, selected),
    [p, selected, encoder, fps],
  );
  useEffect(() => {
    let active = true;
    setDirect(false);
    Promise.all(list.map(canEncodeDirect)).then((values) => {
      if (active) setDirect(values.length > 0 && values.every(Boolean));
    });
    return () => {
      active = false;
    };
  }, [list]);
  const duration = masterDuration(p);
  const warnings = useMemo(
    () =>
      list.map((item) => {
        const rows = inspect(item, duration);
        return {
          name: item.width + "×" + item.height,
          guide: checkGuide(item, localStorage.safeGuide),
          errors: rows.filter((r) => r.errors.length).length,
          wrap: rows.filter((r) => r.warnings.some((w) => w.includes("wrap")))
            .length,
        };
      }),
    [list, duration],
  );
  useEffect(() => {
    let active = true;
    if (!duration) {
      X("Select audio first.");
      return;
    }
    invoke<string[]>("encoders")
      .then((v) => {
        if (active) H(v);
      })
      .catch((e) => {
        if (active) X(String(e));
      });
    void (async () => {
      const missing = await invoke<string[]>("archive", {
        action: "missing",
        data: p,
      });
      if (
        missing.some((id) =>
          [p.audio, p.visual, ...p.layers.map((l) => l.asset)].includes(id),
        )
      )
        throw Error("Missing media. Relink in My Projects.");
      await loadFonts(p);
      const fonts = [
        p.style.font,
        ...Object.values(p.style.typography || {}).map((s) => s.font),
      ].filter(Boolean);
      const absent = fonts.filter(
        (f) => !document.fonts.check('16px "' + f + '"'),
      );
      const { peak, seconds } = await invoke<{
        peak: number | null;
        seconds: number;
      }>("levels", {
        asset: p.audio,
        clips: mix(p),
        master: masterFor(p),
        end: duration,
      });
      if (!active) return;
      if (shortMix(seconds, duration))
        throw Error("Audio is shorter than the master clock.");
      D(
        "Mix · " +
          (peak == null
            ? "Peak unavailable"
            : peak + " dBFS" + (peak >= -0.1 ? " · Possible clipping" : "")) +
          " · " +
          seconds.toFixed(2) +
          " s" +
          (absent.length ? " · Check fonts " + absent.join(", ") : ""),
      );
      Y(true);
    })().catch((e) => {
      if (active) X(String(e));
    });
    return () => {
      active = false;
    };
  }, [p, duration]);
  const disabled =
    !ready ||
    !!error ||
    (choice === "direct_h264" ? !direct : !codecs?.includes(codec)) ||
    !list.length;
  return (
    <div className="stack">
      <h3>Export Quality Center</h3>
      <div className="row" style={{ flexWrap: "wrap" }}>
        {[...new Set([p.width + "×" + p.height, ...sizes])].map((k) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={selected.includes(k)}
              onChange={() =>
                select(
                  selected.includes(k)
                    ? selected.filter((x) => x !== k)
                    : [...selected, k],
                )
              }
            />{" "}
            {k}
          </label>
        ))}
      </div>
      <div className="row">
        <select
          aria-label="FPS"
          value={fps}
          onChange={(e) => F(+e.target.value)}
        >
          {[24, 25, 30, 60].map((n) => (
            <option value={n} key={n}>
              {n} fps
            </option>
          ))}
        </select>
        <select
          aria-label="Encoder"
          value={choice}
          onChange={(e) => E(e.target.value)}
        >
          <option value="auto">
            Auto ·{" "}
            {codecs ? autoEncoder(codecs) || "Unavailable" : "Detecting…"}
          </option>
          <option value="direct_h264" disabled={!direct}>
            Direct GPU · H.264 {direct ? "" : "(unavailable)"}
          </option>
          {[
            ...new Set(
              [p.encoder, ...(codecs || [])].filter((c) => c !== "auto"),
            ),
          ].map((c) => (
            <option key={c} value={c}>
              {c} · {codecs?.includes(c) ? "probe passed" : "unverified"}
            </option>
          ))}
        </select>
      </div>
      {codec === "h264_nvenc" && (
        <label>
          NVIDIA speed
          <select
            aria-label="NVIDIA speed"
            value={mode}
            onChange={(e) => setMode(e.target.value as keyof typeof nvModes)}
          >
            {Object.entries(nvModes).map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      <small>
        {codec === "direct_h264"
          ? "Direct GPU skips JPEG conversion. If encoding fails, retry with Auto."
          : "Auto prefers NVIDIA, then Intel or AMD, then CPU. Try Direct GPU to skip JPEG conversion. Faster presets may reduce detail."}
      </small>
      <small>
        MP4 · {p.bitrate} Mbps + AAC · estimated{" "}
        {(list.reduce((n, o) => n + estimate(o), 0) / 2 ** 20).toFixed(1)} MiB
        total. Choose a folder per output. Select libx264 for CPU encoding if
        its probe passes.
      </small>
      <p role="status">{error || status}</p>
      {warnings.map((w) => (
        <div key={w.name}>
          {w.name} · {w.errors} timing or text issues · {w.wrap} possible
          subtitle wraps
          {(w.guide.vertical || w.guide.overlays > 0) && (
            <small style={{ color: "var(--warning)" }}>
              {localStorage.safeGuide || "General"} guide ·{" "}
              {w.guide.vertical ? "Check outer lyric rows · " : ""}
              {w.guide.overlays} overlay centers outside
            </small>
          )}
        </div>
      ))}
      {p.layers.some(
        (l) =>
          l.end > duration || l.end <= l.start || l.start < 0 || l.offset < 0,
      ) && (
        <p>
          Some clips exceed the master bounds. Review the timeline before
          rendering.
        </p>
      )}
      {!p.lines.length && <p>No timed lyrics.</p>}
      <small>
        Settings offers approximate Shorts and Reels guides. Verify margins in
        preview before export.
      </small>
      <B
        disabled={disabled}
        onClick={() =>
          start(
            routes[0],
            outputs({ ...p, encoder, fps }, selected.slice(0, 1), true),
          )
        }
      >
        Render preview · first size · up to 10 s
      </B>
      <select
        aria-label="After export"
        disabled={list.length !== 1}
        value={list.length === 1 ? route : routes[0]}
        onChange={(e) => R(e.target.value)}
      >
        {routes.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>
      <B
        variant="default"
        disabled={disabled}
        onClick={() => start(list.length === 1 ? route : routes[0], list)}
      >
        Render {list.length} full quality
      </B>
    </div>
  );
}
