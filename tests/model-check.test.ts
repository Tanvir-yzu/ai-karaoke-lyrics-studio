import { test, expect, vi, afterEach } from "vitest";
import { ensureModel, gpuFailure } from "../src/services";
import { invoke } from "@tauri-apps/api/core";
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
  convertFileSrc: vi.fn(),
}));
vi.mock("../src/jobs", () => ({
  stage: (_name: string, fn: () => unknown) => fn(),
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

test("missing Medium offers installed alternatives and cancellation stays offline", async () => {
  const choice = vi.fn(() => false);
  vi.stubGlobal("confirm", choice);
  vi.mocked(invoke).mockResolvedValueOnce({
    models: { base: {}, small: {}, medium: null },
  });
  expect(await ensureModel("medium")).toBe(false);
  expect(choice).toHaveBeenCalledWith(expect.stringContaining("base, small"));
  expect(invoke).toHaveBeenCalledTimes(1);
});
test("approved Medium download checks the installed result", async () => {
  vi.stubGlobal("confirm", () => true);
  vi.mocked(invoke)
    .mockResolvedValueOnce({ models: { medium: null } })
    .mockResolvedValueOnce({ models: { medium: {} } });
  expect(await ensureModel("medium")).toBe(true);
  expect(invoke).toHaveBeenLastCalledWith("worker", {
    command: "download",
    params: { model: "medium" },
  });
});
test("cached models require no prompt or download", async () => {
  vi.mocked(invoke).mockResolvedValueOnce({ models: { medium: {} } });
  expect(await ensureModel("medium")).toBe(true);
  expect(invoke).toHaveBeenCalledTimes(1);
});
test("CPU retries are reserved for GPU errors", () => {
  expect(
    gpuFailure(
      "LocalEntryNotFoundError: Cannot find an appropriate cached snapshot folder",
    ),
  ).toBe(false);
  expect(gpuFailure("No speech detected")).toBe(false);
  expect(gpuFailure("CUDA failed with error out of memory")).toBe(true);
  expect(gpuFailure("cublas64_12.dll missing")).toBe(true);
});
