import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useStudio } from "./model";
import { Button } from "./components/ui/button";
import { z } from "zod";
const dimension = z.int().min(128).max(3840).multipleOf(2);
export const renderPreset = z.object({
  width: dimension,
  height: dimension,
  fps: z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(60)]),
  bitrate: z.int().min(1).max(100),
  masterEnd: z.int().min(0).max(14400000000),
  encoder: z.enum([
    "libx264",
    "libx265",
    "h264_nvenc",
    "h264_nvenc_p1",
    "h264_nvenc_p2",
    "h264_nvenc_p4",
    "h264_nvenc_p6",
    "direct_h264",
    "h264_amf",
    "h264_qsv",
  ]),
});
type Preset = z.infer<typeof renderPreset>;
type Job = {
  preset?: Preset;
  id: string;
  project: string;
  kind: string;
  model?: string;
  asset?: string;
  state: string;
  progress: string;
  created: number;
};
let current = "",
  last = "",
  stamp = 0,
  abort = false;
const job = <T,>(action: string, data: unknown = {}) =>
  invoke<T>("job", { action, data });
export function pipeline() {
  last = "";
  abort = false;
}
export async function stopJob() {
  if (abort) return;
  abort = true;
  const id = current;
  let shouldStop = true;
  try {
    if (id) shouldStop = await job<boolean>("cancelling", { id });
  } finally {
    if (shouldStop && current === id) await invoke("cancel");
  }
}
export function progress(note: string) {
  if (!current || abort || Date.now() - stamp < 400) return;
  stamp = Date.now();
  void job("progress", { id: current, note }).catch(console.error);
}
export async function stage<T>(
  kind: string,
  run: () => Promise<T>,
  chain = false,
  model?: string,
  preset?: Preset,
) {
  const project = useStudio.getState().p.id;
  const id = await job<string>("enqueue", {
    kind,
    model,
    preset,
    asset: useStudio.getState().p.audio,
    project,
    dependency: chain ? last || null : null,
  });
  const next = (action: string) => job<boolean>(action, { id });
  try {
    while (!(await next("running"))) {
      if (abort) throw Error("Cancelled");
      await new Promise((r) => setTimeout(r, 180));
    }
    current = id;
    if (abort) throw Error("Cancelled");
    if (kind === "translate" || kind === "audio") await next("waiting");
    if (abort) throw Error("Cancelled");
    const result = await run();
    await next(abort ? "cancelled" : "completed");
    if (chain) last = id;
    return result;
  } catch (e) {
    await next(
      abort || String(e).toLowerCase().includes("cancel")
        ? "cancelled"
        : "failed",
    ).catch(console.error);
    throw e;
  } finally {
    if (current === id) current = "";
  }
}
export function Jobs({
  retry,
  fail,
}: {
  retry: (k: string, model?: string, preset?: Preset) => void;
  fail: (e: unknown) => void;
}) {
  const [items, set] = useState<Job[]>([]),
    p = useStudio().p;
  useEffect(() => {
    job<Job[]>("list").then(set).catch(fail);
  }, []);
  return (
    <details>
      <summary>Processing history · {items.length}</summary>
      <p>
        Retry uses the open project and current settings. Completed cached steps
        can be reused. Check provider usage before repeating a cloud action.
      </p>
      {items.map((j) => (
        <div className="row card" key={j.id}>
          <div className="grow">
            {j.kind} · {j.state}{" "}
            {j.preset &&
              j.preset.width + "×" + j.preset.height + " · " + j.preset.encoder}
            <small>
              {new Date(j.created * 1000).toLocaleString()} {j.progress}
            </small>
          </div>
          {j.project === p.id &&
            ["failed", "interrupted", "cancelled"].includes(j.state) &&
            [
              ...(j.model ? ["download"] : []),
              "separate",
              "pinyin",
              "transcribe",
              "align",
              "audio",
              "translate",
              "render",
              "motion_render",
              "import",
            ].includes(j.kind) && (
              <Button
                onClick={async () => {
                  try {
                    if (
                      j.kind !== "download" &&
                      j.kind !== "import" &&
                      j.asset &&
                      j.asset !== p.audio
                    )
                      throw Error(
                        "The original soundtrack changed. Select it before retrying.",
                      );
                    if (
                      (await job<boolean>("changed", { id: j.id })) &&
                      !confirm(
                        "The saved project changed since this job began. Retry with current edits and settings?",
                      )
                    )
                      return;
                    retry(
                      j.kind,
                      j.model,
                      j.preset ? renderPreset.parse(j.preset) : undefined,
                    );
                  } catch (e) {
                    fail(e);
                  }
                }}
              >
                Retry {j.model || ""}
              </Button>
            )}
        </div>
      ))}
    </details>
  );
}

export function ResultCache({ fail }: { fail: (e: unknown) => void }) {
  const [preview, P] = useState<{
    count: number;
    bytes: number;
    token: string;
  }>();
  async function cleanup(remove: boolean) {
    const { past, p, future } = useStudio.getState();
    const live = Array.from(
      new Set(
        [...past, p, ...future].flatMap((p) => p.assets.map((a) => a.id)),
      ),
    );
    const result = await invoke<{
      count: number;
      bytes: number;
      token: string;
    }>("project", {
      action: remove ? "mix_cleanup" : "mix_preview",
      data: { live, token: preview?.token },
    });
    P(remove ? undefined : result);
  }
  const [stats, set] = useState<{ count: number; bytes: number }>();
  const refresh = () =>
    invoke<{ count: number; bytes: number }>("project", {
      action: "cache_info",
      data: {},
    }).then(set);
  useEffect(() => {
    void refresh().catch(fail);
  }, []);
  return (
    <>
      <div className="row">
        <Button onClick={() => cleanup(false).catch(fail)}>
          Preview unused mixes
        </Button>
        {preview && (
          <>
            <small>
              {preview.count} disposable mixes ·{" "}
              {(preview.bytes / 2 ** 20).toFixed(1)} MiB
            </small>
            <Button
              disabled={!preview.count}
              onClick={() => cleanup(true).catch(fail)}
            >
              Remove mixes
            </Button>
          </>
        )}
      </div>
      <div className="row">
        <span className="grow">
          AI result cache ·{" "}
          {stats
            ? stats.count +
              " entries · " +
              (stats.bytes / 1e6).toFixed(2) +
              " MB"
            : "Checking…"}
        </span>
        <Button
          disabled={!stats?.count}
          onClick={() =>
            invoke("project", { action: "clear_results", data: {} })
              .then(refresh)
              .catch(fail)
          }
        >
          Clear results
        </Button>
      </div>
    </>
  );
}
