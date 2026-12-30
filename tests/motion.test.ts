import { test, expect } from "vitest";
import {
  validate,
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
test("local onset detection", () =>
  expect(beats([0, 23000, 0, 0, 12000], 1000)).toEqual([200, 800]));
