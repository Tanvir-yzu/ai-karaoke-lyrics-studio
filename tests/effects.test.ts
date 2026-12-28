import { it, expect } from "vitest";
import { effectSettings, flat, masterFor, presets } from "../src/effects";
import { fresh, useStudio } from "../src/model";
import { portable } from "../src/portable";

it("preserves effects with project history and portable files", () => {
  const store = useStudio.getState();
  const p = fresh();
  store.load(p);
  expect(masterFor(p)).toBeNull();
  store.edit({ effects: presets["Warm mix"] });
  const saved = portable(JSON.parse(JSON.stringify(useStudio.getState().p)));
  expect(masterFor(saved)).toEqual({ ...presets["Warm mix"], stem: "audio" });
  store.undo();
  expect(useStudio.getState().p.effects).toBeNull();
  store.redo();
  expect(useStudio.getState().p.effects).toEqual(saved.effects);
  expect(portable({ ...p, effects: undefined }).effects).toBeNull();
});
it("validates preset ranges before rendering", () => {
  for (const settings of Object.values(presets))
    expect(effectSettings.parse(settings)).toEqual(settings);
  expect(() => effectSettings.parse({ ...flat, ratio: 25 })).toThrow();
  expect(() => effectSettings.parse({ ...flat, highpass: "filter" })).toThrow();
});
