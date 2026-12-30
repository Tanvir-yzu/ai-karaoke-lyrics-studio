import { afterEach, expect, test, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { fresh, type Asset } from "../src/model";
import { render } from "../src/services";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
  convertFileSrc: vi.fn(),
}));
vi.mock("../src/paint", () => ({
  paint: vi.fn(),
  frameTime: (n: number) => n,
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function fixture() {
  const p = fresh();
  p.audio = "song";
  p.assets = [{ id: p.audio, duration: 200000 } as Asset];
  let snapshots = 0;
  const writes: number[] = [];
  let cancelled = false;
  vi.stubGlobal("document", {
    fonts: { load: async () => [] },
    createElement: () => ({
      toBlob: (done: (blob: Blob) => void) => {
        const n = ++snapshots;
        // Force the first snapshot to finish after the second and third.
        setTimeout(
          () => done(new Blob([new Uint8Array([n])])),
          n === 1 ? 10 : 0,
        );
      },
    }),
  });
  vi.mocked(invoke).mockImplementation(async (cmd, body) => {
    if (cmd === "encoders") return ["libx264", "h264_nvenc"];
    if (cmd === "begin") return true;
    if (cmd === "finish") return { path: "test.mp4" };
    if (cmd === "frame") {
      const index = new Uint8Array(body as ArrayBuffer)[0];
      if (index === 1) expect(snapshots).toBe(3);
      writes.push(index);
      if (cancelled) throw Error("late write");
    }
  });
  return {
    p,
    writes,
    stop: () => cancelled,
    cancel: () => {
      cancelled = true;
    },
  };
}
test("export sends concurrent snapshots in order and drains before validation", async () => {
  const { p, writes, stop } = fixture();
  const progress = vi.fn();
  expect(await render(p, progress, stop)).toBe("test.mp4");
  expect(invoke).toHaveBeenCalledWith("begin", {
    config: expect.objectContaining({ encoder: "h264_nvenc_p2" }),
  });
  expect(writes).toEqual([1, 2, 3, 4, 5, 6]);
  expect(progress).toHaveBeenLastCalledWith(
    expect.any(String),
    expect.objectContaining({ completed: 6, total: 6, checking: true }),
  );
  expect(invoke).toHaveBeenLastCalledWith("finish", { abort: false });
});
test("cancelling queued snapshots aborts the output without more writes", async () => {
  const { p, writes, stop, cancel } = fixture();
  const pending = render(p, vi.fn(), stop);
  await new Promise((resolve) => setTimeout(resolve, 1));
  cancel();
  await expect(pending).rejects.toThrow("Export cancelled");
  expect(writes).toEqual([]);
  expect(invoke).toHaveBeenLastCalledWith("finish", { abort: true });
});
