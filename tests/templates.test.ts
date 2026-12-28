import { expect, it } from "vitest";
import { defaults } from "../src/model";
import { parseStyle } from "../src/portable";
import { modern } from "../src/templates";

it.each(Object.entries(modern))("round-trips the %s preset", (_, preset) => {
  const style = { ...defaults, ...preset };
  expect(parseStyle(JSON.parse(JSON.stringify(style)))).toEqual(style);
});

it("keeps legacy backgrounds plain", () => {
  expect(parseStyle({ gradient: true }).pattern).toBe("None");
  expect(() => parseStyle({ pattern: "invalid" })).toThrow();
});
