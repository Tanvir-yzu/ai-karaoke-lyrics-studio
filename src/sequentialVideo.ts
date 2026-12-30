import { createFile, DataStream, MP4BoxBuffer } from "mp4box";

// Read only the MP4 index and a bounded window of compressed video at a time.
function reader(url: string) {
  let start = 0,
    bytes = new Uint8Array(0);
  return async (offset: number, size = 0) => {
    if (offset < start || offset + Math.max(1, size) > start + bytes.length) {
      const end = offset + Math.max(1024 * 1024, size) - 1;
      const response = await fetch(url, {
        headers: { Range: "bytes=" + offset + "-" + end },
      });
      if (
        response.status !== 206 ||
        !response.headers
          .get("Content-Range")
          ?.startsWith("bytes " + offset + "-")
      ) {
        await response.body?.cancel();
        throw Error("Range reading unavailable");
      }
      bytes = new Uint8Array(await response.arrayBuffer());
      start = offset;
    }
    if (!bytes.length || offset + size > start + bytes.length)
      throw Error("Incomplete video sample");
    return bytes.subarray(
      offset - start,
      size ? offset - start + size : undefined,
    );
  };
}

export async function sequentialVideo(video: HTMLVideoElement) {
  const read = reader(video.src);
  const file = createFile(false);
  let offset = 0;
  for (let n = 0; n < 24 && !file.moov; n++) {
    const part = await read(offset);
    const next = file.appendBuffer(
      MP4BoxBuffer.fromArrayBuffer(part.slice().buffer, offset),
    );
    if (next <= offset) break;
    offset = next;
  }
  if (!file.moov) throw Error("No video index");
  const track = file.getInfo().videoTracks[0];
  const samples = file.getTrackSamplesInfo(track.id);
  const first = samples[0];
  if (
    !track.codec.startsWith("avc1.") ||
    !first?.is_sync ||
    !("avcC" in first.description) ||
    !first.description.avcC ||
    track.video?.width !== video.videoWidth ||
    track.video.height !== video.videoHeight ||
    (track.edits?.length ?? 0) > 1 ||
    (track.edits?.[0]?.media_time ?? first.cts) !== first.cts ||
    Math.abs(track.samples_duration / track.timescale - video.duration) > 0.05
  )
    throw Error("Use browser video seeking");
  const stream = new DataStream();
  (first.description.avcC as { write(s: DataStream): void }).write(stream);
  const config: VideoDecoderConfig = {
    codec: track.codec,
    description: stream.buffer.slice(8),
    codedWidth: video.videoWidth,
    codedHeight: video.videoHeight,
    hardwareAcceleration: "prefer-hardware",
  };
  if (!(await VideoDecoder.isConfigSupported(config)).supported)
    config.hardwareAcceleration = "no-preference";
  let error: DOMException | undefined;
  const frames: VideoFrame[] = [];
  let wake: (() => void) | undefined;
  const decoder = new VideoDecoder({
    output: (frame) => {
      frames.push(frame);
      wake?.();
    },
    error: (e) => {
      error = e;
      wake?.();
    },
  });
  decoder.configure(config);
  let cursor = 0,
    last = -1;
  const clear = () => {
    for (const f of frames.splice(0)) f.close();
  };
  async function next() {
    while (!frames.length) {
      if (error) throw error;
      if (cursor === samples.length) return;
      if (decoder.decodeQueueSize > 4) {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(
            () => reject(Error("Video decoder stalled")),
            3000,
          );
          wake = () => {
            clearTimeout(timer);
            resolve();
          };
          decoder.ondequeue = wake;
        });
        decoder.ondequeue = null;
        wake = undefined;
        continue;
      }
      const sample = samples[cursor++];
      decoder.decode(
        new EncodedVideoChunk({
          type: sample.is_sync ? "key" : "delta",
          timestamp: Math.round(
            ((sample.cts - first.cts) * 1e6) / track.timescale,
          ),
          data: await read(sample.offset, sample.size),
        }),
      );
      if (cursor === samples.length) await decoder.flush();
    }
  }
  let current: VideoFrame | undefined;
  return {
    async at(seconds: number) {
      const t = Math.round((seconds % video.duration) * 1e6);
      if (t < last || (last < 0 && t > 1000000)) {
        decoder.reset();
        clear();
        current?.close();
        current = undefined;
        cursor = samples.findLastIndex(
          (s) => s.is_sync && (s.cts - first.cts) * 1e6 <= t * track.timescale,
        );
        if (cursor < 0) throw Error("No keyframe");
        decoder.configure(config);
      }
      last = t;
      await next();
      while (frames.length && frames[0].timestamp <= t) {
        current?.close();
        current = frames.shift();
        await next();
      }
      if (!current || error) throw error ?? Error("Missing frame");
      return current;
    },
    close() {
      if (decoder.state !== "closed") decoder.close();
      clear();
      current?.close();
    },
  };
}
