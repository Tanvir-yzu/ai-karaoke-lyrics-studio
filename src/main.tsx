import { MotionStudio } from "./MotionStudio";
import { Settings, type SettingsPage } from "./Settings";
import { ExportProgress, type ExportStatus } from "./ExportProgress";
import { Quality as ExportCenter } from "./Quality";
import { Rail, Palette, Splitter, StatusBar, useLayout } from "./Shell";
import { ModelPage } from "./ModelPage";
import { Doctor } from "./Doctor";
import { useUpdates } from "./Updates";
import {
  installWithResume,
  saveBeforeUpgrade,
  takeResumeProject,
} from "./updatePolicy";
import { version as appVersion } from "../package.json";
import { SoftwareSecurity } from "./SoftwareSecurity";
import { AudioEditor } from "./AudioEditor";
import { masterFor } from "./effects";
import { Transfers } from "./Transfers";
import { Importer, insertion, transferText, type Plan } from "./Social";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Play,
  Pause,
  Save,
  FolderOpen,
  Link2,
  Sparkles,
  Plus,
  Music,
  Film,
  Image,
  Maximize,
  Volume2,
  ChevronLast,
  ChevronFirst,
  Check,
  PenLine,
  Minus,
  Square,
  X,
  LayoutGrid,
  List,
  AudioLines,
  Ellipsis,
  Trash2,
  LoaderCircle,
} from "lucide-react";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/noto-sans-sc/400.css";
import "@fontsource/noto-sans-sc/700.css";
import "@fontsource/noto-sans-bengali/400.css";
import "@fontsource/noto-sans-arabic/400.css";
import "./style.css";
import "./settings.css";
import { Publisher, routes, useReminders } from "./Publisher";

import { Button as B } from "./components/ui/button";
import {
  masterDuration,
  clock,
  fresh,
  sorted,
  useStudio,
  active,
  S,
  type Asset,
  type Line,
  type Project,
} from "./model";
import {
  ensureModel,
  gpuFailure,
  gateway,
  loadFonts,
  project,
  render,
  url,
  worker,
} from "./services";
import { paint } from "./paint";
import { Timeline, Wave } from "./Timeline";
import {
  Jobs,
  ResultCache,
  renderPreset,
  pipeline,
  stopJob,
  stage,
  progress as reportJob,
} from "./jobs";
import { Usage } from "./Usage";
import { mix, sync, type MediaMap } from "./Layers";
import { Portable } from "./portable";
import { Bulk, Editor, splitLine } from "./Editor";
import { Api, config, Inspector, Templates } from "./Inspector";
import { serialize } from "./subtitles";
const win = getCurrentWindow();
const save = (p: Project) => project("save", p);
type Recent = { id: string; name: string; updated: number };
type Log = { kind: string; detail: Record<string, unknown>; created: number };
const separationLabels = {
  starting: "Starting audio engine…",
  weights: "Checking model files and downloading if needed…",
  loading: "Verifying and loading model…",
  processing: "Processing audio",
  vocals: "Saving vocals.wav…",
  instrumental: "Saving instrumental.wav…",
};
type SeparationEvent =
  | {
      separation: "processing" | "vocals" | "instrumental";
      completed: number;
      total: number;
    }
  | { separation: "starting" | "weights" | "loading" };

function separationNote(event: SeparationEvent) {
  return event.separation === "processing"
    ? event.completed + " of " + event.total + " audio chunks processed"
    : separationLabels[event.separation];
}

function Studio({ initialMessage = "", restored = false } = {}) {
  const [settingsPage, setSettingsPage] = useState<SettingsPage>("Workspace");
  const [exportStatus, setExportStatus] = useState<ExportStatus>();
  const [cancelling, setCancelling] = useState(false);
  function cancelJob() {
    if (cancel.current) return;
    cancel.current = true;
    setCancelling(true);
    stopJob().catch(fail);
  }
  const [separation, setSeparation] = useState<SeparationEvent>();
  const layout = useLayout();
  const { p, edit, load } = useStudio();
  const [tab, Tab] = useState("Translation"),
    [modal, Open] = useState(""),
    [busy, Busy] = useState(""),
    [msg, Msg] = useState(initialMessage),
    [saved, Saved] = useState(restored ? "Saved" : "New project"),
    [time, Time] = useState(0),
    [playing, Playing] = useState(false),
    [id, Id] = useState(""),
    [list, ListMode] = useState(false),
    [safe, Safe] = useState(localStorage.safeGuide || ""),
    [quality, Quality] = useState(0.65),
    [speed, Speed] = useState(1),
    [search, Search] = useState(""),
    [recent, RecentList] = useState<Recent[]>([]),
    [logs, Logs] = useState<Log[]>([]),
    [revisions, Revisions] = useState<Project[]>([]),
    [autoSave, AutoSave] = useState(localStorage.autosave !== "off"),
    [loop, Loop] = useState(false);
  const audio = useRef<HTMLAudioElement>(null),
    video = useRef<HTMLVideoElement>(null),
    image = useRef<HTMLImageElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    cancel = useRef(false),
    saving = useRef(Promise.resolve()),
    ready = useRef(false),
    current = useRef(p);
  const song = p.assets.find((x) => x.id === p.audio),
    visual = p.assets.find((x) => x.id === p.visual),
    emptyPreview =
      !song &&
      !visual &&
      !p.layers.some(
        (l) =>
          ["main", "background", "image", "video"].includes(l.kind) &&
          p.assets.some((a) => a.id === l.asset),
      ),
    duration =
      masterDuration(p) || (visual?.kind === "video" ? visual.duration : 0),
    selected = p.lines.find((l) => l.id === id),
    live = duration ? p.lines.find((l) => active(l, time)) : undefined;
  const close = () => {
      if (modal === "AI Sync Doctor" && loop) {
        Loop(false);
        audio.current?.pause();
      }
      Open("");
    },
    fail = (e: unknown) => Msg(String(e instanceof Error ? e.message : e));
  const mixKey = JSON.stringify({ clips: mix(p), master: masterFor(p) }),
    [mixed, Mixed] = useState(""),
    sources = useRef<MediaMap>(new Map());
  useEffect(() => {
    let alive = true;
    const request = JSON.parse(mixKey);
    if (!p.audio || (!request.clips.length && !request.master)) {
      Mixed("");
      return;
    }
    const timer = setTimeout(() => {
      invoke<string>("mix", { asset: p.audio, ...request })
        .then((path) => {
          if (alive) {
            const a = audio.current;
            const t = a?.currentTime || 0;
            if (a)
              a.onloadedmetadata = () => {
                a.currentTime = t;
                a.onloadedmetadata = null;
              };
            Mixed(convertFileSrc(path));
          }
        })
        .catch((e) => {
          if (alive) {
            Mixed("");
            fail(e);
          }
        });
    }, 180);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [mixKey, p.audio]);
  useEffect(() => {
    const sub = listen<Parameters<typeof transferText>[0]>(
      "transfer",
      ({ payload }) => {
        Busy((old) => (old ? transferText(payload) : old));
      },
    );
    return () => {
      void sub.then((f) => f());
    };
  }, []);
  function run(label: string, f: () => Promise<void>) {
    if (busy) return;
    pipeline();
    Busy(label);
    Msg("");
    cancel.current = false;
    void f()
      .catch(fail)
      .finally(() => {
        pipeline();
        setCancelling(false);
        setExportStatus(undefined);
        Busy("");
      });
  }
  useEffect(() => {
    if (busy) reportJob(busy);
  }, [busy]);
  function persist(data = p) {
    Saved("Saving…");
    const job = saving.current.catch(() => undefined).then(() => save(data));
    saving.current = job;
    return job
      .then(() => {
        if (current.current === data) Saved("Saved");
      })
      .catch((e) => {
        Saved("Save failed");
        throw e;
      });
  }
  function seek(t: number) {
    const a = audio.current;
    if (!a || !duration) return;
    const x = Math.max(0, Math.min(Math.round(t), duration));
    a.currentTime = x / S;
    Time(x);
  }
  function play() {
    const a = audio.current;
    if (!a || !duration) return;
    if (a.paused) {
      if (a.currentTime * S >= duration) seek(0);
      a.playbackRate = speed;
      a.play().catch(fail);
    } else a.pause();
  }
  function switchTo(next: Project) {
    audio.current?.pause();
    load(next);
    Id("");
    Time(0);
    close();
    Loop(false);
  }
  function changeProject(next: Project) {
    run("Opening project", async () => {
      if (ready.current && saved !== "New project" && saved !== "Saved")
        await persist();
      switchTo(next);
    });
  }
  function open(name: string) {
    if (name === "Settings") setSettingsPage("Workspace");
    if (name === "Social Media Publisher") {
      Start(undefined);
      audio.current?.pause();
    }
    if (name === "Audio Editor" || name === "AI Motion Studio")
      audio.current?.pause();
    if (name === "Dashboard") {
      close();
      Tab("Translation");
      return;
    }
    if (name === "New Project") {
      changeProject(fresh());
      return;
    }
    if (name === "AI Tools") {
      Tab("Transcribe");
      close();
      return;
    }
    if (name === "My Projects") {
      project<Recent[]>("list").then(RecentList).catch(fail);
      project<Project[]>("revisions", { id: p.id }).then(Revisions).catch(fail);
    }
    if (name === "History & Usage")
      project<Log[]>("history").then(Logs).catch(fail);
    Open(name);
  }
  useEffect(() => {
    ready.current = true;
    const progress = listen<
      | SeparationEvent
      | { files: number; total: number }
      | { line: number; total: number }
      | { seconds: number; duration: number }
    >("progress", ({ payload: x }) => {
      if ("separation" in x) {
        setSeparation((current) => current && x);
        reportJob("HTDemucs · " + separationNote(x));
        return;
      }
      Busy((old) =>
        !old
          ? ""
          : "files" in x
            ? "Checked files " + x.files + " / " + x.total
            : "line" in x
              ? "Aligning line " + x.line + " / " + x.total
              : "Transcribed " +
                x.seconds.toFixed(1) +
                " / " +
                x.duration.toFixed(1) +
                " s",
      );
    });
    return () => {
      void progress.then((f) => f());
    };
  }, []);
  useEffect(() => {
    if (current.current === p && saved !== "Unsaved") return;
    current.current = p;
    Saved("Unsaved");
    if (!autoSave) return;
    const timer = setTimeout(() => persist(p).catch(fail), 600);
    return () => clearTimeout(timer);
  }, [p, autoSave]);
  useEffect(() => {
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    if (dialog && !dialog.contains(document.activeElement)) dialog.focus();
    const fn = listen("files", () => importFiles(true));
    const keys = (e: KeyboardEvent) => {
      if (dialog && e.key === "Tab") {
        const controls = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            'button:enabled,input:enabled,textarea:enabled,select:enabled,summary,[tabindex="0"]',
          ),
        ).filter((el) => el.getClientRects().length);
        const edge = e.shiftKey ? controls[0] : controls.at(-1);
        if (
          document.activeElement === edge ||
          document.activeElement === dialog
        ) {
          e.preventDefault();
          (e.shiftKey ? controls.at(-1) : controls[0])?.focus();
        }
        return;
      }
      if (e.ctrlKey && e.code === "KeyK" && !busy && !modal) {
        e.preventDefault();
        open("Commands");
        return;
      }
      if (e.key === "Escape") {
        if (msg) Msg("");
        else close();
        return;
      }
      if (
        (e.target as HTMLElement).matches(
          "input,select,textarea,[contenteditable]",
        ) ||
        busy
      )
        return;
      if (e.ctrlKey && e.key === "s") {
        e.preventDefault();
        persist().catch(fail);
      }
      if (modal) return;
      if (
        e.code === "Space" &&
        !(e.target as HTMLElement).closest("button,summary")
      ) {
        e.preventDefault();
        play();
      }
      if (e.ctrlKey && e.key === "z") useStudio.getState().undo();
      if (e.ctrlKey && e.key === "y") useStudio.getState().redo();
      if (e.key === "ArrowRight" || e.key === "ArrowLeft")
        seek(
          (audio.current?.currentTime || 0) * S +
            ((e.key === "ArrowRight" ? 1 : -1) * S) / p.fps,
        );
    };
    window.addEventListener("keydown", keys);
    return () => {
      void fn.then((f) => f());
      window.removeEventListener("keydown", keys);
    };
  }, [p, busy, modal, msg, speed, loop]);
  useEffect(() => {
    let raf = 0;
    let last = -1;
    const a = audio.current!,
      v = video.current;
    if (!duration) {
      a.pause();
      a.onloadedmetadata = null;
      if (!a.hasAttribute("src") && a.currentSrc) a.load();
      Playing(false);
      Time(0);
      Loop(false);
      if (emptyPreview) return;
    }
    function draw() {
      let t = duration ? Math.round(a.currentTime * S) : 0;
      if (
        p.masterEnd &&
        duration &&
        t >= duration &&
        !(loop && selected && !a.paused)
      ) {
        a.pause();
        if (t !== duration) a.currentTime = duration / S;
        t = duration;
      }
      if (loop && selected && !a.paused && t >= selected.end) {
        a.currentTime = selected.start / S;
      }
      if (v && v.readyState >= 2 && v.duration) {
        const target = a.currentTime % v.duration;
        if (
          !v.seeking &&
          Math.abs(v.currentTime - target) > (a.paused ? 0.016 : 0.09)
        )
          v.currentTime = target;
        if (a.paused && !v.paused) v.pause();
        if (!a.paused && v.paused) {
          v.playbackRate = a.playbackRate;
          v.play().catch(fail);
        }
      }
      sync(sources.current, p, t, !a.paused, a.playbackRate, fail);
      if (canvas.current)
        paint(
          canvas.current,
          p,
          t,
          visual?.kind === "image" ? image.current : v,
          safe,
          sources.current,
        );
      if (Math.abs(t - last) > 25000 || (a.paused && t !== last)) {
        Time(t);
        last = t;
      }
      if (!a.paused) raf = requestAnimationFrame(draw);
    }
    function start() {
      cancelAnimationFrame(raf);
      draw();
    }
    const events = [
      "play",
      "pause",
      "seeked",
      "loadeddata",
      "timeupdate",
      "ended",
    ];
    for (const e of events) a.addEventListener(e, start);
    v?.addEventListener("seeked", start);
    v?.addEventListener("loadeddata", start);
    image.current?.addEventListener("load", start);
    const extra = Array.from(sources.current.values());
    extra.forEach((x) => {
      for (const e of ["load", "loadeddata", "seeked"])
        x.addEventListener(e, start);
    });
    let mounted = true;
    loadFonts(p)
      .then(() => {
        if (mounted) start();
      })
      .catch(fail);
    start();
    const img = image.current;
    return () => {
      mounted = false;
      extra.forEach((x) => {
        for (const e of ["load", "loadeddata", "seeked"])
          x.removeEventListener(e, start);
      });
      cancelAnimationFrame(raf);
      for (const e of events) a.removeEventListener(e, start);
      v?.removeEventListener("seeked", start);
      v?.removeEventListener("loadeddata", start);
      img?.removeEventListener("load", start);
    };
  }, [p, safe, quality, loop, selected, speed]);
  useEffect(() => {
    document
      .getElementById("lyric-" + live?.id)
      ?.scrollIntoView({ block: "nearest" });
  }, [live?.id]);
  function uploadAudio() {
    run("Importing audio...", async () => {
      const a = await stage("import", () =>
        invoke<Asset | null>("import_audio"),
      );
      if (!a || cancel.current) return;
      const assets = p.assets.some((x) => x.id === a.id)
        ? p.assets
        : [...p.assets, a];
      if (
        p.audio &&
        p.audio !== a.id &&
        !confirm(
          "Use this audio as the main track? Existing lyrics and mix clips stay in place. Cancel to add it only to the library.",
        )
      ) {
        edit({ assets });
        return;
      }
      audio.current?.pause();
      Time(0);
      edit({ assets, audio: a.id, stem: "audio", vocals: false });
      if (mix(p).length)
        Msg(
          "Timeline mix is active. Select Original audio to download this file.",
        );
    });
  }
  function saveAudio(source: string, ext: string) {
    run("Saving audio...", async () => {
      const path = await stage("export_audio", () =>
        invoke<string | null>("export_audio", {
          asset: p.audio,
          source,
          clips: source === "mix" || source === "edited" ? mix(p) : [],
          master: source === "edited" ? masterFor(p) : null,
          ext,
        }),
      );
      if (path) Msg("Audio saved to " + path);
    });
  }
  function importFiles(dropFiles = false) {
    run("Reading media and generating proxies…", async () => {
      const files = await stage("import", () =>
        invoke<Asset[]>("import_media", { dropFiles }),
      );
      if (!files.length) return;
      const assets = [
        ...p.assets,
        ...files.filter(
          (x, i) =>
            !p.assets.some((y) => y.id === x.id) &&
            files.findIndex((z) => z.id === x.id) === i,
        ),
      ];
      edit({
        assets,
        audio: p.audio || files.find((x) => x.audio)?.id || "",
        visual: p.visual || files.find((x) => x.video)?.id || "",
      });
      close();
    });
  }
  function remove() {
    if (!selected || p.locked || selected.locked)
      return fail("Select an unlocked line");
    if (confirm("Delete this line?"))
      edit({ lines: p.lines.filter((x) => x !== selected) });
  }
  function split() {
    try {
      if (!selected || p.locked) return;
      const parts = splitLine(selected, time);
      if (
        confirm("Split at the next character? Translate the new lines again.")
      )
        edit({
          lines: sorted([...p.lines.filter((x) => x !== selected), ...parts]),
        });
    } catch (e) {
      fail(e);
    }
  }
  async function insertDownload(asset: Asset, plan: Plan, create: boolean) {
    if (cancel.current) return;
    let base = useStudio.getState().p;
    if (create) {
      await persist(base);
      base = { ...fresh(), name: asset.name.replace(/\.[^.]+$/, "") };
      switchTo(base);
    }
    if (
      plan.insert &&
      ((asset.video && base.visual) ||
        (asset.audio && base.audio) ||
        base.layers.length ||
        base.lines.length)
    ) {
      if (
        !confirm(
          "Replace matching main media tracks? Existing lyrics will be kept and may need retiming. Cancel to keep this file in Downloads.",
        )
      )
        return;
    }
    const next = insertion(base, asset, plan);
    audio.current?.pause();
    if (audio.current) audio.current.currentTime = 0;
    Time(0);
    edit(next);
    if (plan.save) await persist(next);
    close();
    if (!plan.insert || !asset.audio || cancel.current) return;
    if (plan.transcribe && (base.lines.length || base.transcript.length)) {
      Msg(
        "Existing lyrics preserved. Use a new project for automatic transcription.",
      );
      return;
    }
    if (plan.transcribe || plan.separate) {
      const autoTranslate = plan.transcribe && plan.translate;
      await processProject(
        plan.transcribe ? "auto" : "separate",
        false,
        {
          ...next,
          vocals: plan.separate,
          autoAlign: plan.align,
          autoTranslate,
        },
        plan.pinyin,
      );
    }
  }
  function process(op: string, only = false) {
    run("Processing " + op + "...", () => processProject(op, only, p, true));
  }
  async function processProject(
    op: string,
    only: boolean,
    p: Project,
    pinyin: boolean,
  ) {
    const song = p.assets.find((a) => a.id === p.audio),
      duration = masterDuration(p);
    if (["txt", "lrc", "srt", "ass", "json"].includes(op)) {
      await invoke("write_lyrics", { ext: op, content: serialize(p, op) });
      return;
    }
    if (!song) throw Error("Import audio or a music video first.");
    if (p.locked) throw Error("Unlock the lyrics track first.");
    await persist(p);
    let rows = p.lines,
      language = p.language;
    const params = {
      asset: p.audio,
      device: p.device,
      model: p.model,
      compute: p.compute,
      language,
      threads: p.threads,
      workers: p.workers,
      batch: p.batch,
      reuse: p.reuse,
      temperature: p.temperature,
      beam: p.beam,
      prompt: p.prompt,
      vad: p.vad,
      vocals: p.vocals,
    };
    if (
      (op === "auto" || op === "transcribe") &&
      (!(await ensureModel(params.model, Busy)) || cancel.current)
    )
      return;
    if (op === "separate" || (op === "auto" && p.vocals && !song.stems)) {
      if (
        !confirm(
          "Run Demucs locally? Missing HTDemucs weights will download from Hugging Face.",
        )
      )
        return;
      Busy("Separating vocals…");
      setSeparation({ separation: "starting" });
      try {
        await worker("separate", { ...params, vocals: false });
      } finally {
        setSeparation(undefined);
      }
      edit({
        assets: p.assets.map((a) => (a === song ? { ...a, stems: true } : a)),
      });
      await persist(useStudio.getState().p);
      if (op === "separate") return;
    }
    if (["transcribe", "auto", "audio"].includes(op)) {
      if (
        rows.some(
          (l) => l.locked || l.chars.some((c) => c.locked || c.pyLocked),
        )
      )
        throw Error(
          "Locked corrections found. Duplicate the project or unlock before replacing.",
        );
      if (
        rows.length &&
        !confirm(
          "Replace current lyrics and translations with a new transcription?",
        )
      )
        return;
      if (op === "audio") {
        rows = [];
        const count = Math.ceil(duration / (600 * S));
        for (let chunk = 0; chunk < count; chunk++) {
          if (cancel.current) throw Error("Cancelled");
          Busy("OpenAI audio " + (chunk + 1) + " / " + count);
          const result = await gateway("audio", {
            provider: "OpenAI",
            asset: p.audio,
            project: p.id,
            chunk,
          });
          const next = await worker<Line[]>("provider", {
            result,
            offset: chunk * 600,
          });
          rows.push(...next);
          if (next.length) {
            edit({ lines: rows.slice(), transcript: rows.slice() });
            await persist(useStudio.getState().p);
          }
        }
      } else {
        Busy("Transcribing on " + p.device + "…");
        const local = (device: string, compute: string) =>
          worker<{ lines: Line[]; language: string }>("transcribe", {
            ...params,
            device,
            compute,
          });
        const result = await local(params.device, params.compute).catch(
          async (e) => {
            if (
              params.device !== "cuda" ||
              !gpuFailure(e) ||
              cancel.current ||
              !confirm(String(e) + "\nRetry on CPU using INT8?")
            )
              throw e;
            edit({ device: "cpu", compute: "int8" });
            Busy("Retrying on CPU…");
            return local("cpu", "int8");
          },
        );
        rows = result.lines;
        language = result.language;
        if (
          rows.some((l) => /(.{1,12})\1{7}/u.test(l.text.replace(/\s/g, ""))) &&
          confirm(
            "Excessive repetition detected. Retry locally without previous segment context? Cancel keeps the current transcription for review.",
          )
        ) {
          const retry = await worker<{ lines: Line[]; language: string }>(
            "transcribe",
            {
              ...params,
              device: useStudio.getState().p.device,
              compute: useStudio.getState().p.compute,
              context: false,
            },
          );
          rows = retry.lines;
          language = retry.language;
        }
      }
      if (rows.some((l) => l.start < 0 || l.start >= duration))
        throw Error("Transcription outside audio bounds");
      rows = rows.map((l) => ({
        ...l,
        end: Math.min(duration, l.end),
        chars: l.chars
          .filter((c) => c.start < duration)
          .map((c) => ({ ...c, end: Math.min(c.end, duration) })),
      }));
      edit({ lines: rows, transcript: rows, language });
      await persist(useStudio.getState().p);
    }
    if (!rows.length) throw Error("Add lyrics first");
    const eligible = (l: Line) => !l.locked && (!only || l.id === selected?.id);
    if (op === "align" || (op === "auto" && p.autoAlign)) {
      if (
        language !== "zh" &&
        !confirm(
          "WhisperX may download a large alignment model for this language. Continue?",
        )
      )
        return;
      if (!language) throw Error("Choose an alignment language first");
      Busy("Loading WhisperX…");
      const result = await worker<Line[]>("align", {
        ...params,
        device: p.alignmentDevice || "cpu",
        language,
        lines: rows.filter(eligible),
      });
      rows = rows.map((l) => result.find((x) => x.id === l.id) || l);
      edit({ lines: rows });
      await persist(useStudio.getState().p);
    }
    if ((op === "auto" && pinyin) || op === "pinyin") {
      Busy("Generating Pinyin…");
      const updated = await worker<Line[]>("pinyin", {
        lines: rows.filter(eligible),
        style: "tone",
      });
      const byID = new Map(updated.map((l) => [l.id, l]));
      rows = rows.map((l) => byID.get(l.id) || l);
      edit({ lines: rows });
      await persist(useStudio.getState().p);
    }
    if (op === "translate" || (op === "auto" && p.autoTranslate)) {
      if (!p.targets.length) throw Error("Choose a target language");
      const batches = [];
      for (const target of p.targets) {
        if (cancel.current) return;
        const existing = rows.filter(
          (l) => eligible(l) && l.translations[target]?.trim(),
        );
        const replace =
          existing.length > 0 &&
          confirm(
            "Replace " +
              existing.length +
              " existing " +
              target +
              " translations? Cancel keeps these translations and fills only empty fields.",
          );
        const pending = rows
          .filter(
            (l) => eligible(l) && (replace || !l.translations[target]?.trim()),
          )
          .map(({ id, text }) => ({ id, text }));
        for (let start = 0; start < pending.length; start += 24) {
          batches.push({
            target,
            start,
            total: pending.length,
            rows: pending.slice(start, start + 24),
            project: p.id,
            style: p.mode,
          });
        }
        if (!pending.length)
          Msg("No eligible untranslated lines for " + target);
      }
      if (!batches.length || cancel.current) return;
      const token = await invoke<string>("translation_run", { plan: batches });
      try {
        for (const batch of batches) {
          if (cancel.current) return;
          const { target, start, total, rows: data } = batch;
          Busy(
            "Translating into " +
              target +
              " · " +
              (start + 1) +
              "–" +
              (start + data.length) +
              " / " +
              total,
          );
          const send = (provider: string) =>
            gateway<{ id: string; translation: string }[]>("translate", {
              ...config(provider),
              run: token,
              project: batch.project,
              style: batch.style,
              target,
              rows: data,
            });
          const translated = await send(p.provider).catch(async (e) => {
            const next = p.fallback;
            if (
              !next ||
              next === p.provider ||
              cancel.current ||
              !/Rate limited|Provider HTTP 50[234]|Authentication or permission/.test(
                String(e),
              )
            )
              throw e;
            return send(next);
          });
          rows = rows.map((l) => {
            const r = translated.find((x) => x.id === l.id);
            return r
              ? {
                  ...l,
                  translations: {
                    ...l.translations,
                    [target]: r.translation,
                  },
                }
              : l;
          });
          edit({ lines: rows });
          await persist(useStudio.getState().p);
        }
      } finally {
        await invoke("translation_run", { finish: token });
      }
    }
  }
  const [start, Start] = useState<{ path: string; route: string }>();
  useReminders(Msg);
  const updater = useUpdates(
    async (install) => {
      if (busy || !ready.current) throw Error("Waiting for Active Jobs");
      Busy("Preparing update…");
      try {
        await saveBeforeUpgrade(
          () => useStudio.getState().p,
          persist,
          () =>
            installWithResume(localStorage, useStudio.getState().p.id, install),
        );
      } finally {
        Busy("");
      }
    },
    () => {
      setSettingsPage("Updates");
      Open("Settings");
    },
  );
  function exportVideo() {
    audio.current?.pause();
    Open("Export video");
  }
  function doExport(route: string, items: Project[]) {
    close();
    audio.current?.pause();
    run("Preparing export…", async () => {
      await persist(p);
      const paths: string[] = [];
      for (const item of items) {
        if (cancel.current) throw Error("Export cancelled");
        const path = await stage(
          "render",
          async () => {
            const path = await render(
              item,
              (label, stats) => {
                Busy(paths.length + 1 + "/" + items.length + " ? " + label);
                setExportStatus(
                  stats && {
                    ...stats,
                    output: paths.length + 1,
                    outputs: items.length,
                    width: item.width,
                    height: item.height,
                    fps: item.fps,
                    encoder: item.encoder,
                  },
                );
              },
              () => cancel.current,
            );
            setExportStatus(undefined);
            if (!path) throw Error("Export cancelled");
            return path;
          },
          false,
          undefined,
          renderPreset.parse(item),
        );
        paths.push(path);
        if (path) {
          Msg("Validated MP4 · " + paths.join(" · "));
          if (route !== routes[0]) {
            Start({ path, route });
            Open("Social Media Publisher");
            const platform = route.startsWith("Export and Open ")
              ? route.slice(16)
              : "";
            if (platform)
              await invoke("publisher", {
                action: "openSite",
                data: { platform },
              });
          }
        }
      }
    });
  }
  const choose = (l: Line) => {
    Id(l.id);
    seek(l.start);
  };
  const mediaCards = (
    <div className={list ? "media list" : "media"}>
      {p.assets
        .filter((a) => a.name.toLowerCase().includes(search.toLowerCase()))
        .map((a) => (
          <button
            key={a.id}
            title={
              a.name +
              " · " +
              (a.video
                ? a.video.width +
                  "×" +
                  a.video.height +
                  " · " +
                  a.video.r_frame_rate +
                  " fps"
                : "") +
              (a.audio
                ? " " +
                  a.audio.codec_name +
                  " " +
                  a.audio.sample_rate +
                  " Hz · " +
                  a.audio.channels +
                  " channels"
                : "") +
              " · " +
              (+a.format.size / 1e6).toFixed(2) +
              " MB"
            }
            onClick={() => {
              Id(a.id);
              open("Media Library");
            }}
          >
            <div className="tile">
              {a.video ? (
                <img src={convertFileSrc(a.thumb)} />
              ) : (
                <>
                  <Music />
                  <Wave peaks={a.peaks} />
                </>
              )}
              {(a === song || a === visual) && <Check className="tick" />}
              <small>{a.duration ? clock(a.duration) : "Still"}</small>
            </div>
            <span>
              {a.video ? a.kind === "image" ? <Image /> : <Film /> : <Music />}
              {a.name}
            </span>
          </button>
        ))}
    </div>
  );
  const modalBody = () => {
    if (modal === "AI Motion Studio")
      return (
        <MotionStudio
          run={run}
          busy={Busy}
          stop={() => cancel.current}
          persist={persist}
        />
      );
    if (modal === "AI Sync Doctor")
      return (
        <Doctor
          {...{
            duration,
            run,
            seek,
            choose,
            selected,
            time,
            playing,
            play,
            loop,
            open,
          }}
          repeat={Loop}
        />
      );
    if (modal === "Commands") return <Palette open={open} />;
    if (modal === "Export video")
      return <ExportCenter p={p} start={doExport} />;
    if (modal === "Social Media Publisher")
      return <Publisher start={start} notify={Msg} />;
    if (modal === "My Projects")
      return (
        <div className="stack">
          <B
            onClick={() =>
              changeProject({
                ...p,
                id: crypto.randomUUID(),
                name: p.name + " copy",
              })
            }
          >
            Save as new copy
          </B>
          <Portable open={changeProject} fail={fail} />
          {recent.map((x) => (
            <div key={x.id} className="row card">
              <button
                className="grow"
                onClick={() =>
                  project<Project>("open", { id: x.id })
                    .then(changeProject)
                    .catch(fail)
                }
              >
                {x.name}
              </button>
              <small>{new Date(x.updated * 1000).toLocaleString()}</small>
              <button
                title="Delete project"
                onClick={async () => {
                  if (x.id === p.id)
                    return fail(
                      "Open a different project before deleting this one",
                    );
                  if (confirm("Delete " + x.name + " and revisions?"))
                    try {
                      await project("delete", { id: x.id });
                      open(modal);
                    } catch (e) {
                      fail(e);
                    }
                }}
              >
                <Trash2 />
              </button>
            </div>
          ))}
          {revisions.length > 0 && (
            <h4>Recover earlier versions of this project</h4>
          )}
          {revisions.map((x, i) => (
            <B
              key={i}
              onClick={() =>
                changeProject({
                  ...x,
                  id: crypto.randomUUID(),
                  name: x.name + " recovered",
                })
              }
            >
              {i + 1} · {x.name} · {x.lines.length} lines
            </B>
          ))}
        </div>
      );
    if (modal === "Social Media Importer")
      return (
        <Importer
          run={run}
          apply={insertDownload}
          local={() => importFiles()}
          fail={fail}
        />
      );
    if (modal === "Audio Editor")
      return (
        <AudioEditor
          key={p.audio}
          position={time}
          run={run}
          close={close}
          upload={uploadAudio}
        />
      );
    if (modal === "Audio & Lyrics")
      return (
        <Transfers
          key={p.audio}
          editor={() => open("Audio Editor")}
          upload={uploadAudio}
          lyrics={() => open("Import lyrics")}
          saveAudio={saveAudio}
          saveLyrics={(ext, content) =>
            run("Saving lyrics...", () =>
              invoke<void>("write_lyrics", { ext, content }),
            )
          }
        />
      );
    if (modal === "Media Library")
      return (
        <div className="stack">
          <B onClick={() => importFiles()}>Import media</B>
          <B onClick={() => open("Social Media Importer")}>Import from URL</B>
          <input
            placeholder="Search files"
            value={search}
            onChange={(e) => Search(e.target.value)}
          />
          {[...p.assets]
            .sort((a, b) => a.name.localeCompare(b.name))
            .filter((a) => a.name.toLowerCase().includes(search.toLowerCase()))
            .map((a) => (
              <div className="card stack" key={a.id}>
                <strong>{a.name}</strong>
                <small>
                  {a.video &&
                    a.video.width +
                      " × " +
                      a.video.height +
                      " · " +
                      a.video.r_frame_rate +
                      " fps · "}
                  {a.audio &&
                    a.audio.codec_name +
                      " · " +
                      a.audio.sample_rate +
                      " Hz · " +
                      a.audio.channels +
                      " ch"}{" "}
                  · {(+a.format.size / 1e6).toFixed(2)} MB · {a.format.bit_rate}{" "}
                  bps
                </small>
                <div className="row">
                  {a.video && (
                    <B
                      onClick={() => edit({ visual: a === visual ? "" : a.id })}
                    >
                      {a === visual ? "Hide visual" : "Use visual"}
                    </B>
                  )}
                  {a.audio && (
                    <B
                      onClick={() => {
                        if (p.lines.some((l) => l.end > a.duration))
                          return fail("Lyrics exceed new audio duration");
                        edit({ audio: a.id, stem: "audio", vocals: false });
                        Time(0);
                      }}
                    >
                      {a === song ? "Audio selected" : "Use audio"}
                    </B>
                  )}
                  <B
                    onClick={() => {
                      const layers = p.layers.filter(
                        (layer) => layer.asset !== a.id,
                      );
                      const count = p.layers.length - layers.length;
                      if (
                        !confirm(
                          `Remove this media${count ? " and " + count + " linked layers" : ""} from the project? Lyrics and translations will be kept.`,
                        )
                      )
                        return;
                      if (a === song || (!song && a === visual)) {
                        audio.current?.pause();
                        if (audio.current)
                          audio.current.onloadedmetadata = null;
                        Mixed("");
                        Time(0);
                        Playing(false);
                        Loop(false);
                        Id("");
                      }
                      edit({
                        layers,
                        assets: p.assets.filter((x) => x !== a),
                        audio: a === song ? "" : p.audio,
                        visual: a === visual ? "" : p.visual,
                        ...(a === song ? { stem: "audio", vocals: false } : {}),
                      });
                    }}
                  >
                    Remove
                  </B>
                </div>
              </div>
            ))}
        </div>
      );
    if (modal === "API Management") return <Api fail={fail} />;
    if (modal === "AI Model Manager") return <ModelPage run={run} />;
    if (modal === "Templates") return <Templates close={close} />;
    if (modal === "Import lyrics")
      return <Bulk duration={duration} close={close} fail={fail} />;
    if (modal === "Edit lyrics" || modal === "Add line")
      return duration ? (
        <Editor
          line={
            modal === "Edit lyrics" ? selected || live || p.lines[0] : undefined
          }
          duration={duration}
          t={time}
          play={play}
          rate={speed}
          speed={(v) => {
            Speed(v);
            if (audio.current) audio.current.playbackRate = v;
          }}
          loop={loop}
          repeat={(v) => {
            Id((selected || live || p.lines[0])?.id || "");
            Loop(v);
          }}
          seek={seek}
          close={close}
          fail={fail}
        />
      ) : (
        <p>Import a song first to set the timeline duration.</p>
      );
    if (modal === "History & Usage")
      return (
        <div className="stack">
          <Jobs
            fail={fail}
            retry={(k, model, preset) => {
              close();
              if (k === "download" && model) {
                if (
                  confirm(
                    "Resume or restart the " +
                      model +
                      " download? This can use several GB.",
                  )
                )
                  run("Downloading " + model, async () => {
                    await worker("download", { model });
                  });
              } else if (k === "import") importFiles();
              else if (k === "motion_render") open("AI Motion Studio");
              else if (k === "render" && preset) {
                if (preset.masterEnd > (song?.duration || 0))
                  return fail(
                    "Original duration no longer fits. Review export settings.",
                  );
                if (
                  confirm(
                    "Retry this output on the current project? " +
                      preset.width +
                      "×" +
                      preset.height +
                      " · " +
                      preset.fps +
                      " fps · " +
                      preset.encoder,
                  )
                )
                  doExport(routes[0], [{ ...p, ...preset }]);
              } else if (k === "render") exportVideo();
              else process(k);
            }}
          />
          <ResultCache fail={fail} />
          <Usage logs={logs} fail={fail} />
        </div>
      );
    if (modal === "Settings")
      return (
        <Settings
          page={settingsPage}
          change={setSettingsPage}
          layout={layout}
          updates={updater.panel}
          publishing={() => {
            Start({ path: "", route: "Settings" });
            Open("Social Media Publisher");
          }}
          autosave={autoSave}
          toggleSave={() => {
            localStorage.autosave = autoSave ? "off" : "on";
            AutoSave(!autoSave);
          }}
          safe={safe}
          setSafe={(value) => {
            localStorage.safeGuide = value;
            Safe(value);
          }}
          quality={quality}
          setQuality={Quality}
          loop={loop}
          toggleLoop={() => Loop(!loop)}
        />
      );
    if (modal === "Help")
      return (
        <div className="stack">
          <p>
            Import an audio file or music video. Choose AI Tools to transcribe
            or use + in Lyrics for manual timing. Download missing weights in AI
            Model Manager.
          </p>
          <p>
            Click a lyric to seek. Double-click to edit. Drag a clip or its
            edges to change timing. Use Alignment for Pinyin and WhisperX.
            Configure keys and model IDs in API Management.
          </p>
          <p>
            Space plays or pauses. Arrow keys step frames. Ctrl+Z and Ctrl+Y
            undo and redo. Ctrl+S saves.
          </p>
          <p>
            Export uses the selected original audio. The visual loops when
            shorter than the song. Review recognition and estimated timings
            before exporting.
          </p>
        </div>
      );
    return (
      <div className="stack">
        <img
          className="about-logo"
          src="/karaflow.png"
          alt="KaraFlow AI Karaoke Lyrics Studio"
        />
        <SoftwareSecurity updates={updater.about} />
      </div>
    );
  };
  return (
    <main style={layout.style}>
      {updater.toast}
      <header data-tauri-drag-region>
        <div className="brand" data-tauri-drag-region>
          <img src="/karaflow-icon.png" alt="" draggable={false} />
          KaraFlow <small>v{appVersion}</small>
        </div>
        <label className="projectName">
          Project{" "}
          <input
            value={p.name}
            onChange={(e) => edit({ name: e.target.value })}
          />
          <PenLine />
        </label>
        <small className="saved">
          {saved === "Saved" && <Check />}
          {saved}
        </small>
        <B onClick={() => open("My Projects")}>
          <FolderOpen />
          Open
        </B>
        <B onClick={() => persist().catch(fail)}>
          <Save />
          Save
        </B>
        <B variant="default" onClick={exportVideo}>
          Export Video <Play fill="white" size={13} />
        </B>
        <div className="window">
          {updater.bell}
          <button aria-label="Minimize" onClick={() => win.minimize()}>
            <Minus />
          </button>
          <button aria-label="Maximize" onClick={() => win.toggleMaximize()}>
            <Square />
          </button>
          <button
            aria-label="Close"
            onClick={async () => {
              if (busy)
                return fail("Finish or cancel the current job before closing");
              try {
                if (saved !== "New project" && saved !== "Saved")
                  await persist();
                await win.close();
              } catch (e) {
                fail(e);
              }
            }}
          >
            <X />
          </button>
        </div>
      </header>
      <div className="workspace">
        <Rail
          open={open}
          active={modal || (tab === "Transcribe" ? "AI Tools" : "Dashboard")}
          layout={layout}
        />
        <div className="left">
          <section className="panel library">
            <div className="row">
              <h3 className="grow">Project Media</h3>
              <button
                title="Grid"
                className={!list ? "on" : ""}
                onClick={() => ListMode(false)}
              >
                <LayoutGrid />
              </button>
              <button
                title="List"
                className={list ? "on" : ""}
                onClick={() => ListMode(true)}
              >
                <List />
              </button>
            </div>
            <div className="row">
              <B className="import" onClick={() => importFiles()}>
                <Plus />
                Import
              </B>
              <B
                title="Import from URL"
                aria-label="Import from URL"
                onClick={() => open("Social Media Importer")}
              >
                <Link2 /> URL
              </B>
            </div>
            {p.assets.length ? (
              mediaCards
            ) : (
              <button className="drop" onClick={() => importFiles()}>
                <AudioLines />
                <strong>Drop media here</strong>
                <small>Audio, video or image</small>
              </button>
            )}
          </section>
          <section className="panel lyrics">
            <div className="row">
              <h3 className="grow">
                Lyrics {p.transcript.length > 0 && "· AI"}
              </h3>
              <small>{p.lines.length} lines</small>
              <button title="Add line" onClick={() => open("Add line")}>
                <Plus />
              </button>
            </div>
            <div className="lines">
              {p.lines.map((l, i) => (
                <div
                  id={"lyric-" + l.id}
                  key={l.id}
                  className={
                    "row lyric " +
                    (live === l ? "current " : "") +
                    (selected === l ? "chosen" : "")
                  }
                  onDoubleClick={() => {
                    Id(l.id);
                    open("Edit lyrics");
                  }}
                >
                  <button onClick={() => choose(l)}>
                    {live === l ? <Play fill="white" /> : i + 1}
                  </button>
                  <button className="grow" onClick={() => choose(l)}>
                    {l.text}
                    <small>
                      {clock(l.start)} – {clock(l.end)} ·{" "}
                      {l.chars.some((c) => c.source === "acoustic")
                        ? "WhisperX"
                        : l.chars.some((c) => c.source === "manual")
                          ? "Manual"
                          : l.chars.some((c) => c.source === "whisper")
                            ? "Whisper"
                            : "Estimated"}
                    </small>
                  </button>
                  <button
                    title="Edit line"
                    onClick={() => {
                      Id(l.id);
                      open("Edit lyrics");
                    }}
                  >
                    <Ellipsis />
                  </button>
                </div>
              ))}
              {!p.lines.length && (
                <div className="empty">
                  <CaptionsIcon />
                  <p>Start with a song, or bring your own timed lyrics.</p>
                  <button
                    className="link"
                    onClick={() => open("Import lyrics")}
                  >
                    Import lyrics
                  </button>
                </div>
              )}
            </div>
            <B
              onClick={() =>
                p.lines.length ? open("Edit lyrics") : Tab("Transcribe")
              }
            >
              {p.lines.length ? <PenLine /> : <Sparkles />}
              {p.lines.length
                ? "Edit Lyrics & Translation"
                : "Set up Auto Generate"}
            </B>
          </section>
        </div>
        <Splitter field="library" layout={layout} />
        <section className="preview">
          <div
            className="screen"
            onDoubleClick={() => canvas.current?.requestFullscreen()}
          >
            {!emptyPreview ? (
              <canvas
                ref={canvas}
                width={Math.round(p.width * quality)}
                height={Math.round(p.height * quality)}
                style={{ aspectRatio: p.width + "/" + p.height }}
              />
            ) : (
              <div className="welcome">
                <strong>
                  {p.lines.length
                    ? "No media selected"
                    : "Build your first karaoke video"}
                </strong>
                <span>
                  {p.lines.length
                    ? "Your lyrics are still in this project. Import media to preview them."
                    : "Import a song to begin"}
                </span>
                <B onClick={() => importFiles()} variant="default">
                  <Plus />
                  Import media
                </B>
                {p.lines.length > 0 && (
                  <B onClick={() => open("New Project")}>Start a new project</B>
                )}
              </div>
            )}
          </div>
          {p.layers.map((l) => {
            const a = p.assets.find((x) => x.id === l.asset);
            if (
              !a ||
              !["main", "background", "image", "video"].includes(l.kind)
            )
              return null;
            const ref = (el: HTMLImageElement | HTMLVideoElement | null) => {
              if (el) sources.current.set(l.id, el);
              else sources.current.delete(l.id);
            };
            return a.kind === "video" ? (
              <video
                key={l.id}
                ref={ref}
                crossOrigin="anonymous"
                src={url(a)}
                muted
                loop
                hidden
              />
            ) : (
              <img
                key={l.id}
                ref={ref}
                crossOrigin="anonymous"
                hidden
                src={url(a)}
              />
            );
          })}
          <audio
            ref={audio}
            src={
              (song && mixed) ||
              url(song, p.stem) ||
              (visual?.kind === "video" ? url(visual) : undefined)
            }
            onPlay={() => Playing(true)}
            onPause={() => Playing(false)}
            onError={() => {
              if (song) fail("Audio unavailable. Reimport the source.");
            }}
          />
          {visual?.kind === "video" && (
            <video
              hidden
              crossOrigin="anonymous"
              muted
              loop
              ref={video}
              src={url(visual)}
            />
          )}
          {visual?.kind === "image" && (
            <img hidden crossOrigin="anonymous" ref={image} src={url(visual)} />
          )}
          <div className="controls">
            <button
              aria-label="Play or pause"
              disabled={!duration}
              onClick={play}
            >
              {playing ? <Pause /> : <Play fill="white" />}
            </button>
            <button
              title="Previous frame"
              disabled={!duration}
              onClick={() => seek(time - S / p.fps)}
            >
              <ChevronFirst />
            </button>
            <button
              title="Next frame"
              disabled={!duration}
              onClick={() => seek(time + S / p.fps)}
            >
              <ChevronLast />
            </button>
            <span>
              {clock(time)} / {clock(duration)}
            </span>
            <input
              aria-label="Seek"
              disabled={!duration}
              type="range"
              max={duration || 1}
              value={time}
              onChange={(e) => seek(+e.target.value)}
            />
            <select
              aria-label="Speed"
              value={speed}
              onChange={(e) => {
                Speed(+e.target.value);
                audio.current!.playbackRate = +e.target.value;
                if (video.current) video.current.playbackRate = +e.target.value;
              }}
            >
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
            <div className="volume">
              <Volume2 />
              <input
                aria-label="Volume"
                type="range"
                defaultValue={1}
                max={1}
                step=".01"
                onChange={(e) => (audio.current!.volume = +e.target.value)}
              />
            </div>
            <button
              title="Fullscreen"
              disabled={emptyPreview}
              onClick={() => canvas.current?.requestFullscreen()}
            >
              <Maximize />
            </button>
          </div>
        </section>
        <Splitter field="inspector" layout={layout} />
        <Inspector
          tab={tab}
          setTab={Tab}
          open={open}
          run={run}
          process={process}
          selected={selected}
          exportVideo={exportVideo}
        />
      </div>
      <Splitter field="timeline" layout={layout} />
      <Timeline
        t={time}
        duration={duration || S}
        seek={seek}
        select={(l) => Id(l.id)}
        selected={selected}
        remove={remove}
        split={split}
        fail={fail}
      />
      <StatusBar device={p.device} layout={layout} open={open} tab={tab} />
      {modal && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={modal}
            tabIndex={-1}
            className={
              "panel modal" +
              (modal === "AI Motion Studio" ? " motionDialog" : "") +
              (modal === "Settings" ? " settingsModal" : "") +
              (modal === "AI Sync Doctor" ? " wide" : "") +
              (modal === "Social Media Publisher" ? " publisher-modal" : "")
            }
          >
            <div className="row">
              <h2 className="grow">{modal}</h2>
              <button aria-label="Close dialog" onClick={close}>
                <X />
              </button>
            </div>
            {modalBody()}
          </section>
        </div>
      )}
      {busy && (
        <div className="veil">
          {exportStatus ? (
            <ExportProgress
              status={exportStatus}
              cancel={cancelJob}
              cancelling={cancelling}
            />
          ) : (
            <div className="panel row busy">
              <LoaderCircle className="animate-spin" />
              {separation ? (
                <div className="separationStatus" role="status">
                  <strong>
                    {separation.separation === "vocals" ||
                    separation.separation === "instrumental"
                      ? separationLabels[separation.separation]
                      : "Separating vocals"}
                  </strong>
                  <small>
                    HTDemucs · 955717e8 ·{" "}
                    {p.device === "cuda" ? "NVIDIA GPU (CUDA)" : "CPU"}
                  </small>
                  {"completed" in separation ? (
                    <>
                      <progress
                        aria-label="Audio chunks processed"
                        value={separation.completed}
                        max={separation.total}
                      />
                      <div className="flex justify-between gap-3">
                        <span>
                          {separation.completed} of {separation.total} audio
                          chunks processed
                        </span>
                        <strong>
                          {Math.floor(
                            (100 * separation.completed) / separation.total,
                          )}
                          %
                        </strong>
                      </div>
                    </>
                  ) : (
                    <>
                      <progress aria-label="Vocal separation" />
                      <span>{separationNote(separation)}</span>
                    </>
                  )}
                </div>
              ) : (
                busy
              )}
              {!busy.startsWith("Installing") &&
                !busy.startsWith("Testing") &&
                !busy.startsWith("Preparing") &&
                !busy.startsWith("Checking") &&
                !busy.startsWith("Opening") && (
                  <B onClick={cancelJob} disabled={cancelling}>
                    {cancelling ? "Cancelling…" : "Cancel"}
                  </B>
                )}
            </div>
          )}
        </div>
      )}
      {msg && (
        <div role="alert" className="panel toast row">
          {msg}
          <button onClick={() => Msg("")}>
            <X />
          </button>
        </div>
      )}
    </main>
  );
}
function CaptionsIcon() {
  return <AudioLines />;
}
async function startStudio() {
  const root = createRoot(document.getElementById("root")!);
  try {
    const id = takeResumeProject(localStorage);
    if (id) {
      const saved = await project<Project>("open", { id });
      if (
        saved.id !== id ||
        saved.version !== 1 ||
        !Array.isArray(saved.assets) ||
        !Array.isArray(saved.lines)
      ) {
        throw Error("Invalid saved project");
      }
      useStudio.getState().load(saved);
      root.render(<Studio restored />);
      return;
    }
  } catch {
    root.render(
      <Studio initialMessage="Could not reopen your project after the update. Check My Projects." />,
    );
    return;
  }
  root.render(<Studio />);
}
void startStudio();
