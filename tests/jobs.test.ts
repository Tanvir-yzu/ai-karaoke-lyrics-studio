import { afterEach, expect, test, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { pipeline, stage, stopJob } from "../src/jobs";
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
afterEach(() => {
  pipeline();
  vi.resetAllMocks();
});

test("repeated cancellation sends one stop and the next job can run", async () => {
  const events: string[] = [];
  vi.mocked(invoke).mockImplementation(async (command, params) => {
    const action =
      command === "job" ? (params as { action: string }).action : command;
    events.push(action);
    return action === "enqueue" ? "first" : true;
  });
  await stage("render", async () => {
    await Promise.all([stopJob(), stopJob()]);
    await stopJob();
  });
  expect(events).toEqual([
    "enqueue",
    "running",
    "cancelling",
    "cancel",
    "cancelled",
  ]);
  pipeline();
  await expect(stage("render", async () => 42)).resolves.toBe(42);
  expect(events.at(-1)).toBe("completed");
});

test("a late cancellation cannot dispatch a global stop for a finished job", async () => {
  vi.mocked(invoke).mockImplementation(async (_, params) => {
    const { action } = params as { action: string };
    return action === "enqueue" ? "first" : action !== "cancelling";
  });
  await stage("render", stopJob);
  expect(invoke).not.toHaveBeenCalledWith("cancel");
});
