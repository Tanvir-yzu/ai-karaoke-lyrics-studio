import { test, expect, vi, afterEach } from "vitest";
import {
  autoEncoder,
  canEncodeDirect,
  encodeDirect,
  nvModes,
} from "../src/encoding";
import { fresh, manualLine } from "../src/model";
import { lyricKey } from "../src/paint";
import { renderPreset } from "../src/jobs";

afterEach(() => vi.unstubAllGlobals());

test("automatic selection only uses probed encoders and retains CPU fallback", () => {
  expect(autoEncoder(["libx264", "h264_qsv", "h264_nvenc"])).toBe("h264_nvenc");
  expect(autoEncoder(["libx264", "h264_amf"])).toBe("h264_amf");
  expect(autoEncoder(["libx264"])).toBe("libx264");
  expect(autoEncoder([])).toBe("");
  for (const encoder of [...Object.keys(nvModes), "direct_h264"]) {
    expect(renderPreset.parse({ ...fresh(), encoder }).encoder).toBe(encoder);
  }
});

test("lyric snapshots expire across highlight changes and bypass animated frames", () => {
  const p = fresh();
  p.lines = [manualLine("abc", 0, 3000000)];
  p.style = { ...p.style, mode: "Box" };
  const key = (t: number, pos = 0) => lyricKey(p, t, pos, new Set(["hanzi"]));
  expect(key(1000)).toBeDefined();
  expect(key(1000)).toBe(key(2000));
  expect(key(1100000)).not.toBe(key(1000));
  expect(key(1000, 0.5)).toBeUndefined();
  for (const mode of ["Fill", "Fade"]) {
    p.style.mode = mode;
    expect(key(1000)).toBeUndefined();
  }
});

test("direct mode is unavailable without WebCodecs", async () => {
  vi.stubGlobal("VideoEncoder", undefined);
  expect(await canEncodeDirect(fresh())).toBe(false);
});

test("direct export rejects a missing output frame and releases hardware", async () => {
  const close = vi.fn();
  vi.stubGlobal(
    "VideoEncoder",
    class {
      configure() {}
      encode() {}
      async flush() {}
      close = close;
    },
  );
  vi.stubGlobal(
    "VideoFrame",
    class {
      close() {}
    },
  );
  await expect(
    encodeDirect(
      fresh(),
      {} as HTMLCanvasElement,
      2,
      async () => {},
      async () => {},
      () => false,
    ),
  ).rejects.toThrow("Incomplete video");
  expect(close).toHaveBeenCalledOnce();
});
