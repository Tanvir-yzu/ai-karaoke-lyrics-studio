import { test, expect } from "vitest";
import {
  fresh,
  masterDuration,
  validateEnd,
  type Asset,
  type Layer,
} from "../src/model";
import { snapTo, transfer } from "../src/Layers";
test("cross lane keeps source and ID and rejects incompatible or locked targets", () => {
  const l = { kind: "audio", id: "a", offset: 200 } as Layer;
  expect(transfer(l, { ...l, id: "b" })).toMatchObject({
    id: "a",
    offset: 200,
    lane: "b",
  });
  expect(() => transfer(l, { ...l, kind: "main" })).toThrow();
  expect(() => transfer(l, { ...l, locked: true })).toThrow();
  expect(snapTo(105, [], 20, 10, [100])).toBe(100);
});
test("master end protects content", () => {
  const p = {
    ...fresh(),
    audio: "a",
    assets: [{ id: "a", duration: 2000000 } as Asset],
    layers: [{ end: 800000 } as Layer],
  };
  expect(() => validateEnd(p, 500000)).toThrow();
  expect(() => validateEnd(p, 3000000)).toThrow();
  p.masterEnd = validateEnd(p, 1000000);
  expect(masterDuration(p)).toBe(1000000);
});
