import { useEffect, useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { Check, Clipboard, Link2, X, FolderOpen, Package } from "lucide-react";
import { Button as B } from "./components/ui/button";
import {
  defaults,
  fits,
  useStudio,
  type Project,
  type Asset,
  type Style,
} from "./model";
import { classic, modern } from "./templates";
import { parseStyle } from "./portable";
import { stage } from "./jobs";
import type { Run } from "./Inspector";

const api = <T,>(action: string, data: unknown = {}) =>
  invoke<T>("social", { action, data });
const sites = ["Facebook", "Instagram", "YouTube", "Direct"];
const sizes: Record<string, number[]> = {
  "9:16": [1080, 1920],
  "16:9": [1920, 1080],
  "1:1": [1080, 1080],
  "4:5": [1080, 1350],
};
const mb = (n: number) => (n / 1048576).toFixed(2) + " MiB";
export function detect(raw: string) {
  try {
    const u = new URL(raw);
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.port ||
      /[\s\\]/.test(raw)
    )
      return "";
    for (const [host, site] of Object.entries({
      "facebook.com": "Facebook",
      "fb.watch": "Facebook",
      "instagram.com": "Instagram",
      "youtube.com": "YouTube",
      "youtu.be": "YouTube",
    }))
      if (u.hostname === host || u.hostname.endsWith("." + host)) return site;
    if (/\.(mp4|mov|webm|mkv)$/i.test(u.pathname)) return "Direct";
  } catch {
    return "";
  }
  return "";
}
type Format = {
  height?: number;
  ext: string;
  acodec?: string;
  vcodec?: string;
  filesize?: number;
  filesize_approx?: number;
};
type Metadata = {
  title: string;
  creator?: string;
  thumbnail?: string;
  duration?: number;
  formats: Format[];
  size?: number;
};
type Entry = {
  id: string;
  title: string;
  name: string;
  platform: string;
  quality: number;
  mode: string;
  ext: string;
  path: string;
  status: string;
  bytes: number;
  asset?: Asset;
  duplicate?: boolean;
};
type Flags = {
  insert: boolean;
  separate: boolean;
  transcribe: boolean;
  align: boolean;
  pinyin: boolean;
  translate: boolean;
  highlight: boolean;
  save: boolean;
};
export type Plan = Flags & { style: Style; ratio: string; fit: string };
export function insertion(p: Project, a: Asset, opts: Plan): Project {
  const assets = p.assets.some((x) => x.id === a.id)
    ? p.assets
    : [...p.assets, a];
  if (!opts.insert) return { ...p, assets };
  const [width, height] = sizes[opts.ratio] || [p.width, p.height];
  const replaced = (k: string) =>
    !!(
      (a.video && k === "main") ||
      (a.audio && ["audio", "instrumental", "vocals"].includes(k))
    );
  if (p.layers.some((l) => l.locked && replaced(l.kind)))
    throw Error(
      "A media clip is locked. Create a new project or unlock it first.",
    );
  return {
    ...p,
    assets,
    width,
    height,
    layers: p.layers.filter((l) => !replaced(l.kind)),
    audio: a.audio ? a.id : p.audio,
    visual: a.video ? a.id : p.visual,
    stem: a.audio ? "audio" : p.stem,
    style: {
      ...opts.style,
      highlight: opts.transcribe ? opts.highlight : opts.style.highlight,
      fit: opts.fit,
      showVideo: !!a.video || opts.style.showVideo,
    },
  };
}
export function transferText(msg: {
  stage?: string;
  progress?: {
    stream: number;
    count: number;
    bytes: number;
    total?: number;
    speed: number;
    eta?: number;
  };
}) {
  const x = msg.progress;
  if (!x) return msg.stage || "Reading media";
  return [
    "Stream " + x.stream + "/" + x.count,
    mb(x.bytes) +
      (x.total
        ? " / " +
          mb(x.total) +
          " (" +
          Math.floor((100 * x.bytes) / x.total) +
          "%)"
        : ""),
    mb(x.speed) + "/s",
    x.eta != null ? x.eta + "s left" : "",
  ]
    .filter(Boolean)
    .join(" | ");
}
type Tools = { version: string; folder: string; ffmpeg: string };
export function DownloaderSettings() {
  const [info, set] = useState<Tools>(),
    [note, N] = useState(""),
    [working, W] = useState(false);
  const refresh = () =>
    api<Tools>("status")
      .then(set)
      .catch((e) => N(String(e)));
  useEffect(() => {
    void refresh();
  }, []);
  async function action(op: string) {
    W(true);
    N("");
    try {
      if (op === "check") {
        const { latest } = await api<{ latest: string }>("check");
        N(
          "Latest on PyPI: " +
            latest +
            (latest === info?.version
              ? " (current)"
              : " - install a reviewed KaraFlow release for newer versions."),
        );
      } else {
        await api(op);
        await refresh();
        if (op === "update")
          N("Verified the pinned PyPI wheel and installed it.");
      }
    } catch (e) {
      N(String(e));
    } finally {
      W(false);
    }
  }
  return (
    <div className="stack downloadPreferences">
      <section className="stack card">
        <h3>
          <FolderOpen />
          Download folder
        </h3>
        <small>Choose where to save media imported from a link.</small>
        {info?.folder && <div className="downloadPath">{info.folder}</div>}
        <div className="row">
          <B disabled={working} onClick={() => action("folder")}>
            Choose folder
          </B>
          <B disabled={working} onClick={() => action("reset")}>
            Default folder
          </B>
        </div>
      </section>
      <section className="stack card">
        <h3>
          <Package />
          Downloader tools
        </h3>
        {info && (
          <>
            <div className="row">
              <strong>yt-dlp</strong>
              <span>{info.version}</span>
            </div>
            <div className="row">
              <strong>FFmpeg</strong>
              <span>{info.ffmpeg}</span>
            </div>
            <small>
              Supports Facebook, Instagram, YouTube and direct HTTPS links.
              Availability depends on each site.
            </small>
          </>
        )}
        <div className="row">
          <B disabled={working} onClick={() => action("check")}>
            Check updates
          </B>
          <B disabled={working} onClick={() => action("update")}>
            Install verified 2026.12.12
          </B>
        </div>
      </section>
      <small role="status">{working ? "Working..." : note}</small>
    </div>
  );
}
const labels: Record<keyof Flags, string> = {
  insert: "Automatically add to current template",
  separate: "Separate vocals locally",
  transcribe: "Transcribe with Faster-Whisper",
  align: "Align lyrics locally",
  pinyin: "Generate Pinyin",
  translate: "Translate via configured provider (may incur costs)",
  highlight: "Apply timed karaoke highlighting",
  save: "Save after import",
};
export function Importer({
  run,
  local,
  apply,
  fail,
}: {
  run: Run;
  local: () => void;
  apply: (a: Asset, plan: Plan, newProject: boolean) => Promise<void>;
  fail: (e: unknown) => void;
}) {
  const { p } = useStudio();
  const [link, L] = useState(""),
    [manual, M] = useState(""),
    [permission, P] = useState(false),
    [meta, D] = useState<Metadata>(),
    [quality, Q] = useState(0),
    [mode, O] = useState("both"),
    [ext, E] = useState("mp4"),
    [history, H] = useState<Entry[]>([]),
    [manager, G] = useState(false),
    [template, T] = useState("Current"),
    [ratio, R] = useState("Current"),
    [fit, F] = useState("Fit"),
    [note, N] = useState(""),
    [flags, A] = useState<Flags>({
      insert: true,
      separate: false,
      transcribe: false,
      align: true,
      pinyin: true,
      translate: false,
      highlight: true,
      save: true,
    });
  const detected = detect(link),
    site = manual || detected,
    mismatch = !!manual && !!detected && manual !== detected;
  const options: Record<string, Partial<Style>> = {
    Current: p.style,
    ...modern,
    ...classic,
  };
  for (const [name, s] of Object.entries(
    JSON.parse(localStorage.getItem("templates") || "{}"),
  ))
    options["Custom / " + name] = s as Style;
  const plan = (): Plan => ({
    ...flags,
    ratio,
    fit,
    style: parseStyle({ ...defaults, ...options[template] }),
  });
  const refresh = () => api<Entry[]>("list").then(H).catch(fail);
  useEffect(() => {
    void refresh();
  }, []);
  function change(v: string) {
    L(v.trim());
    D(undefined);
    Q(0);
    P(false);
    N("");
  }
  const input = { url: link, platform: site, permission };
  function analyze() {
    run("Analyzing URL", async () => {
      const result = await stage("analyze", () =>
        api<Metadata>("analyze", input),
      );
      D(result);
      if (!result.formats.length)
        N("No stream information in the preview header.");
      Q(0);
      if (
        result.formats.length &&
        !result.formats.some((f) => f.acodec && f.acodec !== "none")
      ) {
        O("video");
        E("mp4");
      }
    });
  }
  function download() {
    if (!meta) return;
    run("Downloading authorized media", async () => {
      try {
        const item = await stage("social", () =>
          api<Entry>("download", {
            ...input,
            title: meta.title,
            quality,
            mode,
            ext,
            project: p.id,
            name: p.name,
          }),
        );
        if (
          item.duplicate &&
          !confirm("Already downloaded. Reuse the existing file?")
        )
          return;
        if (item.asset) await apply(item.asset, plan(), false);
      } finally {
        await refresh();
      }
    });
  }
  const formats = meta?.formats || [];
  const heights = [
    ...new Set(formats.flatMap((f) => (f.height ? [f.height] : []))),
  ].sort((a, b) => b - a);
  const details = [
    ...new Set(
      formats.map((f) =>
        [f.ext, f.vcodec, f.acodec]
          .filter((x) => x && x !== "none")
          .join(" / "),
      ),
    ),
  ];
  const available = formats.filter((f) =>
    mode === "audio"
      ? f.acodec && f.acodec !== "none"
      : f.height === (quality || heights[0]),
  );
  const estimate =
    meta?.size ||
    available.at(-1)?.filesize ||
    available.at(-1)?.filesize_approx;
  const choose = (
    label: string,
    value: string,
    items: string[],
    set: (v: string) => void,
  ) => (
    <label>
      {label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {items.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
  const controls = (
    <>
      <div className="url-grid">
        {choose("Template", template, Object.keys(options), T)}
        {choose("Canvas", ratio, ["Current", ...Object.keys(sizes)], R)}
        {choose("Video fit", fit, [...fits], F)}
      </div>
      {!manager && (
        <label className="row">
          <input
            type="checkbox"
            checked={flags.insert}
            onChange={(e) => A({ ...flags, insert: e.target.checked })}
          />
          {labels.insert}
        </label>
      )}
      <details>
        <summary>Automation and saving</summary>
        {Object.entries(labels).map(([key, label]) => {
          const k = key as keyof Flags;
          if (k === "insert") return null;
          return (
            <label className="row py-1" key={k}>
              <input
                type="checkbox"
                checked={flags[k]}
                disabled={
                  (!manager && !flags.insert && k !== "save") ||
                  (["align", "pinyin", "translate", "highlight"].includes(k) &&
                    !flags.transcribe)
                }
                onChange={(e) => A({ ...flags, [k]: e.target.checked })}
              />
              {label}
            </label>
          );
        })}
        <small>
          Audio is extracted for playback when included. Select video only to
          skip it. Project autosave still follows Settings.
        </small>
      </details>
    </>
  );
  return (
    <div className="stack social">
      <div className="row">
        <B variant={!manager ? "default" : "outline"} onClick={() => G(false)}>
          Import from URL
        </B>
        <B
          variant={manager ? "default" : "outline"}
          onClick={() => {
            G(true);
            void refresh();
          }}
        >
          Downloads ({history.length})
        </B>
        <B onClick={local}>Local file</B>
      </div>
      {manager ? (
        <>
          {controls}
          {!history.length && <p>No downloads yet.</p>}
          {history.map((x) => (
            <div className="stack card" key={x.id}>
              <div className="row">
                {x.asset?.video && (
                  <img width="96" src={convertFileSrc(x.asset.thumb)} alt="" />
                )}
                <div>
                  <strong>{x.title}</strong>
                  <small>
                    {x.platform} /{" "}
                    {x.mode === "audio"
                      ? "Audio"
                      : x.quality
                        ? x.quality + "p"
                        : "Best"}{" "}
                    / {x.ext} / {x.name}
                  </small>
                  <small>
                    {x.status} {x.bytes ? mb(x.bytes) : ""}
                  </small>
                </div>
              </div>
              <small>{x.path}</small>
              <div className="row flex-wrap">
                {x.asset ? (
                  <>
                    {[false, true].map((create) => (
                      <B
                        key={String(create)}
                        onClick={() =>
                          run("Importing download", () =>
                            apply(
                              x.asset!,
                              { ...plan(), insert: true },
                              create,
                            ),
                          )
                        }
                      >
                        {create ? "New project" : "Import"}
                      </B>
                    ))}
                    <B onClick={() => api("play", { id: x.id }).catch(fail)}>
                      Play
                    </B>
                    <B onClick={() => api("show", { id: x.id }).catch(fail)}>
                      Open location
                    </B>
                  </>
                ) : (
                  <B
                    onClick={() => {
                      change("");
                      M(x.platform);
                      O(x.mode);
                      E(x.ext);
                      Q(x.quality);
                      G(false);
                      D(undefined);
                      N(
                        "Confirm the source URL and analyze again. URLs are not stored in history.",
                      );
                    }}
                  >
                    Retry
                  </B>
                )}
                <B
                  onClick={() =>
                    api("remove", { id: x.id }).then(refresh).catch(fail)
                  }
                >
                  Remove history
                </B>
              </div>
            </div>
          ))}
        </>
      ) : (
        <>
          <div className="platforms">
            {sites.map((name, i) => (
              <button
                key={name}
                aria-pressed={site === name}
                onClick={() => {
                  M(manual === name ? "" : name);
                  D(undefined);
                  P(false);
                }}
              >
                {i === 3 ? (
                  <Link2 />
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    {i === 0 ? (
                      <path d="M14 22v-9h3l1-4h-4V7q0-2 2-2h2V2h-4q-4 0-4 5v2H7v4h3v9Z" />
                    ) : i === 1 ? (
                      <g fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="3" y="3" width="18" height="18" rx="5" />
                        <circle cx="12" cy="12" r="4" />
                        <circle cx="17" cy="7" r=".5" />
                      </g>
                    ) : (
                      <path
                        fillRule="evenodd"
                        d="M2 8Q2 4 6 4H18Q22 4 22 8V16Q22 20 18 20H6Q2 20 2 16Z M10 8V16L16 12Z"
                      />
                    )}
                  </svg>
                )}
                {name}
                {site === name && <Check />}
              </button>
            ))}
          </div>
          <div className="row">
            <input
              className="grow min-w-0"
              aria-label="Video URL"
              placeholder="https://..."
              value={link}
              onChange={(e) => change(e.target.value)}
            />
            <B
              onClick={() =>
                navigator.clipboard.readText().then(change).catch(fail)
              }
            >
              <Clipboard /> Paste
            </B>
            <B
              aria-label="Clear"
              onClick={() => {
                change("");
                M("");
              }}
            >
              <X />
            </B>
          </div>
          {mismatch ? (
            <p role="alert">
              This is a {detected} URL. Select {detected} above or paste a{" "}
              {manual} link.
            </p>
          ) : link && !detected ? (
            <small>
              Use a public HTTPS post or a direct MP4, MOV, MKV or WebM link.
            </small>
          ) : (
            <small>
              {note ||
                "Platform detected automatically. Click a card to pin it."}
            </small>
          )}
          <label className="row">
            <input
              type="checkbox"
              checked={permission}
              onChange={(e) => P(e.target.checked)}
            />
            I have permission to download and reuse this media and the platform
            allows retrieval.
          </label>
          <B disabled={!permission || !detected || mismatch} onClick={analyze}>
            Analyze URL
          </B>
          {meta && (
            <>
              <div className="card stack">
                <div className="row">
                  {meta.thumbnail && (
                    <img className="w-32 rounded" alt="" src={meta.thumbnail} />
                  )}
                  <div>
                    <strong>{meta.title || site}</strong>
                    <small>
                      {[
                        site,
                        meta.creator,
                        meta.duration ? Math.round(meta.duration) + " s" : "",
                        estimate ? "Source estimate " + mb(estimate) : "",
                      ]
                        .filter(Boolean)
                        .join(" / ")}
                    </small>
                  </div>
                </div>
                <small>
                  {details.join(", ") ||
                    "Stream details unavailable until file validation."}
                </small>
                <div className="url-grid">
                  <label>
                    Streams
                    <select
                      value={mode}
                      onChange={(e) => {
                        O(e.target.value);
                        Q(0);
                        E(e.target.value === "audio" ? "mp3" : "mp4");
                      }}
                    >
                      <option value="both">Video + audio</option>
                      <option value="video">Video only</option>
                      <option value="audio">Audio only</option>
                    </select>
                  </label>
                  <label>
                    Quality
                    <select
                      disabled={mode === "audio"}
                      value={quality}
                      onChange={(e) => Q(+e.target.value)}
                    >
                      <option value={0}>Best available</option>
                      {heights.map((h) => (
                        <option key={h} value={h}>
                          {h}p
                        </option>
                      ))}
                    </select>
                  </label>
                  {choose(
                    "Output",
                    ext,
                    mode === "audio" ? ["mp3", "wav"] : ["mp4", "webm"],
                    E,
                  )}
                </div>
              </div>
              {controls}
              <B
                variant="default"
                disabled={!permission || mismatch}
                onClick={download}
              >
                {flags.insert ? "Download and import" : "Download to library"}
              </B>
            </>
          )}
          <small>
            Public, unrestricted streams only. Up to 2 GiB and four hours. Site
            changes may prevent access. Use a local file if needed.
          </small>
        </>
      )}
    </div>
  );
}
