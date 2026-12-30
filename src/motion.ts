import { z } from "zod";
import { uid, type Asset, type Line } from "./model";

const time = z.int().min(0).max(14400000);
const key = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const asset = z.string().regex(/^[a-f0-9]{64}$/);
const text = z.string().max(4000);
export const motifs = ["Orbit", "Forest", "Waves", "Growth", "Pulse"] as const;
const visual = z.strictObject({
  approvedTemplateId: z.enum(motifs),
  visualDescription: z.string().max(240),
  transition: z.enum(["Fade", "Cut", "Rise"]),
  animationParameters: z.strictObject({
    speed: z.number().min(0.1).max(4),
    zoom: z.number().min(1).max(2),
  }),
  styleProfile: z.strictObject({
    accent: z.string().regex(/^#[0-9a-f]{6}$/i),
    font: z.enum(["Arial", "Georgia", "Verdana"]),
    size: z.int().min(24).max(76),
  }),
  assetIds: z.array(asset).max(1),
  layers: z
    .array(z.enum(["Artwork", "Particles", "Waveform", "Captions"]))
    .max(4),
});
const scene = visual.extend({
  sceneId: key,
  startMs: time,
  endMs: time,
  transcriptSegmentIds: z.array(key).max(500),
  captionSettings: z.strictObject({
    translation: z.boolean(),
    pinyin: z.boolean(),
  }),
  confidence: z.number().min(0).max(1),
});
const segment = z.strictObject({
  id: key,
  startMs: time,
  endMs: time,
  original: text,
  text,
  translation: text,
  pinyin: text,
  confidence: z.number().min(0).max(1),
});
const track = z.strictObject({
  role: z.enum(["Original", "Voiceover", "Music", "SFX"]),
  asset,
  volume: z.int().min(0).max(200),
  mute: z.boolean(),
  solo: z.boolean(),
  start: time,
  end: time,
  offset: time,
  fade: time,
});
export type Track = z.infer<typeof track>;
export function mixMotion(p: Plan) {
  const [main] = p.tracks;
  if (
    p.tracks.length === 1 &&
    main.asset === p.audio &&
    !main.mute &&
    main.volume === 100 &&
    !main.start &&
    !main.offset &&
    !main.fade &&
    main.end === p.durationMs
  )
    return [];
  return p.tracks.map((t) => ({
    kind: "audio" as const,
    asset: t.asset,
    volume: t.mute || (!t.solo && p.tracks.some((x) => x.solo)) ? 0 : t.volume,
    start: t.start * 1000,
    end: t.end * 1000,
    offset: t.offset * 1000,
    fade: t.fade * 1000,
  }));
}
export function newTrack(
  a: Asset,
  role: Track["role"],
  duration: number,
): Track {
  return {
    role,
    asset: a.id,
    volume: 100,
    mute: false,
    solo: false,
    start: 0,
    end: Math.min(duration, Math.round(a.duration / 1000)),
    offset: 0,
    fade: 0,
  };
}
export const motionSchema = z.strictObject({
  version: z.literal(1),
  tracks: z.array(track).max(16),
  durationMs: time.positive(),
  audio: asset,
  language: z.string().max(40),
  renderer: z.enum(["Native", "HyperFrames"]),
  ratio: z.enum(["16:9", "9:16", "1:1"]),
  resolution: z.union([z.literal(720), z.literal(1080), z.literal(2160)]),
  fps: z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(60)]),
  transcript: z.array(segment).max(5000),
  scenes: z.array(scene).min(1).max(1500),
});
export type Plan = z.infer<typeof motionSchema>;
export type Scene = z.infer<typeof scene>;
export type Segment = z.infer<typeof segment>;
export function issues(p: Plan) {
  const out: string[] = [];
  p.scenes.forEach((s, i) => {
    const gap = s.startMs - (p.scenes[i - 1]?.endMs ?? 0);
    if (gap) out.push((gap > 0 ? "Gap" : "Overlap") + " before " + (i + 1));
    if (
      s.endMs <= s.startMs ||
      s.endMs > p.durationMs ||
      Math.round((s.endMs * p.fps) / 1000) <=
        Math.round((s.startMs * p.fps) / 1000)
    )
      out.push("Invalid boundary " + (i + 1));
    if (
      Math.abs(
        s.startMs - (Math.round((s.startMs * p.fps) / 1000) * 1000) / p.fps,
      ) > 1
    )
      out.push("Off frame " + (i + 1));
  });
  if (p.scenes.at(-1)?.endMs !== p.durationMs) out.push("End drift");
  return out;
}
export function repair(p: Plan): Plan {
  const edges = [
    0,
    ...p.scenes
      .slice(1)
      .map((s) =>
        Math.round((Math.round((s.startMs * p.fps) / 1000) * 1000) / p.fps),
      ),
    p.durationMs,
  ];
  return {
    ...p,
    scenes: p.scenes.map((s, i) => ({
      ...s,
      startMs: edges[i],
      endMs: edges[i + 1],
      transcriptSegmentIds: p.transcript
        .filter((t) => t.startMs < edges[i + 1] && t.endMs > edges[i])
        .map((t) => t.id),
    })),
  };
}
export function validate(data: unknown, assets: Asset[]) {
  const p = motionSchema.parse(data);
  const source = assets.find((a) => a.id === p.audio && a.audio);
  if (!source || Math.round(source.duration / 1000) !== p.durationMs)
    throw Error("Audio changed or unavailable");
  for (const t of p.tracks) {
    const a = assets.find((a) => a.id === t.asset && a.audio);
    if (
      !a ||
      t.end > p.durationMs ||
      t.end <= t.start ||
      t.offset + t.end - t.start > Math.round(a.duration / 1000) ||
      t.fade * 2 > t.end - t.start
    )
      throw Error("Check track duration and fades");
  }
  const ids = new Set(p.transcript.map((t) => t.id));
  if (
    ids.size !== p.transcript.length ||
    p.transcript.some((t) => t.endMs <= t.startMs || t.endMs > p.durationMs)
  )
    throw Error("Invalid transcript timing or IDs");
  if (
    new Set(p.scenes.map((s) => s.sceneId)).size !== p.scenes.length ||
    issues(p).some((x) => !x.startsWith("Off frame"))
  )
    throw Error("Review scene timing and IDs");
  for (const s of p.scenes)
    if (
      s.transcriptSegmentIds.some((id) => !ids.has(id)) ||
      s.assetIds.some(
        (id) => !assets.some((a) => a.id === id && a.kind === "image"),
      )
    )
      throw Error("Missing image or transcript reference");
  return p;
}
export function segments(lines: Line[], duration: number): Segment[] {
  return lines
    .flatMap((l) => {
      if (
        !l.words.length ||
        l.words
          .map((w) => w.text)
          .join("")
          .trim() !== l.text.trim() ||
        Object.keys(l.translations).length
      )
        return [l];
      const groups: Line[] = [];
      let first = 0;
      l.words.forEach((w, i) => {
        if (
          i !== l.words.length - 1 &&
          !/[,.!?\u3002\uff0c\uff01\uff1f]$/u.test(w.text) &&
          w.end - l.words[first].start < 4500000
        )
          return;
        const words = l.words.slice(first, i + 1),
          start = words[0].start,
          end = w.end;
        const text = words.map((w) => w.text).join("");
        groups.push({
          ...l,
          id: l.id + "-" + first,
          start,
          end,
          words,
          text,
          original: text,
          chars: l.chars.filter((c) => c.start >= start && c.start < end),
        });
        first = i + 1;
      });
      return groups;
    })
    .map((l) => ({
      id: l.id,
      original: l.original || l.text,
      text: l.text,
      startMs: Math.round(l.start / 1000),
      endMs: Math.min(duration, Math.round(l.end / 1000)),
      translation: Object.values(l.translations).join(" "),
      pinyin: l.chars
        .map((c) => c.pinyin)
        .filter(Boolean)
        .join(" "),
      confidence:
        l.words.reduce((n, w) => n + (w.probability ?? 0), 0) /
        Math.max(1, l.words.length),
    }));
}
export function scriptRows(script: string, duration: number) {
  const chunks =
    script
      .match(/[^.!?。！？\n]+[.!?。！？]*|[.!?。！？]+/gu)
      ?.filter((x) => x.trim()) ?? [];
  let t = 0;
  const length = chunks.join("").length;
  return chunks.map((original) => {
    const startMs = Math.round((duration * t) / length);
    t += original.length;
    return {
      id: uid(),
      original,
      text: original,
      startMs,
      endMs: Math.round((duration * t) / length),
      confidence: 0,
      pinyin: "",
      translation: "",
    };
  });
}
export function build(
  a: Asset,
  transcript: Segment[],
  language: string,
  seconds: number,
  assets: Asset[] = [],
): Plan {
  const durationMs = Math.round(a.duration / 1000);
  const scenes: Scene[] = [];
  const span = Math.round(Math.min(60, Math.max(1, seconds || 6)) * 1000);
  let startMs = 0;
  while (startMs < durationMs) {
    const goal = startMs + span;
    const cut = transcript
      .filter(
        (t) => t.startMs > goal - span * 0.45 && t.startMs < goal + span * 0.45,
      )
      .sort(
        (x, y) => Math.abs(x.startMs - goal) - Math.abs(y.startMs - goal),
      )[0];
    const endMs = durationMs - goal < 300 ? durationMs : (cut?.startMs ?? goal);
    const rows = transcript.filter(
      (t) => t.startMs < endMs && t.endMs > startMs,
    );
    const words = rows
      .map((t) => t.text)
      .join(" ")
      .toLowerCase();
    const motif = /water|rain|ocean|sea\b|river|海|水/.test(words)
      ? "Waves"
      : /forest|leaf|tree|nature|森林|树/.test(words)
        ? "Forest"
        : /grow|rise|chart|data|增长/.test(words)
          ? "Growth"
          : /star|planet|moon|space|星|月/.test(words)
            ? "Orbit"
            : "Pulse";
    const image = assets.find(
      (x) =>
        x.kind === "image" &&
        x.name
          .toLowerCase()
          .split(/\W+/)
          .some((w) => w.length > 2 && words.includes(w)),
    );
    scenes.push({
      sceneId: uid(),
      startMs,
      endMs,
      transcriptSegmentIds: rows.map((t) => t.id),
      approvedTemplateId: motif,
      visualDescription: motif,
      assetIds: image ? [image.id] : [],
      confidence:
        rows.reduce((n, r) => n + r.confidence, 0) / Math.max(1, rows.length),
      layers: ["Artwork", "Particles", "Waveform", "Captions"],
      captionSettings: { translation: true, pinyin: true },
      animationParameters: { speed: 1, zoom: 1.12 },
      transition: "Fade",
      styleProfile: { accent: "#61ead4", font: "Arial", size: 44 },
    });
    if (scenes.length > 1500)
      throw Error("Increase scene length to stay within 1500 scenes");
    startMs = endMs;
  }
  return repair({
    version: 1,
    audio: a.id,
    tracks: [newTrack(a, "Original", durationMs)],
    durationMs,
    language,
    transcript,
    scenes,
    ratio: "16:9",
    resolution: 720,
    fps: 30,
    renderer: "Native",
  });
}
export function applyReply(
  p: Plan,
  raw: string,
  assets: Asset[],
  index?: number,
) {
  if (typeof raw !== "string" || new TextEncoder().encode(raw).length > 128000)
    throw Error("Invalid or oversized planner response");
  const reply = z
    .strictObject({
      version: z.literal(1),
      scenes: z
        .array(visual.extend({ sceneId: key }))
        .length(index === undefined ? p.scenes.length : 1),
    })
    .parse(JSON.parse(raw));
  return validate(
    {
      ...p,
      scenes: p.scenes.map((s, i) => {
        if (index !== undefined && index !== i) return s;
        const patch = reply.scenes[index === undefined ? i : 0];
        if (patch.sceneId !== s.sceneId)
          throw Error("Planner changed scene order");
        return { ...s, ...patch };
      }),
    },
    assets,
  );
}
export function dimensions(p: Plan) {
  const short = p.resolution,
    long = (short * 16) / 9;
  return {
    width: p.ratio === "16:9" ? long : short,
    height: p.ratio === "9:16" ? long : short,
  };
}
export function beats(peaks: number[], duration: number) {
  const step = Math.max(1, Math.round((50 * peaks.length) / duration)),
    out: number[] = [];
  let avg = 0;
  for (let i = 0; i < peaks.length; i += step) {
    const energy = Math.max(...peaks.slice(i, i + step));
    const ms = Math.round((i * duration) / peaks.length);
    if (energy > Math.max(800, avg * 1.5) && ms - (out.at(-1) ?? -250) >= 250)
      out.push(ms);
    avg = avg * 0.8 + energy * 0.2;
  }
  return out;
}
