import { backdrop } from "./templates";
import { layoutFor, subtitleFor } from "./captions";
import { masterDuration, active, type Project, type Line, S } from "./model";
const clamp = (v: number) => Math.min(1, Math.max(0, v));
export function position(rows: Line[], t: number, ms: number) {
  const i = rows.findLastIndex((l) => l.start <= t);
  if (i <= 0) return 0;
  const x = ms ? clamp((t - rows[i].start) / (ms * 1000)) : 1;
  return i - 1 + x * x * (3 - 2 * x);
}
export const captionKinds = ["hanzi", "pinyin", "Bengali", "English"];
export function captionPasses(p: Project, t: number) {
  const passes = new Map<number, Set<string>>();
  const keys = ["hanzi", "pinyin", ...p.targets];
  const add = (at: number, key: string) => {
    if (!passes.has(at)) passes.set(at, new Set());
    passes.get(at)!.add(key);
  };
  for (const key of keys) {
    const clips = p.layers.filter(
      (l) => l.kind === key && captionKinds.includes(key),
    );
    if (!clips.length) add(t, key);
    for (const clip of clips)
      if (clip.visible && active(clip, t))
        add(t - clip.start + clip.offset, key);
  }
  return passes;
}
// One cache per immutable export, never shared with live editing.
export type PaintCache = {
  background?: HTMLCanvasElement;
  lyrics?: HTMLCanvasElement;
  key?: string;
};
function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function lyricKey(
  p: Project,
  t: number,
  pos: number,
  channels: Set<string>,
) {
  if (!Number.isInteger(pos)) return;
  const mode = p.style.mode;
  let states = "";
  for (const l of p.lines.slice(pos, pos + p.style.rows)) {
    states += active(l, t) ? "a" : t >= l.end ? "b" : "c";
    for (const c of l.chars) {
      const timing =
        mode === "Line"
          ? l
          : mode === "Word"
            ? (l.words.find((w) => w.id === c.wordId) ?? c)
            : c;
      if (active(timing, t) && (mode === "Fade" || mode === "Fill")) return;
      states += active(timing, t) ? "1" : t >= timing.end ? "2" : "0";
    }
  }
  return JSON.stringify([pos, ...channels, states]);
}
type Visual = HTMLVideoElement | HTMLImageElement | VideoFrame;
function dimensions(source: Visual) {
  if ("displayWidth" in source)
    return [source.displayWidth, source.displayHeight];
  return "videoWidth" in source
    ? [source.videoWidth, source.videoHeight]
    : [source.naturalWidth, source.naturalHeight];
}
export function paint(
  canvas: HTMLCanvasElement,
  p: Project,
  t: number,
  media?: Visual | null,
  safe: boolean | string = false,
  sources?: ReadonlyMap<string, Visual>,
  cache?: PaintCache,
) {
  let ctx = canvas.getContext("2d")!;
  const s = p.style,
    w = p.width,
    h = p.height,
    u = Math.min(w, h) / 1080,
    m = s.margin * u,
    duration = masterDuration(p) || 1;
  ctx.save();
  ctx.scale(canvas.width / w, canvas.height / h);
  if (cache && s.pattern !== "None") {
    if (!cache.background) {
      cache.background = surface(w, h);
      backdrop(cache.background.getContext("2d")!, s, w, h);
    }
    ctx.drawImage(cache.background, 0, 0);
  } else backdrop(ctx, s, w, h);
  const box = (x: number, y: number, b: number, d: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, b, d, r);
  };
  const font = (size: number, bold = false) => {
    ctx.font =
      (bold ? "700 " : "400 ") +
      size +
      'px "' +
      s.font +
      '","Noto Sans Bengali","Noto Sans Arabic","Segoe UI",sans-serif';
  };
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  function layer(
    source: Visual | undefined,
    x = 50,
    y = 50,
    scale = 100,
    cover = false,
  ) {
    if (!source) return;
    const [iw, ih] = dimensions(source);
    if (!iw || !ih || ("readyState" in source && source.readyState < 2)) return;
    const k =
      ((cover ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih)) * scale) /
      100;
    ctx.drawImage(
      source,
      (w * x) / 100 - (iw * k) / 2,
      (h * y) / 100 - (ih * k) / 2,
      iw * k,
      ih * k,
    );
  }
  function mainVisual(
    source: Visual,
    x: number,
    y: number,
    width: number,
    height: number,
  ) {
    const [iw, ih] = dimensions(source);
    if (!iw || !ih || ("readyState" in source && source.readyState < 2)) return;
    const draw = (k: number, anchor = 0.5) =>
      ctx.drawImage(
        source,
        x + (width - iw * k) / 2,
        y + (height - ih * k) * anchor,
        iw * k,
        ih * k,
      );
    const cover = Math.max(width / iw, height / ih);
    if (s.fit === "Stretch") return ctx.drawImage(source, x, y, width, height);
    if (s.fit === "Blurred background") {
      ctx.save();
      ctx.filter = "blur(" + Math.max(4, (24 * u * canvas.width) / w) + "px)";
      draw(cover * 1.14);
      ctx.restore();
    }
    if (s.fit === "Fit" || s.fit === "Blurred background")
      return draw(Math.min(width / iw, height / ih));
    draw(cover, s.fit === "Fill" || s.full ? 0.5 : s.videoY / 100);
  }
  const layers = p.layers.filter((l) => l.visible && active(l, t));
  for (const l of layers)
    if (l.kind === "background")
      layer(sources?.get(l.id), l.x, l.y, l.scale, true);
  const main = layers.findLast((l) => l.kind === "main");
  if (p.layers.some((l) => l.kind === "main"))
    media = main ? sources?.get(main.id) : undefined;
  const passes = captionPasses(p, t);
  if (s.full && s.showVideo) {
    if (media) mainVisual(media, 0, 0, w, h);
    ctx.fillStyle = "#0005";
    ctx.fillRect(0, 0, w, h);
  }
  const vh = s.showVideo
    ? Math.min((h * s.videoHeight) / 100, h * 0.9 - 2.5 * m)
    : 0;
  if (vh && !s.full) {
    ctx.save();
    box(m, m, w - 2 * m, vh, s.radius * u);
    ctx.clip();
    const g = ctx.createLinearGradient(0, 0, w, vh);
    g.addColorStop(0, "#15172d");
    g.addColorStop(0.55, "#44316f");
    g.addColorStop(1, "#8951a5");
    ctx.fillStyle = g;
    ctx.fillRect(m, m, w - 2 * m, vh);
    const [iw, ih] = media ? dimensions(media) : [0, 0];
    if (
      media &&
      iw &&
      ih &&
      (!("readyState" in media) || media.readyState >= 2)
    ) {
      mainVisual(media, m, m, w - 2 * m, vh);
    } else {
      const peaks = p.assets.find((a) => a.id === p.audio)?.peaks;
      if (peaks)
        for (let i = 0; i < 96; i++) {
          const bar =
            vh *
            (0.018 +
              (peaks?.[Math.floor((i * peaks.length) / 96)] || 0) / 55000);
          ctx.fillStyle = i / 96 < t / duration ? s.active : "#ffffff65";
          box(
            m + (w - 2 * m) * (0.1 + (0.8 * i) / 96),
            m + (vh - bar) / 2,
            w * 0.004,
            bar,
            4 * u,
          );
          ctx.fill();
        }
    }
    const hanTime = Array.from(passes).find(([, channels]) =>
      channels.has("hanzi"),
    )?.[0];
    const line =
      hanTime === undefined
        ? undefined
        : p.lines.find((l) => active(l, hanTime));
    if (line && s.subtitles) {
      const { size, rows } = subtitleFor(
        line,
        s.font,
        w - 4 * m,
        vh,
        u,
        ctx,
        font,
      );
      font(size, true);
      ctx.fillStyle = "white";
      ctx.shadowBlur = 8 * u;
      ctx.shadowColor = "black";
      ctx.strokeStyle = "#0009";
      ctx.lineWidth = size * 0.15;
      rows.forEach((str, i) => {
        const y =
          m +
          vh -
          Math.min((rows.length > 1 ? 16 : 38) * u, vh * 0.12) -
          size * (0.65 + (rows.length - 1 - i) * 1.32);
        ctx.strokeText(str, w / 2, y);
        ctx.fillText(str, w / 2, y);
      });
    }
    ctx.restore();
  }
  const top = vh + m * 1.5,
    slot = (h - top - m) / s.rows;
  for (const [t, channels] of passes) {
    const pos = position(p.lines, t, s.scroll);
    const target = ctx;
    const key =
      cache && passes.size === 1 && p.lines.length
        ? lyricKey(p, t, pos, channels)
        : undefined;
    if (cache && key) {
      if (cache.key === key && cache.lyrics) {
        ctx.drawImage(cache.lyrics, 0, 0);
        continue;
      }
      cache.lyrics ??= surface(w, h);
      ctx = cache.lyrics.getContext("2d")!;
      ctx.clearRect(0, 0, w, h);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, w, h - top);
    ctx.clip();
    for (
      let i = Math.floor(pos);
      i < Math.min(p.lines.length, Math.ceil(pos) + s.rows);
      i++
    ) {
      const l = p.lines[i],
        on = active(l, t);
      const height = Math.max(slot * 0.3, slot - s.lineGap * u - 8 * u);
      const { rows, tr, size, pitch, block, widths } = layoutFor(
        l,
        s,
        p.targets,
        w - 2 * m - 6 * u,
        height,
        u,
        ctx,
        font,
      );
      const free = Math.max(0, slot - block * size);
      const y = top + slot * (i - pos) + (free * s.textY) / 100;
      ctx.save();
      ctx.translate(w / 2, y);
      if (s.shadow) {
        ctx.shadowBlur = s.shadow * u;
        ctx.shadowColor = "#0009";
        ctx.shadowOffsetY = s.shadow * u * 0.25;
      }
      for (const [r, row] of rows.entries()) {
        const baseline = size * (r * pitch + (s.pinyin ? 1.37 : 0.68));
        // Joined scripts need a single shaping pass. Keep the full line intact
        // when a character-by-character pass would break joining or bidi order.
        const phrase = l.chars
          .slice(row.start, row.end)
          .map((c) => c.text)
          .join("");
        if (/[֐-ࣿ]/u.test(phrase)) {
          if (channels.has("hanzi") && s.showText) {
            ctx.save();
            font(size, true);
            ctx.direction = /^[^\p{L}]*[֐-ࣿ]/u.test(phrase) ? "rtl" : "ltr";
            ctx.fillStyle = !s.highlight
              ? s.text
              : on
                ? s.active
                : t >= l.end
                  ? s.completed
                  : s.upcoming;
            ctx.fillText(phrase, 0, baseline, w - 2 * m - 6 * u);
            ctx.restore();
          }
          continue;
        }
        let x = (-row.width * size) / 2;
        for (let j = row.start; j < row.end; j++) {
          const c = l.chars[j];
          const word =
            s.mode === "Word" ? l.words.find((z) => z.id === c.wordId) : null;
          const timing = s.mode === "Line" ? l : word || c,
            hot = s.highlight !== false && active(timing, t),
            done = s.highlight !== false && t >= timing.end,
            b = widths[j] * size,
            center = x + b / 2;
          const normal = on ? s.text : s.upcoming,
            color = hot
              ? s.mode === "Fade"
                ? blend(
                    normal,
                    s.active,
                    clamp(
                      (t - timing.start) /
                        Math.min(120000, (timing.end - timing.start) / 2),
                    ),
                  )
                : s.active
              : done
                ? s.completed
                : normal;
          ctx.save();
          if (channels.has("hanzi") && hot && s.mode === "Box") {
            ctx.fillStyle = s.active;
            box(x, baseline - size * 0.62, b, size * 1.32, size * 0.22);
            ctx.fill();
          }
          if (hot && s.mode === "Glow") {
            ctx.shadowColor = s.active;
            ctx.shadowBlur = size * 0.35;
          }
          if (channels.has("hanzi") && hot && s.mode === "Underline") {
            ctx.fillStyle = s.active;
            ctx.fillRect(x, baseline + size * 0.65, b, size * 0.07);
          }
          if (channels.has("pinyin") && s.pinyin) {
            ctx.fillStyle = hot || done ? color : s.py;
            font(size * 0.46);
            ctx.fillText(c.pinyin, center, baseline - size * 0.99);
          }
          if (channels.has("hanzi") && s.showText) {
            font(size, true);
            ctx.fillStyle =
              hot && s.mode === "Box"
                ? "#121019"
                : hot && s.mode === "Fill"
                  ? normal
                  : color;
            if (s.outline || (hot && s.mode === "Outline")) {
              ctx.strokeStyle =
                hot && s.mode === "Outline" ? s.active : "#111111";
              ctx.lineWidth = (s.outline || 5) * u;
              ctx.strokeText(c.text, center, baseline);
              if (hot && s.mode === "Outline") ctx.fillStyle = normal;
            }
            ctx.fillText(c.text, center, baseline);
            if (hot && s.mode === "Fill") {
              ctx.beginPath();
              ctx.rect(
                x,
                baseline - size,
                (b * (t - c.start)) / (c.end - c.start),
                size * 2,
              );
              ctx.clip();
              ctx.fillStyle = s.active;
              ctx.fillText(c.text, center, baseline);
            }
          }
          ctx.restore();
          x += b;
        }
      }
      font(size * 0.61);
      ctx.fillStyle = s.translation;
      tr.forEach(({ key, text, y }, j) => {
        const spec = s.typography?.[key];
        font((size * (spec?.scale ?? 61)) / 100);
        if (spec?.font)
          ctx.font =
            (size * spec.scale) / 100 +
            'px "' +
            spec.font +
            '", "Noto Sans Bengali","Noto Sans Arabic",sans-serif';
        ctx.textAlign = spec?.align ?? "center";
        if (!channels.has(key)) return;
        ctx.direction = /^[\u0600-\u08ff]/.test(text) ? "rtl" : "ltr";
        ctx.fillText(
          text,
          (w / 2 - m - 3 * u) *
            (spec?.align === "left" ? -1 : spec?.align === "right" ? 1 : 0),
          size *
            (Object.keys(s.typography ?? {}).length
              ? y
              : rows.length * pitch + 0.45 + j * 0.91),
        );
      });
      ctx.restore();
    }
    ctx.restore();
    if (cache && key && cache.lyrics) {
      cache.key = key;
      ctx = target;
      ctx.drawImage(cache.lyrics, 0, 0);
    }
  }
  if (s.progress) {
    ctx.fillStyle = s.active;
    ctx.fillRect(0, h - 9 * u, w * clamp(t / duration), 9 * u);
  }
  for (const l of layers) {
    if (l.kind === "text") {
      ctx.save();
      font((50 * u * l.scale) / 100, true);
      ctx.fillStyle = s.text;
      ctx.fillText(l.text, (w * l.x) / 100, (h * l.y) / 100, w - 2 * m);
      ctx.restore();
    }
    if (l.kind === "image" || l.kind === "video")
      layer(sources?.get(l.id), l.x, l.y, l.scale);
  }
  if (safe) {
    ctx.setLineDash([12 * u, 8 * u]);
    ctx.strokeStyle = "#fb527f";
    ctx.lineWidth = 2 * u;
    const [right, bottom] = safeInsets(safe);
    ctx.strokeRect(w * 0.08, h * 0.08, w * (0.92 - right), h * (0.92 - bottom));
  }
  ctx.restore();
}
export function safeInsets(safe: string | boolean) {
  return safe === "Shorts"
    ? [0.18, 0.22]
    : safe === "Reels"
      ? [0.16, 0.25]
      : [0.08, 0.08];
}
export const frameTime = (frame: number, fps: number) =>
  Math.round((frame * S) / fps);
function blend(a: string, b: string, t: number) {
  return (
    "rgb(" +
    [1, 3, 5]
      .map((k) =>
        Math.round(
          parseInt(a.slice(k, k + 2), 16) * (1 - t) +
            parseInt(b.slice(k, k + 2), 16) * t,
        ),
      )
      .join(",") +
    ")"
  );
}
