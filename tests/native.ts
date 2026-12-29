import { portable } from "../src/portable";
import { mix } from "../src/Layers";
import { invoke } from "@tauri-apps/api/core";
import { useStudio, fresh, type Line, type Asset } from "../src/model";
import { project, worker, render } from "../src/services";
const progress = (s: string) => {
  document.title = s;
  console.log(s);
  if (s.startsWith("PASS")) {
    const out = document.createElement("pre");
    out.style.cssText =
      "position:fixed;bottom:0;left:0;background:#161424;color:white";
    out.textContent = s;
    document.body.append(out);
  }
};
async function main() {
  progress("Importing fixture");
  const assets = await invoke<Asset[]>("import_media", { dropFiles: false });
  const [a, v] = assets;
  const p = {
    ...fresh(),
    name: "Mandarin practice · 你好",
    assets,
    audio: a.id,
    visual: v.id,
  };
  const store = useStudio.getState();
  store.load(p);
  progress("Transcribing");
  const params = {
    asset: a.id,
    device: "cpu",
    compute: "int8",
    language: "zh",
    model: "base",
    reuse: true,
  };
  const transcript = await worker<{ lines: Line[] }>("transcribe", params);
  const warm = await worker<{ performance: { reused: boolean } }>(
    "transcribe",
    { ...params, beam: 4 },
  );
  if (!warm.performance.reused) throw Error("No model reuse");
  store.edit({ lines: transcript.lines });
  progress("Aligning");
  const skipAlignment = import.meta.env.VITE_SKIP_ALIGNMENT === "1";
  const aligned = skipAlignment
    ? transcript.lines
    : await worker<Line[]>("align", {
        ...params,
        lines: transcript.lines,
      });
  const chars = aligned.flatMap((x) => x.chars);
  const starts = [
    0,
    ...chars
      .map((c, i) => (/[，,。]/.test(c.text) ? i + 1 : 0))
      .filter((i) => i > 0 && i < chars.length),
  ];
  const lines = starts.map((a, i) => {
    const group = chars.slice(a, starts[i + 1]);
    const start = group[0].start,
      end = chars[starts[i + 1]]?.start || aligned.at(-1)!.end;
    const id = crypto.randomUUID(),
      text = group.map((c) => c.text).join("");
    return {
      id,
      text,
      original: text,
      start,
      end,
      words: [],
      locked: false,
      translations: {},
      chars: group.map((c) => ({
        ...c,
        lineId: id,
        wordId: undefined,
        start: Math.max(start, Math.min(c.start, end - 1)),
        end: Math.min(c.end, end),
      })),
    };
  });
  if (
    !skipAlignment &&
    !lines.some((l) => l.chars.some((c) => c.source === "acoustic"))
  )
    throw Error("No acoustic times");
  const captions = [
    ["হ্যালো!", "Hello!"],
    ["আমাদের সংগীত ক্লাসে স্বাগতম।", "Welcome to our music class."],
    ["আজ আমরা একসঙ্গে চীনা ভাষা শিখব।", "Today we learn Chinese together."],
  ];
  lines.forEach((l, i) => {
    if (captions[i])
      l.translations = { Bengali: captions[i][0], English: captions[i][1] };
  });
  const layer = {
    asset: a.id,
    kind: "audio" as const,
    id: crypto.randomUUID(),
    start: 0,
    end: a.duration,
    offset: 0,
    visible: true,
    volume: 90,
    mute: false,
    solo: false,
    locked: false,
    height: 40,
    text: "",
    x: 50,
    y: 98,
    scale: 64,
  };
  const sample = portable({
    ...p,
    lines,
    transcript: transcript.lines,
    layers: [
      layer,
      {
        ...layer,
        id: crypto.randomUUID(),
        asset: "",
        kind: "text",
        text: "普通话 · Mandarin",
      },
    ],
  });
  const moved = portable(
    await invoke("archive", { action: "exercise", data: sample }),
  );
  if (
    moved.audio === p.audio ||
    moved.layers[0].asset !== moved.audio ||
    moved.lines.length !== lines.length
  )
    throw Error("Archive mismatch");
  await invoke("mix", { asset: moved.audio, clips: mix(moved) });

  progress("Saving project");
  await project("save", moved);
  const restored = await project<typeof p>("open", { id: moved.id });
  if (
    JSON.stringify(restored.lines.map((x) => x.text)) !==
    JSON.stringify(lines.map((x) => x.text))
  )
    throw Error("Project mismatch");
  const preset = {
    width: 720,
    height: 720,
    encoder: "libx264",
    fps: 30,
    masterEnd: 1200000,
    bitrate: 4,
  };
  const job = await invoke<string>("job", {
    action: "enqueue",
    data: { kind: "render", project: moved.id, preset },
  });
  await invoke("job", { action: "cancelled", data: { id: job } });
  const jobs = await invoke<{ id: string; preset?: typeof preset }[]>("job", {
    action: "list",
    data: {},
  });
  if (jobs.find((j) => j.id === job)?.preset?.width !== 720)
    throw Error("Missing job recovery settings");
  const preview = await project<{ count: number }>("mix_preview", {
    live: [moved.audio],
  });
  if (preview.count < 0) throw Error("Missing cleanup preview");
  store.load(restored);
  progress("Testing playback");
  await new Promise((r) => setTimeout(r, 750));
  const audio = document.querySelector("audio")!;
  audio.muted = true;
  await audio.play();
  await new Promise((r) => setTimeout(r, 1000));
  audio.pause();
  if (audio.currentTime < 0.1) throw Error("Playback did not advance");
  const levels = await invoke<{ peak: number; seconds: number }>("levels", {
    asset: restored.audio,
    clips: mix(restored),
    master: null,
    end: a.duration,
  });
  if (!Number.isFinite(levels.peak) || levels.seconds <= 0)
    throw Error("Invalid peak");
  progress("Testing encoders");
  const codecs = await invoke<string[]>("encoders");
  audio.currentTime = 2.5;
  await new Promise((r) => setTimeout(r, 200));
  audio.playbackRate = 0.5;
  await audio.play();
  await new Promise((r) => setTimeout(r, 500));
  audio.pause();
  if (audio.currentTime < 2.6 || audio.currentTime > 3.2)
    throw Error("Playback clock mismatch");
  await (await import("./interaction")).exerciseTimeline();
  store.load(restored);
  progress("Testing export preflight");
  const exportButton = Array.from(
    document.querySelectorAll("header button"),
  ).find((b) => b.textContent?.includes("Export Video")) as HTMLButtonElement;
  exportButton.click();
  for (let i = 0; i < 200; i++) {
    const ready = Array.from(
      document.querySelectorAll(".modal button:enabled"),
    ).some((b) => b.textContent?.includes("Render 1 full quality"));
    if (ready) break;
    if (i === 199)
      throw Error(
        "Native preflight failed " +
          document.querySelector(".modal [role=status]")?.textContent,
      );
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  document
    .querySelector<HTMLButtonElement>('[aria-label="Close dialog"]')!
    .click();
  const results = [
    "Export preflight passed",
    skipAlignment
      ? "Timeline passed · alignment skipped"
      : "Timeline and timing pass",
    "Peak " + levels.peak + " dBFS",
  ];
  for (const selected of (import.meta.env.VITE_TEST_ENCODER || "libx264").split(
    ",",
  )) {
    const started = performance.now();
    if (!codecs.includes(selected))
      throw Error("Unavailable encoder " + selected);
    const path = await render(
      { ...restored, encoder: selected },
      progress,
      () => false,
    );
    results.push(
      selected +
        " " +
        ((performance.now() - started) / 1000).toFixed(1) +
        " s " +
        path.split("\\").at(-1),
    );
  }
  const { outputs } = await import("../src/Quality");
  for (const item of outputs({ ...restored, masterEnd: 1200000 }, [
    "720×720",
    "1280×720",
  ])) {
    const file = await render(item, progress, () => false);
    if (!file) throw Error("Missing batch output");
    results.push(
      item.width + "×" + item.height + " " + file.split("\\").at(-1),
    );
  }
  progress("PASS " + results.join("\n"));
}
main().catch((e) => {
  progress("FAIL " + String(e));
  const d = document.createElement("pre");
  d.style.cssText =
    "position:fixed;inset:10%;background:#222;color:white;white-space:pre-wrap;padding:30px;z-index:999";
  d.textContent = String(e);
  document.body.appendChild(d);
});
