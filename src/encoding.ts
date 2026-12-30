import type { Project } from "./model";
import { frameTime } from "./paint";

export const nvModes = {
  h264_nvenc_p1: "P1 · Ultra fast",
  h264_nvenc_p2: "P2 · Fast",
  h264_nvenc_p4: "P4 · Balanced",
  h264_nvenc_p6: "P6 · Quality",
};

export function autoEncoder(codecs: string[]) {
  return (
    ["h264_nvenc", "h264_qsv", "h264_amf", "libx264", "libx265"].find((c) =>
      codecs.includes(c),
    ) ?? ""
  );
}

function config(p: Project): VideoEncoderConfig {
  return {
    codec:
      p.width * p.height * p.fps > 1920 * 1080 * 60
        ? "avc1.640034"
        : "avc1.64002a",
    width: p.width,
    height: p.height,
    bitrate: p.bitrate * 1e6,
    framerate: p.fps,
    hardwareAcceleration: "prefer-hardware",
    latencyMode: "realtime",
    avc: { format: "annexb" },
  };
}

export async function canEncodeDirect(p: Project) {
  if (typeof VideoEncoder === "undefined") return false;
  try {
    return !!(await VideoEncoder.isConfigSupported(config(p))).supported;
  } catch {
    return false;
  }
}

// Hardware H.264 output goes straight to the muxer. Reject reordered or
// missing packets because the raw Annex B pipe represents a fixed frame clock.
export async function encodeDirect(
  p: Project,
  canvas: HTMLCanvasElement,
  count: number,
  draw: (i: number) => Promise<void>,
  write: (bytes: ArrayBuffer, index: number) => Promise<void>,
  stop: () => boolean,
) {
  let failure: Error | undefined;
  let received = 0,
    written = 0;
  let tail = Promise.resolve();
  const fail = (e: unknown) => {
    failure ??= e instanceof Error ? e : Error(String(e));
  };
  const encoder = new VideoEncoder({
    error: fail,
    output: (chunk) => {
      const index = received++;
      if (
        chunk.timestamp !== frameTime(index, p.fps) ||
        (index === 0 && chunk.type !== "key")
      ) {
        fail("Unexpected video timing. Retry with Auto.");
        return;
      }
      const bytes = new ArrayBuffer(chunk.byteLength);
      chunk.copyTo(bytes);
      tail = tail
        .then(async () => {
          if (failure || stop()) return;
          await write(bytes, index);
          written++;
        })
        .catch(fail);
    },
  });
  function check() {
    if (failure) throw failure;
    if (stop()) throw Error("Export cancelled");
  }
  try {
    encoder.configure(config(p));
    for (let i = 0; i < count; i++) {
      check();
      if (i - written >= 12) {
        await encoder.flush();
        await tail;
        check();
        if (written !== i) throw Error("Missing video frame. Retry with Auto.");
      }
      await draw(i);
      check();
      const frame = new VideoFrame(canvas, {
        timestamp: frameTime(i, p.fps),
        duration: frameTime(i + 1, p.fps) - frameTime(i, p.fps),
      });
      try {
        encoder.encode(frame, { keyFrame: i % (p.fps * 2) === 0 });
      } finally {
        frame.close();
      }
    }
    await encoder.flush();
    await tail;
    check();
    if (written !== count) throw Error("Incomplete video. Retry with Auto.");
  } finally {
    if (encoder.state !== "closed") encoder.close();
    await tail;
  }
}
