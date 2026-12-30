import { test, expect } from "vitest";
import {
  validate,
  mixMotion,
  segments,
  build,
  scriptRows,
  applyReply,
  issues,
  repair,
  dimensions,
  beats,
} from "../src/motion";
import { fresh, useStudio, type Asset } from "../src/model";
const audio = {
  id: "a".repeat(64),
  kind: "audio",
  duration: 8013000,
  audio: {},
} as Asset;
const assets = [audio];
const p = build(audio, scriptRows("Moon. Water. Trees.", 8013), "en", 3);
test("exact coverage, frame alignment and legacy project reopen", () => {
  expect(issues(p)).toEqual([]);
  expect(p.scenes.at(-1)?.endMs).toBe(8013);
  expect(dimensions({ ...p, ratio: "9:16" })).toEqual({
    width: 720,
    height: 1280,
  });
  useStudio.getState().load(JSON.parse(JSON.stringify(fresh())));
  expect(useStudio.getState().p.motion).toBeUndefined();
  expect(validate(JSON.parse(JSON.stringify(p)), assets)).toEqual(p);
});
test("review repairs without modifying source captions", () => {
  const bad = structuredClone(p);
  bad.scenes[0].endMs += 5;
  expect(issues(bad)[0]).toContain("Overlap");
  expect(() => validate(bad, assets)).toThrow();
  expect(repair(bad)).toEqual(p);
  expect(bad.scenes).not.toEqual(p.scenes);
});
const {
  sceneId,
  animationParameters,
  styleProfile,
  assetIds,
  layers,
  transition,
  visualDescription,
} = p.scenes[0];
const patch = {
  sceneId,
  animationParameters,
  styleProfile,
  assetIds,
  layers,
  transition,
  visualDescription,
  approvedTemplateId: "Waves",
};
const reply = (extra: object) =>
  JSON.stringify({ version: 1, scenes: [{ ...patch, ...extra }] });
test("regenerate visual only", () => {
  const next = applyReply(p, reply({}), assets, 0);
  expect(next.scenes[0].approvedTemplateId).toBe("Waves");
  expect(next.scenes.slice(1)).toEqual(p.scenes.slice(1));
  expect(next.transcript).toEqual(p.transcript);
});
test("reject malformed instructions, paths, IDs and bounds", () => {
  for (const raw of [
    "{",
    "x".repeat(128001),
    ...[
      { sceneId: "other" },
      { endMs: 99 },
      { javascript: "exec()" },
      { approvedTemplateId: "<script>" },
      { assetIds: ["../key"] },
      { assetIds: [audio.id] },
      { animationParameters: { speed: 90, zoom: 1 } },
    ].map(reply),
  ])
    expect(() => applyReply(p, raw, assets, 0)).toThrow();
});
test("unaltered sound bypasses mixer, solo and fades reach FFmpeg", () => {
  expect(mixMotion(p)).toEqual([]);
  const music = {
    ...p.tracks[0],
    role: "Music" as const,
    solo: true,
    start: 100,
    fade: 200,
  };
  const mixed = validate({ ...p, tracks: [...p.tracks, music] }, assets);
  expect(mixMotion(mixed).map((c) => c.volume)).toEqual([0, 100]);
  expect(mixMotion(mixed)[1]).toMatchObject({ start: 100000, fade: 200000 });
  expect(() =>
    validate({ ...p, tracks: [{ ...music, fade: 6000 }] }, assets),
  ).toThrow();
});
test("a single Whisper segment preserves word boundaries when split at punctuation", () => {
  const words = ["Moon,", " waves."].map((text, i) => ({
    id: String(i),
    text,
    start: i * 1e6,
    end: i * 1e6 + 900000,
    probability: 0.7,
  }));
  const cues = segments(
    [
      {
        id: "row",
        words,
        text: "Moon, waves.",
        original: "Moon, waves.",
        start: 0,
        end: 1900000,
        chars: [],
        translations: {},
        locked: false,
      },
    ],
    2000,
  );
  expect(cues.map((c) => c.startMs)).toEqual([0, 1000]);
  expect(cues.map((c) => c.original).join("")).toEqual("Moon, waves.");
  expect(cues.every((c) => c.confidence === 0.7)).toBe(true);
});
test("invalid captions, unsafe projects and clock drift", () => {
  const bad = structuredClone(p);
  bad.transcript[0].endMs = 0;
  expect(() => validate(bad, assets)).toThrow();
  expect(() => validate({ ...p, version: 2 }, assets)).toThrow();
  expect(() => validate({ ...p, audio: "../disk" }, assets)).toThrow();
  const gap = structuredClone(p);
  gap.scenes[1].startMs += 8;
  expect(issues(gap).join(" ")).toMatch(/Gap.*Off frame/);
  expect(issues(repair(gap))).toEqual([]);
});
test("local onset detection", () =>
  expect(beats([0, 23000, 0, 0, 12000], 1000)).toEqual([200, 800]));
