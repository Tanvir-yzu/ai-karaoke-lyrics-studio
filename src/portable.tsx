import { effectSettings } from "./effects";
import { patterns } from "./templates";
import { z } from "zod";
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  defaults,
  fits,
  fresh,
  validateEnd,
  useStudio,
  type Asset,
  type Project,
  type Style,
} from "./model";
import { Button as B } from "./components/ui/button";
const n = z.int().min(0).max(14_400_000_000),
  s = z.string().max(4000),
  id = z.uuid(),
  key = z.string().regex(/^[a-f0-9]{64}$/),
  b = z.boolean(),
  color = z.string().regex(/^#[a-f0-9]{6}$/i);
const span = { start: n, end: n },
  valid = ({ start, end }: { start: number; end: number }) => end > start;
const char = z
  .object({
    ...span,
    id,
    lineId: id,
    text: s,
    pinyin: s,
    source: s,
    wordId: id.optional(),
    confidence: z
      .number()
      .nullish()
      .transform((x) => x ?? undefined),
    locked: b,
    pyLocked: b.optional(),
  })
  .refine(valid);
const line = z
  .object({
    ...span,
    id,
    text: s,
    original: s,
    locked: b,
    chars: z.array(char).max(4000),
    translations: z.record(z.string().max(80), s),
    words: z.array(
      z
        .object({
          ...span,
          id,
          text: s,
          source: s.optional(),
          probability: z.number().optional(),
        })
        .refine(valid),
    ),
  })
  .refine(
    (l) =>
      valid(l) &&
      l.chars.every(
        (c) => c.lineId === l.id && c.start >= l.start && c.end <= l.end,
      ),
  );
export const parseLyrics = (data: unknown) =>
  z.array(line).max(30000).parse(data);
const asset = z.object({
  id: key,
  kind: z.enum(["video", "image", "audio"]),
  dir: s,
  src: s,
  thumb: s,
  name: s,
  duration: n,
  peaks: z.array(z.number().min(0).max(65536)).max(10000),
  stems: b.optional(),
  audio: z
    .object({ codec_name: s, sample_rate: s, channels: n })
    .nullish()
    .transform((x) => x ?? undefined),
  video: z
    .object({ width: n, height: n, r_frame_rate: s })
    .nullish()
    .transform((x) => x ?? undefined),
  format: z.object({ size: s, bit_rate: s.optional().default("unknown") }),
});
const style = z.object({
  typography: z
    .record(
      z.string().max(80),
      z.object({
        font: z.enum([
          "",
          "Inter",
          "Noto Sans SC",
          "Noto Sans Bengali",
          "Noto Sans Arabic",
        ]),
        scale: n.min(35).max(100),
        leading: n.min(55).max(180),
        align: z.enum(["left", "center", "right"]),
      }),
    )
    .default({}),
  background: color,
  text: color,
  active: color,
  completed: color,
  upcoming: color,
  py: color,
  translation: color,
  font: z.string().regex(/^[\p{L}\d -]{1,80}$/u),
  size: n.min(10).max(180),
  spacing: n.max(100),
  radius: n.max(200),
  margin: n.max(200),
  videoHeight: n.max(90),
  rows: n.min(1).max(10),
  scroll: n.max(5000),
  mode: z.enum([
    "Box",
    "Color",
    "Fill",
    "Underline",
    "Glow",
    "Line",
    "Word",
    "Outline",
    "Fade",
  ]),
  pinyin: b,
  subtitles: b,
  progress: b,
  translations: b,
  showText: b,
  showVideo: b,
  pattern: z.enum(patterns),
  highlight: b,
  fit: z.enum(fits),
  gradient: b,
  gradientEnd: color,
  shadow: n.max(30),
  outline: n.max(10),
  lineGap: n.max(100),
  videoY: n.max(100),
  textY: n.max(100),
  full: b,
});
export function parseStyle(value: unknown): Style {
  return style.parse({
    ...defaults,
    ...z.record(z.string(), z.unknown()).parse(value),
  });
}
const size = z.int().min(128).max(3840).multipleOf(2);
const schema = z.object({
  version: z.literal(1),
  beats: z.array(n).max(30000).default([]),
  masterEnd: n.default(0),
  id,
  name: s,
  assets: z.array(asset).max(128),
  audio: key.or(z.literal("")),
  visual: key.or(z.literal("")),
  lines: z.array(line).max(30000),
  transcript: z.array(line).max(30000),
  width: size,
  height: size,
  fps: z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(60)]),
  bitrate: n.min(1).max(100),
  encoder: z.enum([
    "auto",
    "libx264",
    "libx265",
    "h264_nvenc",
    "h264_qsv",
    "h264_amf",
  ]),
  style: z.unknown().transform(parseStyle),
  targets: z.array(s).max(32),
  language: s.max(16),
  locked: b,
  effects: effectSettings.nullable().default(null),
  stem: z.enum(["audio", "vocals", "instrumental"]),
  layers: z
    .array(
      z
        .object({
          ...span,
          id,
          asset: key.or(z.literal("")),
          lane: id.optional(),
          kind: z.enum([
            "main",
            "hanzi",
            "pinyin",
            "Bengali",
            "English",
            "background",
            "image",
            "text",
            "video",
            "audio",
            "vocals",
            "instrumental",
          ]),
          text: s,
          x: n.max(100),
          y: n.max(100),
          scale: n.max(300),
          offset: n,
          volume: n.max(200),
          mute: b,
          solo: b,
          visible: b,
          locked: b,
          height: n.max(180),
        })
        .refine(valid),
    )
    .max(128)
    .default([]),
});
export function portable(raw: unknown): Project {
  const data = schema.parse(raw);
  const ids = new Set(data.assets.map((a) => a.id));
  if (
    [data.audio, data.visual, ...data.layers.map((l) => l.asset)].some(
      (k) => k && !ids.has(k),
    )
  )
    throw Error("Unknown media reference");
  if (new Set(data.layers.map((l) => l.id)).size !== data.layers.length)
    throw Error("Duplicate clip");
  for (const clip of data.layers) {
    const asset = data.assets.find((a) => a.id === clip.asset);
    if (
      ["main", "video", "image", "background"].includes(clip.kind) &&
      !asset?.video
    )
      throw Error("Missing visual clip");
    if (
      ["audio", "vocals", "instrumental"].includes(clip.kind) &&
      !asset?.audio
    )
      throw Error("Missing audio clip");
  }
  const value = { ...fresh(), ...data };
  if (value.masterEnd) validateEnd(value, value.masterEnd);
  return value;
}
export function Portable({
  open,
  fail,
}: {
  open: (p: Project) => void;
  fail: (e: unknown) => void;
}) {
  const { p, edit } = useStudio(),
    [media, M] = useState(true),
    [message, D] = useState(""),
    [missing, U] = useState<string[]>([]),
    [busy, Y] = useState(false);
  async function act(action: string) {
    try {
      Y(true);
      if (action === "open") {
        const result = await invoke("archive", { action, data: {} });
        if (result) open(portable(result));
      } else if (action === "missing") {
        const list = await invoke<string[]>("archive", { action, data: p });
        U(list);
        D(
          list.length
            ? "Select replacements for missing media"
            : "All source proxies are available.",
        );
      } else {
        const project = portable(p);
        for (const a of project.assets) {
          a.dir = "";
          a.src = "";
          a.thumb = "";
        }
        if (
          await invoke("archive", { action, data: { project, include: media } })
        )
          D("Portable project saved.");
      }
    } catch (e) {
      fail(String(e).slice(0, 400));
    } finally {
      Y(false);
    }
  }
  async function relink(k: string) {
    try {
      const [a] = await invoke<Asset[]>("import_media", { dropFiles: false });
      if (!a) return;
      const old = p.assets.find((x) => x.id === k)!;
      if (
        !!a.video !== !!old.video ||
        !!a.audio !== !!old.audio ||
        a.kind !== old.kind ||
        a.duration < old.duration
      )
        throw Error(
          "Choose compatible media of at least the original duration.",
        );
      if (
        a.id !== k &&
        !confirm("Content differs. Replace this asset and review timing?")
      )
        return;
      edit({
        assets: [...p.assets.filter((x) => x.id !== k && x.id !== a.id), a],
        audio: p.audio === k ? a.id : p.audio,
        visual: p.visual === k ? a.id : p.visual,
        layers: p.layers.map((l) =>
          l.asset === k ? { ...l, asset: a.id } : l,
        ),
        stem: "audio",
        vocals: false,
      });
      U(missing.filter((x) => x !== k));
    } catch (e) {
      fail(e);
    }
  }
  return (
    <details>
      <summary>Portable projects and relinking</summary>
      <div className="stack">
        <label className="row">
          <input type="checkbox" checked={media} onChange={() => M(!media)} />
          Include prepared media and stems
        </label>
        <div className="row">
          <B disabled={busy} onClick={() => act("save")}>
            Export .akls
          </B>
          <B disabled={busy} onClick={() => act("open")}>
            Open .akls
          </B>
          <B disabled={busy} onClick={() => act("missing")}>
            Check media
          </B>
        </div>
        <small>{busy ? "Processing archive…" : message}</small>
        {missing.map((k) => (
          <B key={k} onClick={() => relink(k)}>
            Relink {p.assets.find((x) => x.id === k)?.name}
          </B>
        ))}
      </div>
    </details>
  );
}
