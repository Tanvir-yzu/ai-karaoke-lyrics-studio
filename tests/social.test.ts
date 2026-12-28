import { expect, it } from "vitest";
import { detect, insertion, transferText, type Plan } from "../src/Social";
import {
  defaults,
  fresh,
  manualLine,
  useStudio,
  type Asset,
} from "../src/model";
import { portable } from "../src/portable";
import { modern } from "../src/templates";

it("detects the host instead of keywords in paths or query strings", () => {
  expect(detect("https://youtu.be/abc")).toBe("YouTube");
  expect(detect("https://instagram.com/reel/abc?youtube.com")).toBe(
    "Instagram",
  );
  expect(detect("https://facebook.com.evil.example/videos")).toBe("");
  expect(detect("http://facebook.com/reel/abc")).toBe("");
});
it("displays only measured progress", () => {
  expect(
    transferText({
      progress: { stream: 1, count: 2, bytes: 100, total: 400, speed: 10 },
    }),
  ).toContain("25%");
  expect(
    transferText({ progress: { stream: 1, count: 1, bytes: 100, speed: 10 } }),
  ).not.toContain("%");
});
const a: Asset = {
  id: "a".repeat(64),
  name: "花.mp4",
  dir: "assets",
  thumb: "thumb.jpg",
  src: "preview.mp4",
  kind: "video",
  peaks: [3],
  duration: 5000000,
  audio: { codec_name: "aac", sample_rate: "44100", channels: 2 },
  video: { width: 1280, height: 720, r_frame_rate: "30/1" },
  format: { size: "4500", bit_rate: "10000" },
};
const plan: Plan = {
  style: { ...defaults, ...modern["Polar Lights"] },
  ratio: "4:5",
  fit: "Fit",
  insert: true,
  transcribe: false,
  separate: false,
  align: false,
  pinyin: false,
  translate: false,
  highlight: true,
  save: true,
};
it("inserts on both timeline tracks, persists, deduplicates and undoes", () => {
  const p = fresh();
  p.lines = [{ ...manualLine("你好", 0, 3000000), locked: true }];
  const store = useStudio.getState();
  store.load(p);
  store.edit(insertion(p, a, plan));
  const q = portable(JSON.parse(JSON.stringify(useStudio.getState().p)));
  expect([
    q.audio,
    q.visual,
    q.width,
    q.height,
    q.style.pattern,
    q.style.showVideo,
    q.style.fit,
  ]).toEqual([a.id, a.id, 1080, 1350, "Aurora", true, "Fit"]);
  expect(q.lines[0].locked).toBe(true);
  expect(insertion(q, a, plan).assets).toHaveLength(1);
  store.undo();
  expect(useStudio.getState().p.audio).toBe("");
  store.redo();
  expect(useStudio.getState().p.visual).toBe(a.id);
});
it("library-only preserves composition", () => {
  const p = fresh();
  expect(insertion(p, a, { ...plan, insert: false })).toEqual({
    ...p,
    assets: [a],
  });
});
