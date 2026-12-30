const report = (text: string) => void project("motion_report", text);
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import {
  fresh,
  type Asset,
  type Line,
  type Project,
  useStudio,
} from "../src/model";
import { build, segments, validate } from "../src/motion";
import { exportMotion } from "../src/motionRender";
import { worker, project } from "../src/services";
async function smoke() {
  const assets = await invoke<Asset[]>("import_media", { dropFiles: false });
  const [a] = assets;
  const p = { ...fresh(), assets, audio: a.id };
  useStudio.getState().load(p);
  report("Transcribing motion");
  const result = await worker<{ lines: Line[]; language: string }>(
    "transcribe",
    {
      asset: a.id,
      language: "en",
      device: "cpu",
      model: "tiny",
      compute: "int8",
    },
  );
  const motion = validate(
    build(
      a,
      segments(result.lines, Math.round(a.duration / 1000)),
      result.language,
      3,
    ),
    assets,
  );
  if (!motion.transcript.length) throw Error("No speech");
  await project("save", { ...p, motion });
  const saved = await project<Project>("open", { id: p.id });
  validate(saved.motion, assets);
  await invoke("motion_voice", {
    text: "Testing local narration.",
    seconds: 1,
  });
  await invoke("motion_voice", { text: "", seconds: 1 });
  let cancel = false;
  const interrupted = await exportMotion(
    saved,
    (msg) => {
      if (msg.startsWith("Encoding")) cancel = true;
    },
    () => cancel,
  ).then(
    () => false,
    (e) => /cancel/i.test(String(e)),
  );
  if (!interrupted) throw Error("Native cancellation failed");
  report("Native cancellation passed");
  let requested = false;
  const off = await listen<string>("motion_progress", (e) => {
    const percent = Number(e.payload.match(/(\d+)%/)?.[1]);
    if (!requested && percent > 25 && percent < 89) {
      requested = true;
      report("Stopping capture at " + percent + "%");
      void invoke("cancel");
    }
  });
  try {
    const stopped = await exportMotion(
      { ...saved, motion: { ...motion, renderer: "HyperFrames" } },
      report,
      () => false,
    ).then(
      () => false,
      (e) => {
        report(String(e));
        return String(e) === "Cancelled";
      },
    );
    if (!requested || !stopped) throw Error("HyperFrames cancellation failed");
    report("HyperFrames cancellation passed");
  } finally {
    off();
  }
  report("Begin native");
  const start = performance.now();
  const output = await exportMotion(saved, report, () => false);
  report("Native " + output + " " + Math.round(performance.now() - start));
  report(
    JSON.stringify(
      motion.scenes.map((s) => [s.startMs, s.endMs, s.approvedTemplateId]),
    ),
  );
  const hfStart = performance.now();
  const hf = await exportMotion(
    { ...saved, motion: { ...motion, renderer: "HyperFrames" } },
    report,
    () => false,
  );
  report("HF " + hf + " " + Math.round(performance.now() - hfStart));
  report(
    "PASS " +
      Math.round(performance.now() - start) +
      " " +
      output +
      " " +
      motion.transcript.map((t) => t.text).join(" "),
  );
}
smoke().catch((e) => report("FAIL " + String(e)));
