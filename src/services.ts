import { masterFor } from "./effects";
import { mix, type MediaMap } from "./Layers";
import { stage } from "./jobs";
import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import { masterDuration, type Project, type Asset, S } from "./model";
import { frameTime, paint } from "./paint";
export const project = <T = void>(action: string, data: unknown = {}) =>
  invoke<T>("project", { action, data });
export const worker = <T>(command: string, params: unknown = {}) =>
  ["status", "provider", "line", "test_cuda", "test_alignment_cuda"].includes(
    command,
  )
    ? invoke<T>("worker", { command, params })
    : stage(
        command,
        () => invoke<T>("worker", { command, params }),
        ["separate", "transcribe", "align", "pinyin"].includes(command),
        command === "download"
          ? (params as { model: string }).model
          : undefined,
      );
export const gateway = <T>(action: string, p: unknown, secret?: string) =>
  ["translate", "audio"].includes(action)
    ? stage(action, () => invoke<T>("gateway", { action, p }), true)
    : invoke<T>("gateway", { action, p, secret });
export const url = (a: Asset | undefined, stem?: string) =>
  a ? convertFileSrc(stem ? a.dir + "/" + stem + ".wav" : a.src) : undefined;
export type Status = {
  cpu: string;
  threads: number;
  ram: number;
  available: number;
  gpu: { name: string; used: number; total: number }[];
  cuda: number;
  compute: string[];
  modules: Record<string, boolean>;
  models: Record<
    string,
    { path: string; bytes: number; revision: string; managed: boolean } | null
  >;
  zh: boolean;
};
export async function ensureModel(
  model: string,
  busy?: (note: string) => void,
) {
  busy?.("Checking local model…");
  const { models } = await worker<Status>("status");
  if (models[model]) return true;
  const installed = Object.keys(models).filter((name) => models[name]);
  const alternative = installed.length
    ? "Cancel to select an installed model (" + installed.join(", ") + ")."
    : "Cancel to import a model in AI Model Manager.";
  if (
    !confirm(
      "Faster-Whisper " +
        model +
        " is missing or incomplete. Download and verify it from Hugging Face? This may use several GB.\n" +
        alternative,
    )
  )
    return false;
  busy?.("Downloading Faster-Whisper " + model + "…");
  const result = await worker<Status>("download", { model });
  if (!result.models[model])
    throw Error(
      "Model verification failed. Open AI Model Manager to check " +
        model +
        ".",
    );
  return true;
}
export function gpuFailure(error: unknown) {
  return /\b(?:cuda\w*|cublas\w*|cudnn\w*|nvrtc\w*|gpu|float16)\b/i.test(
    String(error),
  );
}
function ready(media: HTMLVideoElement, event: string) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => done(false), 15000);
    function done(ok: boolean) {
      clearTimeout(timer);
      media.onloadeddata = media.onseeked = media.onerror = null;
      if (ok) resolve();
      else reject(Error("Could not decode video frame"));
    }
    media.addEventListener(event, () => done(true), { once: true });
    media.onerror = () => done(false);
  });
}
export async function render(
  p: Project,
  progress: (label: string) => void,
  stop: () => boolean,
) {
  const sound = p.assets.find((a) => a.id === p.audio),
    visual = p.assets.find((a) => a.id === p.visual);
  if (!sound) throw Error("Select audio to export");
  const canvas = document.createElement("canvas");
  canvas.width = p.width;
  canvas.height = p.height;
  let image: HTMLImageElement | undefined, video: HTMLVideoElement | undefined;
  if (visual && p.style.showVideo) {
    if (visual.kind === "image") {
      image = new Image();
      image.crossOrigin = "anonymous";
      image.src = url(visual)!;
      await image.decode();
    } else {
      video = document.createElement("video");
      video.crossOrigin = "anonymous";
      video.muted = true;
      video.src = url(visual)!;
      await ready(video, "loadeddata");
    }
  }
  const sources: MediaMap = new Map();
  for (const l of p.layers) {
    if (
      !l.visible ||
      !["main", "image", "video", "background"].includes(l.kind)
    )
      continue;
    const a = p.assets.find((x) => x.id === l.asset);
    if (!a) throw Error("Missing layer media");
    if (a.kind === "image") {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = url(a)!;
      await img.decode();
      sources.set(l.id, img);
    } else {
      const vid = document.createElement("video");
      vid.crossOrigin = "anonymous";
      vid.muted = true;
      vid.src = url(a)!;
      await ready(vid, "loadeddata");
      sources.set(l.id, vid);
    }
  }
  progress("Loading caption fonts…");
  await loadFonts(p);
  const count = Math.ceil((masterDuration(p) * p.fps) / S);
  if (
    !(await invoke<boolean>("begin", {
      config: {
        asset: p.audio,
        duration: masterDuration(p),
        clips: mix(p),
        master: masterFor(p),
        width: p.width,
        height: p.height,
        encoder: p.encoder,
        fps: p.fps,
        bitrate: p.bitrate,
      },
    }))
  )
    return "";
  try {
    const start = performance.now();
    for (let i = 0; i < count; i++) {
      if (stop()) throw Error("Export cancelled");
      const t = frameTime(i, p.fps);
      if (video) {
        const time = (t / S) % video.duration;
        if (Math.abs(video.currentTime - time) > 0.0001) {
          const seek = ready(video, "seeked");
          video.currentTime = time;
          await seek;
        }
      }
      for (const l of p.layers) {
        const v = sources.get(l.id);
        if (!(v instanceof HTMLVideoElement) || t < l.start || t >= l.end)
          continue;
        const time = ((t - l.start + l.offset) / S) % v.duration;
        if (Math.abs(v.currentTime - time) > 0.0001) {
          const wait = ready(v, "seeked");
          v.currentTime = time;
          await wait;
        }
      }
      paint(canvas, p, t, image || video, false, sources);
      const blob = await new Promise<Blob>((res, rej) =>
        canvas.toBlob(
          (b) => (b ? res(b) : rej(Error("Frame encoding failed"))),
          "image/jpeg",
          0.97,
        ),
      );
      await invoke("frame", await blob.arrayBuffer());
      progress(
        "Encoding " +
          (i + 1) +
          " / " +
          count +
          " frames · " +
          Math.floor((performance.now() - start) / 1000) +
          " s",
      );
    }
  } catch (e) {
    await invoke("finish", { abort: true });
    throw e;
  }
  progress("Checking output streams…");
  return (await invoke<{ path: string }>("finish", { abort: false })).path;
}
export async function loadFonts(p: Project) {
  const content =
    p.lines
      .map(
        (l) =>
          l.text +
          l.chars.map((c) => c.pinyin).join("") +
          Object.values(l.translations).join(""),
      )
      .join("") || "中";
  await Promise.all(
    [
      p.style.font,
      ...new Set(
        Object.values(p.style.typography ?? {})
          .map((v) => v.font)
          .filter(Boolean),
      ),
      "Noto Sans Bengali",
      "Noto Sans Arabic",
    ].flatMap((f) =>
      [400, 700].map((w) =>
        document.fonts.load(w + ' 40px "' + f + '"', content).catch(() => {
          throw Error(
            "Could not load the local font " +
              f +
              " (" +
              w +
              "). Check the installed app files or select a different caption font.",
          );
        }),
      ),
    ),
  );
}
