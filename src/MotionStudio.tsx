import { useEffect, useMemo, useRef, useState } from "react";
import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  Clapperboard,
  Play,
  Pause,
  Undo2,
  Redo2,
  Download,
  Upload,
  Save,
  Scissors,
} from "lucide-react";
import { Button as B } from "./components/ui/button";
import {
  fresh,
  useStudio,
  uid,
  type Asset,
  type Line,
  type Project,
} from "./model";
import { project, worker, ensureModel, url, gateway } from "./services";
import { stage } from "./jobs";
import { config } from "./Inspector";
import {
  build,
  dimensions,
  segments,
  scriptRows,
  issues,
  repair,
  validate,
  applyReply,
  motifs,
  motionSchema,
  mixMotion,
  newTrack,
  type Plan,
  type Scene,
  type Track,
} from "./motion";
import { prepareMotion, exportMotion } from "./motionRender";
import "./motion.css";

type Props = {
  run: (label: string, f: () => Promise<void>) => void;
  busy: (label: string) => void;
  stop: () => boolean;
  persist: (p: Project) => Promise<void>;
};
const sec = (ms: number) => (ms / 1000).toFixed(2);
const intersects = (t: Plan["transcript"][number], s: Scene, fps: number) =>
  Math.min(t.endMs, s.endMs) - Math.max(t.startMs, s.startMs) >
  Math.min(500 / fps, (t.endMs - t.startMs) / 2);
const sceneText = (m: Plan, s: Scene) =>
  m.transcript
    .filter((t) => intersects(t, s, m.fps))
    .map((t) => t.text)
    .join(" ");
export function MotionStudio(props: Props) {
  const { p, edit } = useStudio();
  if (p.motion !== undefined && !motionSchema.safeParse(p.motion).success)
    return (
      <div role="alert">
        Unsupported or damaged storyboard. Restore a revision from My Projects
        or <B onClick={() => edit({ motion: undefined })}>Clear storyboard</B>
      </div>
    );
  return <Workspace {...props} />;
}
function Workspace({ run, busy, stop, persist }: Props) {
  const { p, edit, undo, redo, past, future } = useStudio();
  const [mode, modeSet] = useState("Audio"),
    [source, sourceSet] = useState(p.motion?.audio || p.audio),
    [script, scriptSet] = useState(""),
    [language, lang] = useState(""),
    [seconds, lengthSet] = useState(30),
    [span, spanSet] = useState(5),
    [voice, voiceSet] = useState("Silent"),
    [model, modelSet] = useState(p.model),
    [align, alignSet] = useState(false),
    [provider, providerSet] = useState(p.provider),
    [brief, briefSet] = useState(""),
    [index, select] = useState(0),
    [at, time] = useState(0),
    [zoom, zoomSet] = useState(1),
    [message, note] = useState(""),
    [audioUrl, mixed] = useState(""),
    [playing, play] = useState(false);
  const cards = useRef<HTMLDivElement>(null);
  const playhead = useRef(0);
  const audio = useRef<HTMLAudioElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    draw = useRef<Awaited<ReturnType<typeof prepareMotion>> | undefined>(
      undefined,
    );
  const m = p.motion,
    i = Math.min(index, (m?.scenes.length || 1) - 1),
    s = m?.scenes[i],
    a = p.assets.find((a) => a.id === m?.audio);
  const sounds = p.assets.filter((x) => x.audio),
    images = p.assets.filter((x) => x.kind === "image");
  const summaries = useMemo(() => m?.scenes.map((x) => sceneText(m, x)), [m]);
  const mixKey = m ? JSON.stringify(mixMotion(m)) : "";
  const view = m
    ? dimensions({ ...m, resolution: 720 })
    : { width: 1280, height: 720 };
  useEffect(() => {
    let active = true;
    let cleanup = () => {};
    draw.current = undefined;
    if (m)
      prepareMotion(p, m)
        .then((fn) => {
          if (active) {
            draw.current = fn;
            const observer = new IntersectionObserver((entries) => {
              for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                const thumb = entry.target as HTMLCanvasElement;
                const x = m.scenes[Number(thumb.dataset.index)];
                if (x) fn(thumb, (x.startMs + x.endMs) * 500);
                observer.unobserve(thumb);
              }
            });
            cards.current
              ?.querySelectorAll("canvas")
              .forEach((el) => observer.observe(el));
            cleanup = () => observer.disconnect();
            if (canvas.current)
              fn(
                canvas.current,
                (Math.floor((playhead.current * m.fps) / 1000) * 1e6) / m.fps,
              );
          }
        })
        .catch((e) => {
          if (active) note(String(e));
        });
    return () => {
      cleanup();
      active = false;
    };
  }, [p, m]);
  useEffect(() => {
    let active = true;
    mixed("");
    if (!a || !mixKey) return;
    const timer = setTimeout(() => {
      const clips = JSON.parse(mixKey);
      if (!clips.length) {
        mixed(url(a, "audio")!);
        return;
      }
      invoke<string>("mix", { asset: a.id, clips, master: null })
        .then((path) => {
          if (active) mixed(convertFileSrc(path));
        })
        .catch((e) => {
          if (active) note(String(e));
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [mixKey, a]);
  useEffect(() => {
    if (!playing || !m) return;
    let frame = 0;
    function tick() {
      const t = (audio.current?.currentTime || 0) * 1000;
      playhead.current = t;
      time(t);
      if (canvas.current && m)
        draw.current?.(
          canvas.current,
          (Math.floor((t * m.fps) / 1000) * 1e6) / m.fps,
        );
      if (m)
        select(
          Math.max(
            0,
            m.scenes.findLastIndex((x) => x.startMs <= t),
          ),
        );
      frame = requestAnimationFrame(tick);
    }
    tick();
    return () => cancelAnimationFrame(frame);
  }, [playing, m]);
  function seek(ms: number) {
    playhead.current = ms;
    time(ms);
    if (audio.current && audioUrl) audio.current.currentTime = ms / 1000;
    if (canvas.current && m)
      draw.current?.(
        canvas.current,
        (Math.floor((ms * m.fps) / 1000) * 1e6) / m.fps,
      );
    if (m)
      select(
        Math.max(
          0,
          m.scenes.findLastIndex((x) => x.startMs <= ms),
        ),
      );
  }
  function task(label: string, fn: () => Promise<void>) {
    audio.current?.pause();
    note("");
    run(label, async () => {
      try {
        await fn();
      } catch (e) {
        note(String(e));
        throw e;
      }
    });
  }
  function change(patch: Partial<Plan>) {
    if (!m) return;
    const next = { ...m, ...patch };
    if (patch.transcript || patch.scenes)
      next.scenes = next.scenes.map((x) => ({
        ...x,
        transcriptSegmentIds: next.transcript
          .filter((t) => t.startMs < x.endMs && t.endMs > x.startMs)
          .map((t) => t.id),
      }));
    const parsed = motionSchema.safeParse(next);
    if (!parsed.success) return note(parsed.error.issues[0].message);
    note("");
    edit({ motion: next });
  }
  function patch(patch: Partial<Scene>) {
    if (m)
      change({
        scenes: m.scenes.map((x, j) => (j === i ? { ...x, ...patch } : x)),
      });
  }
  function track(j: number, t: Partial<Track>) {
    if (m)
      change({
        tracks: m.tracks.map((x, k) => (k === j ? { ...x, ...t } : x)),
      });
  }
  function add() {
    task("Importing media", async () => {
      const files = await stage("import", () =>
        invoke<Asset[]>("import_media", { dropFiles: false }),
      );
      if (!files.length) return;
      const assets = [
        ...new Map([...p.assets, ...files].map((a) => [a.id, a])).values(),
      ];
      const sound = files.find((x) => x.audio);
      if (sound) sourceSet(sound.id);
      edit({ assets });
      note("Imported " + files.map((a) => a.name).join(", "));
    });
  }
  function batch() {
    task("Selecting batch", async () => {
      const items = (
        await stage("import", () =>
          invoke<Asset[]>("import_media", { dropFiles: false }),
        )
      ).filter((x) => x.audio);
      if (!items.length) return;
      if (items.length > 8) throw Error("Choose up to eight recordings");
      if (
        !confirm(
          "Create " +
            items.length +
            " separate local projects with Faster-Whisper? Each completed project is saved in My Projects.",
        )
      )
        return;
      if (!(await ensureModel(model, busy))) return;
      for (const [j, sound] of items.entries()) {
        if (stop()) throw Error("Cancelled");
        busy("Transcribing recording " + (j + 1) + " / " + items.length);
        const result = await worker<{ lines: Line[]; language: string }>(
          "transcribe",
          { asset: sound.id, model, device: "cpu", compute: "int8", language },
        );
        if (stop()) throw Error("Cancelled");
        const motion = build(
          sound,
          segments(result.lines, Math.round(sound.duration / 1000)),
          result.language,
          span,
        );
        await project("save", {
          ...fresh(),
          name: sound.name,
          assets: [sound],
          audio: sound.id,
          motion: validate(motion, [sound]),
        });
      }
      note("Created " + items.length + " projects in My Projects");
    });
  }
  const readySource =
    mode === "Audio"
      ? sounds.some((x) => x.id === source)
      : mode === "Image"
        ? images.length > 0
        : !!script.trim() &&
          (voice !== "Imported" || sounds.some((x) => x.id === source));
  const useBrief = !m && !readySource && !!brief.trim() && !script.trim();
  const planHint = m
    ? ""
    : useBrief
      ? "This text will become the script for a silent storyboard. Cloud access requires confirmation."
      : readySource
        ? "Your selected input will be turned into a storyboard before cloud planning."
        : mode === "Script" && script.trim()
          ? "Select imported narration or choose Silent."
          : "Paste a script here to start, or choose audio, a script or images on the left.";

  function create(withPlanning = false) {
    if (
      m &&
      !confirm("Replace this storyboard? Undo restores the previous version.")
    )
      return;
    const fromBrief = withPlanning && useBrief;
    const inputMode = fromBrief ? "Script" : mode;
    const inputText = fromBrief ? brief : script;
    const narration = fromBrief ? "Silent" : voice;
    task("Creating motion project", async () => {
      let sound = sounds.find((x) => x.id === source);
      let assets = p.assets;
      if (inputMode === "Script" && !inputText.trim())
        throw Error("Enter a script");
      if (
        (inputMode === "Script" && narration !== "Imported") ||
        (inputMode === "Image" && !sound)
      ) {
        const realtime =
          inputMode === "Script" && narration === "OpenAI Realtime";
        const speech = inputMode === "Script" && narration === "Windows TTS";
        sound = await stage("import", () =>
          realtime
            ? invoke<Asset>("realtime_voice", {
                text: inputText,
                project: p.id,
              })
            : invoke<Asset>("motion_voice", {
                text: speech ? inputText : "",
                seconds,
              }),
        );
        sound = {
          ...sound,
          name: realtime
            ? "AI-generated speech (OpenAI)"
            : speech
              ? "Synthetic voice · Windows TTS"
              : "Silent timing track",
        };
        assets = [
          ...new Map([...assets, sound].map((x) => [x.id, x])).values(),
        ];
      }
      if (!sound) throw Error("Import or select audio");
      const duration = Math.round(sound.duration / 1000);
      let rows = scriptRows(inputMode === "Script" ? inputText : "", duration),
        detected = language;
      if (inputMode === "Audio") {
        if (!(await ensureModel(model, busy))) return;
        const params = {
          asset: sound.id,
          model,
          device: "cpu",
          compute: "int8",
          language,
        };
        busy("Transcribing locally");
        const result = await worker<{ lines: Line[]; language: string }>(
          "transcribe",
          params,
        );
        detected = result.language;
        let lines = result.lines;
        if (
          align &&
          confirm("Run WhisperX? A language model download may be needed.")
        ) {
          busy("Aligning speech");
          try {
            lines = await worker<Line[]>("align", {
              ...params,
              language: detected,
              lines,
            });
          } catch (e) {
            if (
              stop() ||
              !confirm(String(e) + " Continue with Faster-Whisper timestamps?")
            )
              throw e;
          }
        }
        rows = segments(lines, duration);
      }
      if (stop()) throw Error("Cancelled");
      const motion = build(sound, rows, detected, span, assets);
      if (inputMode === "Script" && narration !== "Silent")
        motion.tracks[0].role = "Voiceover";
      if (inputMode === "Image") {
        if (!images.length) throw Error("Import an authorized image");
        motion.scenes.forEach((s, j) => {
          s.assetIds = [images[j % images.length].id];
          s.layers = ["Particles", "Waveform", "Captions"];
        });
      }
      const checked = validate(motion, assets);
      edit({ assets, motion: checked });
      if (fromBrief) {
        modeSet("Script");
        scriptSet(inputText);
        voiceSet("Silent");
        briefSet("");
      }
      sourceSet(sound.id);
      select(0);
      playhead.current = 0;
      time(0);
      await persist(useStudio.getState().p);
      if (withPlanning && !stop()) {
        await requestPlan(checked, assets, fromBrief ? "" : brief);
      }
    });
  }
  function plan(one: boolean) {
    if (!m) return create(true);
    task("Planning visuals", () =>
      requestPlan(m, p.assets, brief, one ? i : undefined),
    );
  }
  async function requestPlan(
    board: Plan,
    assets: Asset[],
    direction: string,
    index?: number,
  ) {
    busy("Planning visuals");
    if (!config(provider).model.trim())
      throw Error(
        "Storyboard ready. Set a model for " +
          provider +
          " in API Management, then retry planning.",
      );
    const scenes = board.scenes
      .filter((_, j) => index === undefined || index === j)
      .map((s) => ({ sceneId: s.sceneId, text: sceneText(board, s) }));
    for (let attempt = 0; attempt < 2; attempt++) {
      const raw = await gateway<string>("motion", {
        ...config(provider),
        project: p.id,
        brief: {
          scenes,
          language: board.language,
          styleAndAudience: direction,
        },
      });
      if (stop()) throw Error("Cancelled");
      try {
        edit({ motion: applyReply(board, raw, assets, index) });
        return;
      } catch (e) {
        if (
          attempt ||
          !confirm(
            "Invalid planner response. Request one new plan? Another charge may apply.",
          )
        )
          throw e;
      }
    }
  }
  function split(ms: number) {
    if (!m || !s || ms < s.startMs + 100 || ms > s.endMs - 100)
      return note("Choose a point inside the scene");
    const scenes = m.scenes.slice();
    scenes.splice(
      i,
      1,
      { ...s, endMs: ms },
      { ...s, sceneId: uid(), startMs: ms },
    );
    change(repair({ ...m, scenes }));
  }
  function move(from: number, to: number) {
    if (!m || !m.scenes[from] || !m.scenes[to]) return;
    const order = m.scenes.slice();
    order.splice(to, 0, ...order.splice(from, 1));
    change({
      scenes: order.map((x, j) => ({
        ...x,
        startMs: m.scenes[j].startMs,
        endMs: m.scenes[j].endMs,
        transcriptSegmentIds: m.scenes[j].transcriptSegmentIds,
        confidence: m.scenes[j].confidence,
      })),
    });
    seek(m.scenes[to].startMs);
  }
  function output() {
    task("Preflight for export", async () => {
      await persist(p);
      const unlisten = await listen<string>("motion_progress", (e) =>
        busy(e.payload),
      );
      try {
        const path = await stage("motion_render", async () => {
          let result: string;
          try {
            result = await exportMotion(p, busy, stop);
          } catch (error) {
            if (
              !m ||
              m.renderer !== "HyperFrames" ||
              stop() ||
              /cancel/i.test(String(error)) ||
              !confirm(String(error) + "\nRetry this export with Native?")
            )
              throw error;
            result = await exportMotion(
              { ...p, motion: { ...m, renderer: "Native" } },
              busy,
              stop,
            );
          }
          if (!result) throw Error("Export cancelled");
          return result;
        });
        note("Verified MP4 · " + path);
      } finally {
        unlisten();
      }
    });
  }
  const sync = m ? issues(m) : [];
  return (
    <div className="motion">
      <div className="motionTools row">
        <B title="Undo" disabled={!past.length} onClick={undo}>
          <Undo2 />
        </B>
        <B title="Redo" disabled={!future.length} onClick={redo}>
          <Redo2 />
        </B>
        <input
          className="grow"
          aria-label="Project name"
          value={p.name}
          onChange={(e) => edit({ name: e.target.value })}
        />
        <B
          onClick={() =>
            task("Saving", async () => {
              await persist(p);
              note("Project saved");
            })
          }
        >
          <Save /> Save
        </B>
        {m && (
          <>
            <select
              aria-label="Reframe"
              value={m.ratio}
              onChange={(e) =>
                change({ ratio: e.target.value as Plan["ratio"] })
              }
            >
              {["16:9", "9:16", "1:1"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select
              aria-label="Resolution"
              value={m.resolution}
              onChange={(e) =>
                change({ resolution: +e.target.value as Plan["resolution"] })
              }
            >
              {[720, 1080, 2160].map((x) => (
                <option key={x} value={x}>
                  {x}p
                </option>
              ))}
            </select>
            <select
              aria-label="Frame rate"
              value={m.fps}
              onChange={(e) => change({ fps: +e.target.value as Plan["fps"] })}
            >
              {[24, 25, 30, 60].map((x) => (
                <option key={x} value={x}>
                  {x} fps
                </option>
              ))}
            </select>
            <select
              aria-label="Renderer"
              value={m.renderer}
              onChange={(e) =>
                change({ renderer: e.target.value as Plan["renderer"] })
              }
            >
              <option>Native</option>
              <option>HyperFrames</option>
            </select>
            {m.renderer === "HyperFrames" && (
              <B
                onClick={() =>
                  task("Checking runtime", async () =>
                    note(await invoke<string>("motion_runtime")),
                  )
                }
              >
                Verify
              </B>
            )}
            <B variant="default" onClick={output}>
              <Download /> Export MP4
            </B>
          </>
        )}
      </div>
      <div className="motionSide">
        <div className="row">
          {["Audio", "Script", "Image"].map((x) => (
            <B
              key={x}
              variant={mode === x ? "default" : "outline"}
              onClick={() => modeSet(x)}
            >
              {x}
            </B>
          ))}
        </div>
        <B onClick={add}>
          <Upload /> Import media
        </B>
        <select
          aria-label="Source audio"
          value={source}
          onChange={(e) => sourceSet(e.target.value)}
        >
          <option value="">Select audio</option>
          {sounds.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        {mode === "Audio" && (
          <>
            <label>
              Whisper
              <select value={model} onChange={(e) => modelSet(e.target.value)}>
                {[
                  "tiny",
                  "base",
                  "small",
                  "medium",
                  "large-v2",
                  "large-v3",
                  "large-v3-turbo",
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              WhisperX alignment
              <input
                type="checkbox"
                checked={align}
                onChange={(e) => alignSet(e.target.checked)}
              />
            </label>
            <small>
              Check sung words and timing manually. Recognition confidence
              varies.
            </small>
          </>
        )}
        {mode === "Script" && (
          <>
            <textarea
              placeholder="Paste your script"
              aria-label="Script"
              rows={6}
              value={script}
              onChange={(e) => scriptSet(e.target.value)}
            />
            <label>
              Narration
              <select value={voice} onChange={(e) => voiceSet(e.target.value)}>
                <option>Silent</option>
                <option>Imported</option>
                <option>Windows TTS</option>
                <option>OpenAI Realtime</option>
              </select>
            </label>
            <small>
              OpenAI speech is AI-generated. Review the recording and disclose
              its use. Windows TTS uses the default synthetic voice. Script
              timing is proportional.
            </small>
          </>
        )}
        {mode === "Image" && (
          <small>
            Uses imported images in order. Select audio for reactive motion or
            leave blank for silence.
          </small>
        )}
        {mode !== "Image" && (
          <label>
            Language
            <input
              placeholder="Auto · en, zh…"
              value={language}
              onChange={(e) => lang(e.target.value)}
            />
          </label>
        )}
        {((mode === "Script" && voice === "Silent") ||
          (mode === "Image" && !source)) && (
          <label>
            Duration (s)
            <input
              type="number"
              min={1}
              max={3600}
              value={seconds}
              onChange={(e) => lengthSet(+e.target.value)}
            />
          </label>
        )}
        <label>
          Scene target (s)
          <input
            type="number"
            min={1}
            max={60}
            value={span}
            onChange={(e) => spanSet(+e.target.value)}
          />
        </label>
        <B variant="default" onClick={() => create()}>
          {mode === "Audio" ? "Transcribe & build" : "Build storyboard"}
        </B>
        {mode === "Audio" && <B onClick={batch}>Batch import (up to 8)</B>}
        {m && (
          <>
            <details>
              <summary>Transcript &middot; {m.transcript.length} cues</summary>
              {s &&
                m.transcript
                  .filter((t) => intersects(t, s, m.fps))
                  .map((t) => (
                    <div className="motionCue" key={t.id}>
                      <small>Original &middot; {t.original}</small>
                      {(["text", "translation", "pinyin"] as const).map((k) => (
                        <textarea
                          aria-label={k}
                          key={k}
                          rows={k === "text" ? 2 : 1}
                          placeholder={k}
                          value={t[k]}
                          onChange={(e) =>
                            change({
                              transcript: m.transcript.map((x) =>
                                x.id === t.id
                                  ? { ...x, [k]: e.target.value }
                                  : x,
                              ),
                            })
                          }
                        />
                      ))}
                      {(["startMs", "endMs"] as const).map((k) => (
                        <label key={k}>
                          {k}
                          <input
                            type="number"
                            value={t[k]}
                            onChange={(e) =>
                              change({
                                transcript: m.transcript.map((x) =>
                                  x.id === t.id
                                    ? { ...x, [k]: +e.target.value }
                                    : x,
                                ),
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>
                  ))}
            </details>
            <h3>Storyboard · {m.scenes.length}</h3>
            <div className="motionCards" ref={cards}>
              {m.scenes.map((x, j) => (
                <button
                  draggable
                  onDragStart={(e) =>
                    e.dataTransfer.setData("text/plain", String(j))
                  }
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) =>
                    move(Number(e.dataTransfer.getData("text/plain")), j)
                  }
                  key={x.sceneId}
                  className={"motionCard " + (i === j ? "chosen" : "")}
                  onClick={() => seek(x.startMs)}
                >
                  <canvas
                    aria-hidden="true"
                    data-index={j}
                    width={view.width / 4}
                    height={view.height / 4}
                  />
                  <strong>
                    {j + 1} · {x.approvedTemplateId}
                  </strong>
                  <small>
                    {sec(x.startMs)} – {sec(x.endMs)} s ·{" "}
                    {x.confidence
                      ? Math.round(x.confidence * 100) + "%"
                      : "Review"}
                  </small>
                  <span>{summaries?.[j]}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="motionCenter">
        <div className="motionStage">
          {m ? (
            <canvas ref={canvas} {...view} aria-label="Motion preview" />
          ) : (
            <div>
              <Clapperboard />
              <h2>Build a storyboard</h2>
              <p>Import narration, write a script or animate your images.</p>
              <small>Local by default · Cloud planning is optional</small>
            </div>
          )}
        </div>
        <audio
          ref={audio}
          src={audioUrl || undefined}
          onLoadedMetadata={() => seek(at)}
          onPlay={() => play(true)}
          onPause={() => play(false)}
          onEnded={() => seek(0)}
        />
        {m && (
          <div className="row">
            <B
              disabled={!audioUrl}
              title={playing ? "Pause" : "Play"}
              onClick={() =>
                playing
                  ? audio.current?.pause()
                  : audio.current?.play().catch((e) => note(String(e)))
              }
            >
              {playing ? <Pause /> : <Play />}
            </B>
            <input
              className="grow"
              aria-label="Seek"
              type="range"
              min="0"
              max={m.durationMs}
              value={at}
              onChange={(e) => seek(+e.target.value)}
            />
            <small>
              {sec(at)} / {sec(m.durationMs)} s
            </small>
            <B onClick={() => split(Math.round(at))}>
              <Scissors /> Split
            </B>
          </div>
        )}
        <div role="status">
          {message ||
            (m
              ? m.language + " · " + m.scenes.length + " scenes · 720p preview"
              : "")}
        </div>
      </div>
      <div className="motionSide">
        <h3>Visual direction</h3>
        <small>
          Cloud planning sends scene text and the brief after confirmation.
          Images stay local.
        </small>
        <textarea
          rows={6}
          className="motionBrief"
          placeholder={
            m || readySource
              ? "Describe the style and audience"
              : "Paste a script to start a silent storyboard"
          }
          aria-label="Style and audience"
          value={brief}
          onChange={(e) => briefSet(e.target.value)}
        />
        <select
          aria-label="Planning provider"
          value={provider}
          onChange={(e) => providerSet(e.target.value)}
        >
          {["DeepSeek", "OpenAI", "Gemini", "Compatible"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        {planHint && <small id="motion-plan-hint">{planHint}</small>}
        <B
          variant="default"
          disabled={!m && !readySource && !useBrief}
          aria-describedby={planHint ? "motion-plan-hint" : undefined}
          onClick={() => plan(false)}
        >
          Plan visuals with AI
        </B>
        {s && m && (
          <>
            <h3>Scene {i + 1}</h3>
            <div className="row">
              <B disabled={!i} onClick={() => move(i, i - 1)}>
                Earlier
              </B>
              <B
                disabled={i === m.scenes.length - 1}
                onClick={() => move(i, i + 1)}
              >
                Later
              </B>
              <B onClick={() => split(Math.round((s.startMs + s.endMs) / 2))}>
                Duplicate
              </B>
            </div>
            <B onClick={() => plan(true)}>Regenerate scene with AI</B>
            <label>
              Start (ms)
              <input
                type="number"
                disabled={!i}
                value={s.startMs}
                onChange={(e) =>
                  change({
                    scenes: m.scenes.map((x, j) =>
                      j === i
                        ? { ...x, startMs: +e.target.value }
                        : j === i - 1
                          ? { ...x, endMs: +e.target.value }
                          : x,
                    ),
                  })
                }
              />
            </label>
            <label>
              End (ms)
              <input
                type="number"
                disabled={i === m.scenes.length - 1}
                value={s.endMs}
                onChange={(e) =>
                  change({
                    scenes: m.scenes.map((x, j) =>
                      j === i
                        ? { ...x, endMs: +e.target.value }
                        : j === i + 1
                          ? { ...x, startMs: +e.target.value }
                          : x,
                    ),
                  })
                }
              />
            </label>
            {sync.length > 0 && (
              <B
                onClick={() => {
                  const next = repair(m);
                  if (
                    confirm(
                      sync.slice(0, 5).join("\n") +
                        "\nSnap starts to frames and match ends to the next start?",
                    )
                  )
                    change(next);
                }}
              >
                Sync Doctor · {sync.length} issues
              </B>
            )}
            <label>
              Template
              <select
                value={s.approvedTemplateId}
                onChange={(e) =>
                  patch({
                    approvedTemplateId: e.target
                      .value as Scene["approvedTemplateId"],
                  })
                }
              >
                {motifs.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <input
              aria-label="Visual notes"
              maxLength={240}
              value={s.visualDescription}
              onChange={(e) => patch({ visualDescription: e.target.value })}
            />
            <label>
              Image
              <select
                value={s.assetIds[0] || ""}
                onChange={(e) =>
                  patch({ assetIds: e.target.value ? [e.target.value] : [] })
                }
              >
                <option value="">None</option>
                {images.map((a) => (
                  <option value={a.id} key={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Transition
              <select
                value={s.transition}
                onChange={(e) =>
                  patch({ transition: e.target.value as Scene["transition"] })
                }
              >
                {["Cut", "Fade", "Rise"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Accent
              <input
                type="color"
                value={s.styleProfile.accent}
                onChange={(e) =>
                  patch({
                    styleProfile: { ...s.styleProfile, accent: e.target.value },
                  })
                }
              />
            </label>
            <label>
              Typeface
              <select
                value={s.styleProfile.font}
                onChange={(e) =>
                  patch({
                    styleProfile: {
                      ...s.styleProfile,
                      font: e.target.value as Scene["styleProfile"]["font"],
                    },
                  })
                }
              >
                {["Arial", "Georgia", "Verdana"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Type size
              <input
                type="range"
                min={24}
                max={76}
                value={s.styleProfile.size}
                onChange={(e) =>
                  patch({
                    styleProfile: { ...s.styleProfile, size: +e.target.value },
                  })
                }
              />
            </label>
            <B
              onClick={() =>
                change({
                  scenes: m.scenes.map((x) => ({
                    ...x,
                    styleProfile: s.styleProfile,
                  })),
                })
              }
            >
              Apply style to all
            </B>
            {(["speed", "zoom"] as const).map((k) => (
              <label key={k}>
                {k}
                <input
                  type="range"
                  min={k === "speed" ? 0.1 : 1}
                  max={k === "speed" ? 4 : 2}
                  step={0.05}
                  value={s.animationParameters[k]}
                  onChange={(e) =>
                    patch({
                      animationParameters: {
                        ...s.animationParameters,
                        [k]: +e.target.value,
                      },
                    })
                  }
                />
              </label>
            ))}
            {(["Artwork", "Particles", "Waveform", "Captions"] as const).map(
              (k) => (
                <label key={k}>
                  {k}
                  <input
                    type="checkbox"
                    checked={s.layers.includes(k)}
                    onChange={(e) =>
                      patch({
                        layers: e.target.checked
                          ? [...s.layers, k]
                          : s.layers.filter((x) => x !== k),
                      })
                    }
                  />
                </label>
              ),
            )}
          </>
        )}
      </div>
      <div className="motionBottom">
        {m ? (
          <>
            <div className="row">
              <strong>Timeline</strong>
              <label>
                Zoom{" "}
                <input
                  aria-label="Timeline zoom"
                  type="range"
                  min={1}
                  max={8}
                  value={zoom}
                  onChange={(e) => zoomSet(+e.target.value)}
                />
              </label>
              <small>
                Drag scene cards to reorder visuals. Narration stays fixed.
              </small>
            </div>
            <div className="motionTracks" style={{ width: 100 * zoom + "%" }}>
              <span style={{ left: (100 * at) / m.durationMs + "%" }} />
              <div>
                {m.scenes.map((x, j) => (
                  <button
                    key={x.sceneId}
                    className={j === i ? "chosen" : ""}
                    style={{
                      width: ((x.endMs - x.startMs) * 100) / m.durationMs + "%",
                    }}
                    onClick={() => seek(x.startMs)}
                  >
                    {j + 1} · {x.approvedTemplateId}
                  </button>
                ))}
              </div>
              <div>
                {m.transcript.map((x) => (
                  <button
                    key={x.id}
                    style={{
                      position: "absolute",
                      left: (x.startMs * 100) / m.durationMs + "%",
                      width: ((x.endMs - x.startMs) * 100) / m.durationMs + "%",
                    }}
                    onClick={() => seek(x.startMs)}
                  >
                    {x.text}
                  </button>
                ))}
              </div>
              {m.tracks.map((t, j) => (
                <div key={j}>
                  <button
                    style={{
                      marginLeft: (t.start * 100) / m.durationMs + "%",
                      width: ((t.end - t.start) * 100) / m.durationMs + "%",
                    }}
                    onClick={() => seek(t.start)}
                  >
                    {t.role} · {p.assets.find((a) => a.id === t.asset)?.name}
                  </button>
                </div>
              ))}
            </div>
            {m.tracks.map((t, j) => (
              <div className="row" key={j}>
                <strong>{t.role}</strong>
                {(["mute", "solo"] as const).map((k) => (
                  <label key={k}>
                    {k}{" "}
                    <input
                      type="checkbox"
                      checked={t[k]}
                      onChange={(e) => track(j, { [k]: e.target.checked })}
                    />
                  </label>
                ))}
                {(["volume", "start", "end", "offset", "fade"] as const).map(
                  (k) => (
                    <label key={k}>
                      {k}{" "}
                      <input
                        type="number"
                        min={0}
                        value={t[k]}
                        onChange={(e) => track(j, { [k]: +e.target.value })}
                      />
                    </label>
                  ),
                )}
                {j > 0 && (
                  <B
                    onClick={() =>
                      change({ tracks: m.tracks.filter((_, x) => x !== j) })
                    }
                  >
                    Remove
                  </B>
                )}
              </div>
            ))}
            <div className="row">
              <small>Track times in ms · Volume in %</small>
              {(["Voiceover", "Music", "SFX"] as const).map((role) => (
                <select
                  key={role}
                  aria-label={"Add " + role}
                  value=""
                  onChange={(e) => {
                    const x = sounds.find((a) => a.id === e.target.value);
                    if (x)
                      change({
                        tracks: [...m.tracks, newTrack(x, role, m.durationMs)],
                      });
                  }}
                >
                  <option value="">+ {role}</option>
                  {sounds.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              ))}
            </div>
          </>
        ) : (
          <small>
            Scene, caption and audio tracks appear here after generation.
          </small>
        )}
      </div>
    </div>
  );
}
