import type { Effects } from "./effects";
import { create } from "zustand";
export const uid = (): string => crypto.randomUUID();
export const S = 1000000;
export const clock = (us: number) =>
  Math.floor(us / S / 60) +
  ":" +
  String(Math.floor(us / S) % 60).padStart(2, "0");
export type Span = { start: number; end: number };
export type Glyph = Span & {
  id: string;
  lineId: string;
  text: string;
  pinyin: string;
  source: string;
  wordId?: string;
  confidence?: number;
  locked: boolean;
  pyLocked?: boolean;
};
export type Line = Span & {
  id: string;
  text: string;
  original: string;
  chars: Glyph[];
  words: (Span & { id: string; text: string; probability?: number })[];
  translations: Record<string, string>;
  locked: boolean;
};
export type Asset = {
  id: string;
  name: string;
  dir: string;
  src: string;
  thumb: string;
  duration: number;
  kind: string;
  peaks: number[];
  audio?: { sample_rate: string; channels: number; codec_name: string };
  video?: { width: number; height: number; r_frame_rate: string };
  format: { size: string; bit_rate: string };
  stems?: boolean;
};
export type Layer = Span & {
  id: string;
  asset: string;
  lane?: string;
  kind:
    | "main"
    | "hanzi"
    | "pinyin"
    | "Bengali"
    | "English"
    | "background"
    | "video"
    | "image"
    | "text"
    | "audio"
    | "vocals"
    | "instrumental";
  text: string;
  x: number;
  y: number;
  scale: number;
  offset: number;
  volume: number;
  mute: boolean;
  solo: boolean;
  visible: boolean;
  locked: boolean;
  height: number;
};
export const fits = [
  "Fit",
  "Fill",
  "Crop",
  "Stretch",
  "Blurred background",
] as const;
export const typography = {
  font: "",
  scale: 61,
  leading: 91,
  align: "center" as "center" | "left" | "right",
};
export const defaults = {
  typography: {} as Record<string, typeof typography>,
  highlight: true,
  fit: "Crop",
  pattern: "None",
  gradient: false,
  gradientEnd: "#413073",
  shadow: 0,
  outline: 0,
  lineGap: 0,
  videoY: 50,
  textY: 50,
  full: false,
  background: "#f4f1e9",
  text: "#18171c",
  active: "#47f076",
  completed: "#853ad5",
  upcoming: "#242328",
  py: "#35333a",
  translation: "#282331",
  font: "Noto Sans SC",
  size: 55,
  spacing: 8,
  radius: 44,
  margin: 36,
  videoHeight: 39,
  rows: 3,
  scroll: 400,
  mode: "Box",
  pinyin: true,
  subtitles: true,
  progress: true,
  translations: true,
  showText: true,
  showVideo: true,
};
export type Style = typeof defaults;
export const fresh = () => ({
  version: 1,
  motion: undefined as import("./motion").Plan | undefined,
  id: uid(),
  name: "Untitled project",
  assets: [] as Asset[],
  layers: [] as Layer[],
  audio: "",
  masterEnd: 0,
  beats: [] as number[],
  visual: "",
  lines: [] as Line[],
  transcript: [] as Line[],
  corrections: [] as { at: string; details: string }[],
  style: defaults,
  width: 1080,
  height: 1920,
  fps: 30,
  bitrate: 10,
  encoder: "auto",
  model: globalThis.localStorage?.getItem("defaultModel") || "base",
  device: "cpu",
  alignmentDevice: "cpu",
  compute: "int8",
  threads: 0,
  workers: 1,
  batch: 1,
  reuse: false,
  beam: 5,
  temperature: 0,
  prompt: "",
  vad: false,
  language: "zh",
  autoAlign: true,
  autoTranslate: false,
  provider: "DeepSeek",
  fallback: "",
  targets: ["Bengali", "English"],
  mode: "Natural",
  vocals: false,
  effects: null as Effects | null,
  stem: "audio",
  locked: false,
});
export type Project = ReturnType<typeof fresh>;
export function masterDuration(p: Project) {
  const source = p.assets.find((a) => a.id === p.audio)?.duration || 0;
  return p.masterEnd > 0 && p.masterEnd <= source ? p.masterEnd : source;
}
export function validateEnd(p: Project, end: number) {
  const source = p.assets.find((a) => a.id === p.audio)?.duration || 0;
  if (
    !Number.isSafeInteger(end) ||
    end < 100000 ||
    end > source ||
    [...p.lines, ...p.layers].some((l) => l.end > end)
  )
    throw Error(
      "End must be at least 100 ms, include every cue and clip and fit the audio.",
    );
  return end === source ? 0 : end;
}
type Store = {
  p: Project;
  past: Project[];
  future: Project[];
  edit: (change: Partial<Project>) => void;
  load: (p: Project) => void;
  undo: () => void;
  redo: () => void;
};
export const useStudio = create<Store>((set) => ({
  p: fresh(),
  past: [],
  future: [],
  edit: (change) =>
    set(({ p, past }) => ({
      p: {
        ...p,
        ...(change.audio !== undefined && change.audio !== p.audio
          ? { masterEnd: 0, beats: [] }
          : {}),
        ...change,
      },
      past: [...past.slice(-49), p],
      future: [],
    })),
  load: (p) =>
    set({
      p: { ...fresh(), ...p, style: { ...defaults, ...p.style } },
      past: [],
      future: [],
    }),
  undo: () =>
    set(({ p, past, future }) =>
      past.length
        ? { p: past.at(-1)!, past: past.slice(0, -1), future: [p, ...future] }
        : {},
    ),
  redo: () =>
    set(({ p, past, future }) =>
      future.length
        ? { p: future[0], past: [...past, p], future: future.slice(1) }
        : {},
    ),
}));
export const active = (s: Span, t: number) => s.start <= t && t < s.end;
export function retime(l: Line, start: number, end: number, duration: number) {
  if (
    start < 0 ||
    end > duration ||
    end - start < Math.max(10000, l.chars.length) ||
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end)
  )
    throw Error(
      "Timing must fit inside the audio and have a positive duration.",
    );
  const scale = (n: number) =>
    Math.round(start + ((n - l.start) * (end - start)) / (l.end - l.start));
  const map = <T extends Span>(c: T) => ({
    ...c,
    start: scale(c.start),
    end: scale(c.end),
  });
  const chars = l.chars.map((c) => ({
    ...map(c),
    source: "manual",
    confidence: undefined,
    locked: true,
  }));
  if (chars.some((c) => c.end <= c.start)) throw Error("Clip too short");
  return { ...l, start, end, chars, words: l.words.map(map) };
}
export function manualLine(text: string, start: number, end: number): Line {
  const id = uid(),
    parts = Array.from(
      new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(
        text.trim(),
      ),
      (x) => x.segment,
    );
  if (!parts.length || start < 0 || end - start < parts.length)
    throw Error("Enter lyrics and valid bounds");
  return {
    id,
    text: text.trim(),
    original: text.trim(),
    start,
    end,
    words: [],
    translations: {},
    locked: false,
    chars: parts.map((text, i) => ({
      id: uid(),
      lineId: id,
      text,
      pinyin: "",
      start: Math.round(start + (i * (end - start)) / parts.length),
      end: Math.round(start + ((i + 1) * (end - start)) / parts.length),
      source: "estimated",
      locked: false,
    })),
  };
}
export function sorted(lines: Line[]) {
  return [...lines].sort((a, b) => a.start - b.start);
}
