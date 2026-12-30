import { encodeDirect, canEncodeDirect, autoEncoder } from "./encoding";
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
export type FrameStats = {
  completed: number;
  total: number;
  seconds: number;
  checking?: boolean;
};

function capture(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error("Frame encoding failed"))),
      "image/jpeg",
      0.97,
    ),
  ).then((blob) => blob.arrayBuffer());
}

async function seekFrame(video: HTMLVideoElement, seconds: number) {
  const time = seconds % video.duration;
  if (Math.abs(video.currentTime - time) <= 0.0001) return;
  const seek = ready(video, "seeked");
  video.currentTime = time;
  await seek;
}

export async function render(
  p: Project,
  progress: (label: string, stats?: FrameStats) => void,
  stop: () => boolean,
  motionFrame?: (canvas: HTMLCanvasElement, us: number) => void,
  motionMix?: ReturnType<typeof mix>,
) {
  const sound = p.assets.find((a) => a.id === p.audio),
    visual = p.assets.find((a) => a.id === p.visual);
  if (!sound) throw Error("Select audio to export");
  if (p.encoder === "auto") {
    const selected = autoEncoder(
      await invoke<string[]>(
        "encoders",
        motionFrame
          ? { width: p.width, height: p.height, fps: p.fps }
          : undefined,
      ),
    );
    if (!selected) throw Error("No working video encoder");
    p = {
      ...p,
      encoder: selected === "h264_nvenc" ? "h264_nvenc_p2" : selected,
    };
  }
  const cache = {};
  const direct = p.encoder === "direct_h264";
  if (direct && !(await canEncodeDirect(p)))
    throw Error(
      "Direct GPU unavailable. Choose Auto in Export Quality Center.",
    );
  const canvas = document.createElement("canvas");
  canvas.width = p.width;
  canvas.height = p.height;
  let image: HTMLImageElement | undefined, video: HTMLVideoElement | undefined;
  if (visual && p.style.showVideo && !p.layers.some((l) => l.kind === "main")) {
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
      (l.kind === "main" && !p.style.showVideo) ||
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
        motion: !!motionFrame,
        clips: motionMix ?? mix(p),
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
  const start = performance.now();
  let lastUpdate = start;
  const stats = (completed: number) => ({
    completed,
    total: count,
    seconds: (performance.now() - start) / 1000,
  });
  const videos = p.layers.flatMap((layer) => {
    const source = sources.get(layer.id);
    return source instanceof HTMLVideoElement ? [{ layer, source }] : [];
  });
  // Snapshot on the drawing thread, then overlap JPEG work and seeks with
  // the previous write. Only one write can own the FFmpeg pipe at a time.
  const pending: Promise<void>[] = [];
  let previous = Promise.resolve();
  let failure: Error | undefined;
  const depth = p.width * p.height > 3840 * 1080 ? 2 : 3;
  type Reader = Awaited<
    ReturnType<typeof import("./sequentialVideo").sequentialVideo>
  >;
  const primary = video ?? videos.find((v) => v.layer.kind === "main")?.source;
  const frames = new Map<
    string,
    HTMLVideoElement | HTMLImageElement | VideoFrame
  >(sources);
  let reader: Reader | undefined;
  async function sourceFrame(source: HTMLVideoElement, seconds: number) {
    if (reader && source === primary) {
      try {
        return await reader.at(seconds);
      } catch {
        reader.close();
        reader = undefined;
      }
    }
    await seekFrame(source, seconds);
    return source;
  }
  async function draw(i: number) {
    const t = frameTime(i, p.fps);
    if (motionFrame) return motionFrame(canvas, t);
    const main = video ? sourceFrame(video, t / S) : image;
    const seeks = videos.map(async ({ layer, source }) => {
      if (t >= layer.start && t < layer.end)
        frames.set(
          layer.id,
          await sourceFrame(source, (t - layer.start + layer.offset) / S),
        );
    });
    const [visualFrame] = await Promise.all([main, ...seeks]);
    paint(canvas, p, t, visualFrame, false, frames, cache);
  }
  async function write(bytes: ArrayBuffer, i: number) {
    await invoke("frame", bytes);
    const now = performance.now();
    if (now - lastUpdate >= 350 || i === count - 1) {
      lastUpdate = now;
      progress("Encoding " + (i + 1) + " / " + count + " frames", stats(i + 1));
    }
  }
  try {
    progress("Encoding 0 / " + count + " frames", stats(0));
    if (primary && typeof VideoDecoder !== "undefined") {
      try {
        reader = await (
          await import("./sequentialVideo")
        ).sequentialVideo(primary);
      } catch {
        /* Unsupported containers use the existing frame-accurate seek path. */
      }
    }
    if (direct) await encodeDirect(p, canvas, count, draw, write, stop);
    else {
      for (let i = 0; i < count; i++) {
        if (pending.length >= depth) await pending.shift();
        if (failure) throw failure;
        if (stop()) throw Error("Export cancelled");
        await draw(i);
        previous = Promise.all([previous, capture(canvas)])
          .then(async ([, bytes]) => {
            if (failure || stop()) return;
            await write(bytes, i);
          })
          .catch((error) => {
            failure ??= error instanceof Error ? error : Error(String(error));
          });
        pending.push(previous);
      }
      await previous;
      if (failure) throw failure;
      if (stop()) throw Error("Export cancelled");
    }
  } catch (e) {
    failure = e instanceof Error ? e : Error(String(e));
    await Promise.all(pending);
    await invoke("finish", { abort: true });
    throw e;
  } finally {
    reader?.close();
  }
  progress("Checking output streams…", { ...stats(count), checking: true });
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
      .join("") || "ä¸­";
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
