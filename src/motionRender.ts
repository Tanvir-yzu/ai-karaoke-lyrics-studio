import { invoke } from "@tauri-apps/api/core";
import { type Project } from "./model";
import { mixMotion, beats, validate, dimensions, type Plan } from "./motion";
import { motionPaint } from "./motionPaint.js";
import { render, url } from "./services";

export async function prepareMotion(p: Project, plan: Plan) {
  const checked = validate(plan, p.assets);
  const a = p.assets.find((a) => a.id === checked.audio)!;
  const images = new Map<string, HTMLImageElement>();
  for (const id of new Set(checked.scenes.flatMap((s) => s.assetIds))) {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = url(p.assets.find((x) => x.id === id))!;
    await image.decode();
    images.set(id, image);
  }
  const onsets = beats(a.peaks, checked.durationMs);
  return (canvas: HTMLCanvasElement, us: number) =>
    motionPaint(canvas, checked, us / 1000, a.peaks, onsets, images);
}
export async function exportMotion(
  p: Project,
  progress: (msg: string) => void,
  stop: () => boolean,
) {
  const plan = validate(p.motion, p.assets);
  const settings = {
    ...p,
    ...dimensions(plan),
    fps: plan.fps,
    bitrate: plan.resolution === 2160 ? 45 : 10,
    audio: plan.audio,
    masterEnd: 0,
    visual: "",
    effects: null,
    stem: "audio",
    layers: [],
    encoder: "auto",
  };
  if (plan.renderer === "HyperFrames") {
    const peaks = p.assets.find((a) => a.id === plan.audio)!.peaks;
    return invoke<string>("hyperframes", {
      plan,
      peaks,
      onsets: beats(peaks, plan.durationMs),
      clips: mixMotion(plan),
    });
  }
  const draw = await prepareMotion(p, plan);
  if (stop()) throw Error("Cancelled");
  return render(settings, progress, stop, draw, mixMotion(plan));
}
