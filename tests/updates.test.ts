import { it, expect, vi } from "vitest";
import {
  newer,
  detect,
  repo,
  exclusive,
  saveBeforeUpgrade,
  installWithResume,
  takeResumeProject,
  progress,
} from "../src/updatePolicy";
it("resumes only once after an upgrade and clears cancelled or unchanged installs", async () => {
  const data = new Map<string, string>();
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
    removeItem: (k: string) => data.delete(k),
  } as unknown as Storage;
  const install = async () => {};
  await installWithResume(storage, "first", install);
  expect(takeResumeProject(storage, "next")).toBe("first");
  expect(takeResumeProject(storage, "next")).toBeNull();
  await installWithResume(storage, "second", install);
  expect(takeResumeProject(storage)).toBeNull();
  await expect(
    installWithResume(storage, "third", async () => {
      throw Error("cancelled");
    }),
  ).rejects.toThrow("cancelled");
  expect(takeResumeProject(storage, "next")).toBeNull();
});
function manifest(version = "1.0.0") {
  return {
    version,
    pub_date: "2026-12-29T02:00:00Z",
    notes: "new",
    platforms: {
      "windows-x86_64": {
        url:
          repo +
          "/releases/download/v" +
          version +
          "/KaraFlow_" +
          version +
          "_x64-setup.exe",
        signature: "fixture",
      },
    },
  };
}
it("compares numeric version parts and release channels", () => {
  const versions = [
    "0.7.9",
    "0.7.10",
    "0.8.0-beta.1",
    "0.8.0-beta.12",
    "0.8.0-rc.1",
    "0.8.0",
    "1.0.0",
  ];
  versions.forEach((a, i) =>
    versions.forEach((b, j) => expect(newer(a, b)).toBe(i > j)),
  );
  expect(() => newer("01.0.0", "1.0.0")).toThrow();
});
it("filters stale and beta updates", () => {
  const m = manifest("1.0.0-beta.2");
  expect(detect(m, false, "0.7.0")).toBeNull();
  expect(detect(m, true, "0.7.0")).toEqual(m);
  expect(detect(null, true)).toBeNull();
  expect(detect(m, true, "1.0.0")).toBeNull();
  expect(detect(manifest(), false, "0.7.0")?.version).toBe("1.0.0");
});
it("rejects wrong release assets and missing signatures", () => {
  const m = manifest();
  m.platforms["windows-x86_64"].url += "?other";
  expect(() => detect(m, true)).toThrow();
  expect(() => detect({ platforms: {} }, true)).toThrow();
});
it("leaves unknown totals indeterminate and measures from elapsed time", () => {
  expect(progress(20, undefined, 3).percent).toBeUndefined();
  expect(progress(20, 100, 4)).toMatchObject({
    percent: 20,
    speed: 5,
    eta: 16,
  });
});
it("allows retry after network failure and excludes overlapping operations", async () => {
  const run = exclusive(),
    retry = vi.fn(async () => {});
  await expect(
    run(async () => {
      await run(retry);
      throw Error("offline");
    }),
  ).rejects.toThrow("offline");
  expect(retry).not.toHaveBeenCalled();
  await run(retry);
  expect(retry).toHaveBeenCalledOnce();
});
it("requires a successful unchanged save before installation", async () => {
  const install = vi.fn(async () => {}),
    save = vi.fn(async () => {});
  let project = 1;
  await expect(
    saveBeforeUpgrade(
      () => project,
      async () => {
        project++;
      },
      install,
    ),
  ).rejects.toThrow();
  await expect(
    saveBeforeUpgrade(
      () => project,
      async () => {
        throw Error("disk full");
      },
      install,
    ),
  ).rejects.toThrow();
  expect(install).not.toHaveBeenCalled();
  await saveBeforeUpgrade(() => project, save, install);
  expect(save).toHaveBeenCalledWith(2);
  expect(install).toHaveBeenCalledOnce();
});
