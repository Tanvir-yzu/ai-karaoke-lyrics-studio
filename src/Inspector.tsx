import { backdrop, modern, patterns } from "./templates";
import { useState, useEffect, useRef } from "react";
import {
  Sparkles,
  WandSparkles,
  Captions,
  Upload,
  AudioLines,
  ScanLine,
  Paintbrush,
  PanelsTopLeft,
  Check,
  KeyRound,
  Plus,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { Button as B } from "./components/ui/button";
import {
  useStudio,
  defaults,
  type Project,
  type Style,
  type Line,
} from "./model";
import { ensureModel, gateway, worker, type Status } from "./services";
export const providers = ["DeepSeek", "Gemini", "OpenAI", "Compatible"];
export const languages = [
  "Bengali",
  "English",
  "Hindi",
  "Urdu",
  "Vietnamese",
  "Japanese",
  "Korean",
  "Arabic",
  "Spanish",
  "French",
  "German",
  "Indonesian",
  "Thai",
  "Russian",
  "Chinese",
  "Portuguese",
  "Turkish",
  "Malay",
];
export const models = [
  "tiny",
  "base",
  "small",
  "medium",
  "large-v2",
  "large-v3",
  "large-v3-turbo",
];
export const tabs = [
  "Translation",
  "Style",
  "Subtitles",
  "Export",
  "Transcribe",
  "Alignment",
  "Karaoke",
  "Layout",
];
const icons = [
  Sparkles,
  WandSparkles,
  Captions,
  Upload,
  AudioLines,
  ScanLine,
  Paintbrush,
  PanelsTopLeft,
];
export const config = (provider: string) => ({
  provider,
  model: localStorage.getItem(provider + "Model") || "",
  base: localStorage.getItem("CompatibleBase") || "",
});
export function Api({ fail }: { fail: (e: unknown) => void }) {
  const [provider, P] = useState(useStudio.getState().p.provider),
    [model, M] = useState(config(provider).model),
    [base, A] = useState(config(provider).base),
    [key, K] = useState(""),
    [status, D] = useState(""),
    [available, H] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    D("");
    K("");
    H([]);
    if (provider !== "Compatible" || base)
      gateway<boolean>("status", { provider, base })
        .then((saved) => {
          if (alive)
            D(saved ? "••••••••   Stored in Windows" : "Not configured");
        })
        .catch((e) => {
          if (alive) D(String(e));
        });
    return () => {
      alive = false;
    };
  }, [provider, base]);
  async function act(action: string) {
    try {
      const data = { provider, base, model };
      if (action === "save") {
        const checked = await gateway<string>("validate", data);
        if (model.length > 128 || /[\r\n]/.test(model))
          throw Error("Invalid model identifier");
        if (key && (model.includes(key.trim()) || base.includes(key.trim())))
          throw Error("Do not enter credentials in a model ID");
        if (key) {
          await gateway("save", data, key);
          K("");
          D("••••••••   Stored in Windows");
        }
        localStorage.setItem(provider + "Model", model);
        if (provider === "Compatible")
          localStorage.setItem("CompatibleBase", checked);
        D((x) => x + " · Settings saved");
      } else if (action === "remove") {
        if (confirm("Remove saved credential?")) {
          await gateway("remove", data);
          D("Not configured");
        }
      } else {
        D("Testing…");
        const list = await gateway<string[]>("test", data);
        H(list);
        if (!model && list.length === 1) M(list[0]);
        D("Connected · " + list.length + " models");
      }
    } catch (e) {
      D(String(e));
      fail(e);
    }
  }
  return (
    <div className="stack">
      <div className="row wrap">
        {providers.map((x) => (
          <B
            key={x}
            variant={x === provider ? "default" : "outline"}
            onClick={() => {
              K("");
              H([]);
              P(x);
              M(config(x).model);
              A(config(x).base);
            }}
          >
            {x}
          </B>
        ))}
      </div>
      {provider === "Compatible" && (
        <label>
          HTTPS base URL
          <input value={base} onChange={(e) => A(e.target.value)} />
        </label>
      )}
      <label>
        Translation model ID
        <input
          value={model}
          list="models"
          onChange={(e) => M(e.target.value)}
        />
      </label>
      <datalist id="models">
        {available.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </datalist>
      <label>
        API key
        <input
          type="password"
          autoComplete="off"
          value={key}
          placeholder="Enter new key"
          onChange={(e) => K(e.target.value)}
        />
      </label>
      <small>{status}</small>
      <div className="row">
        <B onClick={() => act("save")}>Save</B>
        <B onClick={() => act("test")}>Test connection</B>
        {status === "Testing…" && (
          <B onClick={() => invoke("cancel").catch(fail)}>Cancel</B>
        )}
        <B onClick={() => act("remove")}>Remove key</B>
      </div>
      <p>
        Testing contacts the provider’s model list. You’ll be asked before
        sending lyrics or audio. See Usage for request history.
      </p>
    </div>
  );
}
export function ModelPage({ run }: { run: Run }) {
  const [gpuName, setGpuName] = useState("");
  const [preferred, setPreferred] = useState(
    localStorage.getItem("defaultModel") || "base",
  );
  const [status, D] = useState<Status>(),
    { p, edit } = useStudio();
  useEffect(() => {
    worker<Status>("status")
      .then(D)
      .catch((e) =>
        run("Hardware", async () => {
          throw e;
        }),
      );
  }, []);
  return (
    <div className="stack">
      {status ? (
        <>
          <p>
            {status.cpu} · {status.threads} threads ·{" "}
            {Math.round(status.ram / 2 ** 30)} GB RAM
          </p>
          <small>
            {status.cuda || 0} CUDA devices detected. Faster-Whisper and
            WhisperX use separate GPU libraries.
          </small>
          {Object.entries(status.modules).map(([k, v]) => (
            <div className="row" key={k}>
              {k}
              <span className="grow" />
              {v ? "Installed" : "Missing"}
            </div>
          ))}
          {status.cuda > 0 && (
            <B
              onClick={() => {
                if (
                  confirm(
                    "Install NVIDIA cuBLAS for Faster-Whisper from PyPI? Requires a compatible driver and approximately 1 GB.",
                  )
                )
                  run("Installing CUDA libraries…", async () => {
                    await worker("install", { cuda: true });
                    D(await worker("status"));
                  });
              }}
            >
              Install Faster-Whisper CUDA libraries
            </B>
          )}
          {status.cuda > 0 && status.modules.whisperx && (
            <>
              <B
                onClick={() => {
                  if (
                    confirm(
                      "Install CUDA PyTorch for WhisperX and Demucs from PyTorch in app storage? About 3 GB download. Keep 12 GB free during installation.",
                    )
                  )
                    run("Installing CUDA PyTorch…", async () => {
                      await worker("install", { torchCuda: true });
                      setGpuName(await worker<string>("test_alignment_cuda"));
                    });
                }}
              >
                Install CUDA PyTorch for WhisperX
              </B>
              <B
                onClick={() =>
                  run("Testing CUDA PyTorch…", async () => {
                    setGpuName(await worker<string>("test_alignment_cuda"));
                    edit({ alignmentDevice: "cuda" });
                  })
                }
              >
                Test and enable CUDA alignment
              </B>
              {gpuName && (
                <small>
                  PyTorch GPU test passed on {gpuName}. Alignment device is{" "}
                  {p.alignmentDevice}.
                </small>
              )}
            </>
          )}
          {(!status.modules.whisperx || !status.modules.demucs) && (
            <B
              onClick={() => {
                if (
                  confirm(
                    "Install optional CPU WhisperX and Demucs packages in the app data folder? Requires several GB of free space and internet.",
                  )
                )
                  run("Installing optional packages…", async () => {
                    await worker("install", {});
                    D(await worker("status"));
                  });
              }}
            >
              Install optional AI packages
            </B>
          )}
          <p>
            Import only trusted model folders. Choose a model folder, then
            storage for a private copy. Imports override the matching shared
            model. Start with multilingual Base on CPU. Larger models use more
            memory and may improve recognition.
          </p>
          {[...models, "zh"].map((m) => {
            const found = status.models[m],
              zh = m === "zh";
            return (
              <div className="row card" style={{ flexWrap: "wrap" }} key={m}>
                <div className="grow" title={found?.path}>
                  <strong>{zh ? "WhisperX · Mandarin" : m}</strong>
                  <small>
                    {found
                      ? (found.bytes / 1e6).toFixed(1) +
                        " MB · " +
                        found.revision.slice(0, 12)
                      : zh && status.zh
                        ? "Weights present"
                        : "Not installed"}
                  </small>
                </div>
                {!zh && found && (
                  <B onClick={() => edit({ model: m })}>
                    {p.model === m ? "Selected" : "Select"}
                  </B>
                )}
                {!zh && found && (
                  <B
                    onClick={() => {
                      localStorage.setItem("defaultModel", m);
                      setPreferred(m);
                    }}
                  >
                    {m === preferred ? "Default" : "Make default"}
                  </B>
                )}
                {!zh && (
                  <B
                    onClick={() =>
                      run("Managing " + m, async () =>
                        D(
                          await worker(
                            found?.managed ? "remove_model" : "import_model",
                            { model: m },
                          ),
                        ),
                      )
                    }
                  >
                    {found?.managed ? "Remove copy" : "Import"}
                  </B>
                )}
                {(found?.managed || (zh && status.zh)) && (
                  <B
                    onClick={() =>
                      run("Checking " + m, async () => {
                        D(await worker("verify_model", { model: m }));
                        alert("Checksum verified");
                      })
                    }
                  >
                    Verify offline
                  </B>
                )}
                {!found?.managed && (
                  <B
                    onClick={() => {
                      if (
                        confirm(
                          "Fetch and verify " +
                            m +
                            " weights from Hugging Face? This can use several GB.",
                        )
                      )
                        run("Downloading " + m, async () =>
                          D(await worker("download", { model: m })),
                        );
                    }}
                  >
                    {found || (zh && status.zh) ? "Verify online" : "Download"}
                  </B>
                )}
              </div>
            );
          })}
        </>
      ) : (
        <p>Checking runtime…</p>
      )}
    </div>
  );
}
export type Run = (label: string, f: () => Promise<void>) => void;
import { parseStyle } from "./portable";
function TemplateCard({
  name,
  style,
  apply,
}: {
  name: string;
  style: Style;
  apply: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    backdrop(canvas.getContext("2d")!, style, canvas.width, canvas.height);
  }, [style]);
  return (
    <button
      className="template-card"
      onClick={apply}
      style={{ color: style.text }}
    >
      <canvas aria-hidden="true" ref={ref} width={560} height={212} />
      <strong>{name}</strong>
      <span>
        <i style={{ background: style.active }} />
        {style.mode} &middot; {style.rows} {style.rows === 1 ? "line" : "lines"}
        {style.showVideo ? " + video" : ""}
      </span>
    </button>
  );
}
export function Templates({ close }: { close: () => void }) {
  const { p, edit } = useStudio();
  const [custom, C] = useState<Record<string, Style>>(
    JSON.parse(localStorage.getItem("templates") || "{}"),
  );
  const dark = {
    background: "#13131c",
    text: "#f4f2fa",
    py: "#ded6f7",
    translation: "#fcfafc",
    upcoming: "#c5bdd6",
    completed: "#b895ff",
  };
  const options: Record<string, Partial<Style>> = {
    "Chinese Language Learning": {},
    "Minimal White": {
      background: "#ffffff",
      showVideo: false,
      rows: 4,
      mode: "Color",
    },
    "Dark Cinematic": { ...dark, videoHeight: 55, rows: 2 },
    "Neon Karaoke": {
      ...dark,
      mode: "Glow",
      active: "#20ffe8",
      showVideo: false,
    },
    "Traditional Chinese": {
      font: "SimSun",
      active: "#df4545",
      mode: "Underline",
    },
    "Modern Language Learning": { background: "#dceefe", active: "#57b4ff" },
    "Fullscreen Music Video": { ...dark, full: true, videoHeight: 73, rows: 1 },
    "Bilingual Subtitles": { ...dark, pinyin: false, rows: 2, mode: "Line" },
    "Trilingual Subtitles": { rows: 2, videoHeight: 48 },
    "Social Media Lyrics": {
      ...dark,
      active: "#ffa1d5",
      mode: "Fill",
      rows: 2,
    },
  };
  const gallery = (
    heading: string,
    entries: Record<string, Partial<Style>>,
  ) => (
    <>
      <h3>{heading}</h3>
      <div className="template-grid">
        {Object.entries(entries).map(([name, preset]) => {
          const style = { ...defaults, ...preset };
          return (
            <TemplateCard
              key={name}
              name={name}
              style={style}
              apply={() => {
                edit({ style });
                close();
              }}
            />
          );
        })}
      </div>
    </>
  );
  return (
    <div className="stack">
      {gallery("Modern", modern)}
      {!!Object.keys(custom).length && gallery("My templates", custom)}
      {gallery("Classic", options)}
      <B
        onClick={() =>
          invoke("write_lyrics", {
            ext: "json",
            content: JSON.stringify(p.style, null, 2),
          }).catch((e) => alert(String(e)))
        }
      >
        Export style JSON
      </B>
      <label>
        Import style
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              if (f.size > 65536) throw Error("Style too large");
              edit({ style: parseStyle(JSON.parse(await f.text())) });
              close();
            } catch (e) {
              alert(String(e).slice(0, 300));
            }
          }}
        />
      </label>
      <B
        onClick={() => {
          const name = prompt("Template name");
          if (name) {
            const next = { ...custom, [name]: p.style };
            localStorage.setItem("templates", JSON.stringify(next));
            C(next);
          }
        }}
      >
        Save current style as template
      </B>
    </div>
  );
}
export function Inspector({
  tab,
  setTab,
  open,
  run,
  process,
  selected,
  exportVideo,
}: {
  tab: string;
  setTab: (n: string) => void;
  open: (n: string) => void;
  run: Run;
  process: (op: string, only?: boolean) => void;
  selected?: Line;
  exportVideo: () => void;
}) {
  const { p, edit } = useStudio(),
    s = p.style,
    style = (v: Partial<Style>) => edit({ style: { ...s, ...v } });
  const [extra, X] = useState(false),
    [encoders, H] = useState(["libx264"]);
  function choose(k: keyof Project, items: string[]) {
    return (
      <select
        value={String(p[k])}
        onChange={(e) => edit({ [k]: e.target.value })}
      >
        {items.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    );
  }
  function check(k: keyof Style, title: string) {
    return (
      <label className="row">
        <input
          type="checkbox"
          checked={!!s[k]}
          onChange={() => style({ [k]: !s[k] })}
        />
        {title}
      </label>
    );
  }
  const palette = (
    <>
      <h4>Highlight color</h4>
      <div className="row swatches">
        {["#47f076", "#a371fb", "#ffd76c", "#71baff", "#ff94d1", "#7ce4ee"].map(
          (x) => (
            <button
              key={x}
              aria-label={x}
              style={{ background: x }}
              onClick={() => style({ active: x })}
            >
              {s.active === x && <Check />}
            </button>
          ),
        )}
        <input
          aria-label="Custom highlight"
          type="color"
          value={s.active}
          onChange={(e) => style({ active: e.target.value })}
        />
      </div>
    </>
  );
  const lang = (
    <label>
      Source language
      <select
        value={p.language}
        onChange={(e) => edit({ language: e.target.value })}
      >
        {Object.entries({
          zh: "Chinese (中文)",
          "": "Auto detect",
          en: "English",
          bn: "Bengali",
          ja: "Japanese",
          ko: "Korean",
          hi: "Hindi",
          ar: "Arabic",
          es: "Spanish",
          fr: "French",
          de: "German",
          vi: "Vietnamese",
        }).map(([k, n]) => (
          <option key={k} value={k}>
            {n}
          </option>
        ))}
      </select>
    </label>
  );
  const resolutions = [
    "720×1280",
    "1080×1920",
    "1440×2560",
    "2160×3840",
    "1280×720",
    "1920×1080",
    "2560×1440",
    "3840×2160",
    "1080×1080",
    "1080×1350",
  ];
  return (
    <section className="panel inspector">
      <div className="tabs">
        {tabs.map((x, i) => {
          const Icon = icons[i];
          return (
            <button
              key={x}
              className={x === tab ? "active" : ""}
              onClick={() => setTab(x)}
            >
              <Icon />
              {x}
            </button>
          );
        })}
      </div>
      <div className="stack inspectorBody">
        {tab === "Translation" && (
          <>
            <div className="row">
              <h4 className="grow">AI Provider</h4>
              <button
                title="API Management"
                onClick={() => open("API Management")}
              >
                <KeyRound />
              </button>
            </div>
            <div className="providers">
              {providers.map((x, i) => (
                <label
                  className={"row " + (p.provider === x ? "checked" : "")}
                  key={x}
                >
                  <input
                    type="radio"
                    checked={p.provider === x}
                    onChange={() => edit({ provider: x })}
                  />
                  <strong>{["◕", "✦", "◎", "⌘"][i]}</strong>
                  {
                    [
                      "DeepSeek API",
                      "Google Gemini",
                      "OpenAI",
                      "OpenAI-compatible",
                    ][i]
                  }
                </label>
              ))}
            </div>
            {lang}
            <h4>Target languages</h4>
            <div className="grid grid-cols-2 gap-2">
              {languages
                .filter((k) => extra || p.targets.includes(k))
                .map((k) => (
                  <label key={k} className="row card">
                    <input
                      type="checkbox"
                      checked={p.targets.includes(k)}
                      onChange={() =>
                        edit({
                          targets: p.targets.includes(k)
                            ? p.targets.filter((x) => x !== k)
                            : [...p.targets, k],
                        })
                      }
                    />
                    {k === "Bengali" ? "Bengali (বাংলা)" : k}
                  </label>
                ))}
            </div>
            <button className="row link" onClick={() => X(!extra)}>
              <Plus />
              {extra ? "Close languages" : "Add language"}
            </button>
            <h4>Translation style</h4>
            <div className="modes">
              {["Natural", "Literal", "Emotional"].map((x, i) => (
                <button
                  key={x}
                  className={p.mode === x ? "checked" : ""}
                  onClick={() => edit({ mode: x })}
                >
                  <span>
                    {["✦", "▤", "♥"][i]} {x}
                  </span>
                  <small>
                    {
                      [
                        "Smooth and natural",
                        "Word by word",
                        "Poetic and expressive",
                      ][i]
                    }
                  </small>
                </button>
              ))}
            </div>
            <details>
              <summary>More styles · {p.mode}</summary>
              <label>
                Fallback with confirmation
                <select
                  value={p.fallback || ""}
                  onChange={(e) => edit({ fallback: e.target.value })}
                >
                  <option value="">Off</option>
                  {providers
                    .filter((x) => x !== p.provider)
                    .map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                </select>
              </label>
              {choose("mode", [
                "Natural",
                "Literal",
                "Emotional",
                "Poetic",
                "Educational",
                "Simple language",
              ])}
            </details>
            {palette}
            <B
              variant="default"
              disabled={!p.lines.length}
              onClick={() => process("translate")}
            >
              Translate lyrics
            </B>
            {selected && (
              <B onClick={() => process("translate", true)}>
                Translate selected line
              </B>
            )}
          </>
        )}
        {tab === "Transcribe" && (
          <>
            <h3>Local Faster-Whisper</h3>
            {lang}
            <label>Multilingual model{choose("model", models)}</label>
            <B
              onClick={() =>
                run("Testing Faster-Whisper on CUDA…", async () => {
                  if (!(await ensureModel(p.model))) return;
                  await worker("test_cuda", { model: p.model });
                  edit({ device: "cuda", compute: "float16" });
                })
              }
            >
              Test and enable CUDA transcription
            </B>
            <B onClick={() => open("AI Model Manager")}>Manage local models</B>
            <label>
              Device
              <select
                value={p.device}
                onChange={(e) =>
                  edit({
                    device: e.target.value,
                    compute: e.target.value === "cpu" ? "int8" : "float16",
                  })
                }
              >
                <option value="cpu">CPU</option>
                <option value="cuda">NVIDIA CUDA</option>
              </select>
            </label>
            <details>
              <summary>Advanced inference</summary>
              <label>
                Compute
                {choose("compute", [
                  "default",
                  "int8",
                  "float16",
                  "float32",
                  "int8_float16",
                ])}
              </label>
              {(["beam", "threads", "temperature"] as const).map((k) => (
                <label key={k}>
                  {k}
                  <input
                    type="number"
                    min={k === "beam" ? 1 : 0}
                    max={k === "temperature" ? 1 : 32}
                    step={k === "temperature" ? 0.1 : 1}
                    value={p[k]}
                    onChange={(e) => edit({ [k]: +e.target.value })}
                  />
                </label>
              ))}
              <label>
                Initial prompt
                <input
                  value={p.prompt}
                  onChange={(e) => edit({ prompt: e.target.value })}
                />
              </label>
            </details>
            {(["vad", "vocals", "autoAlign", "autoTranslate"] as const).map(
              (k, i) => (
                <label key={k} className="row">
                  <input
                    type="checkbox"
                    checked={p[k]}
                    onChange={() => edit({ [k]: !p[k] })}
                  />
                  {
                    [
                      "Voice activity detection",
                      "Use isolated vocals",
                      "Auto Generate includes WhisperX",
                      "Auto Generate includes translation",
                    ][i]
                  }
                </label>
              ),
            )}
            <B variant="default" onClick={() => process("auto")}>
              Auto Generate
            </B>
            <B onClick={() => process("transcribe")}>Transcribe locally</B>
            <B onClick={() => process("separate")}>Separate vocals · Demucs</B>
            {p.assets.find((x) => x.id === p.audio)?.stems && (
              <label>
                Preview audio
                {choose("stem", ["audio", "vocals", "instrumental"])}
              </label>
            )}
            <B onClick={() => process("audio")}>OpenAI cloud · whisper-1</B>
            <small>
              Cloud transcription requires confirmation. Provider eligibility
              may vary.
            </small>
          </>
        )}
        {tab === "Alignment" && (
          <>
            <h3>WhisperX alignment</h3>
            <label>
              Alignment device{choose("alignmentDevice", ["cpu", "cuda"])}
            </label>
            <small>
              CUDA alignment requires GPU PyTorch. Test it in AI Model Manager.
            </small>
            <B onClick={() => open("AI Model Manager")}>Manage GPU libraries</B>
            {lang}
            <p>
              Align existing lyrics within each line’s time range. Locked
              corrections are kept.
            </p>
            <B onClick={() => process("align")}>Align all lines</B>
            <B disabled={!selected} onClick={() => process("align", true)}>
              Align selected line
            </B>
            <h4>Local Pinyin</h4>
            {["tone", "number", "plain"].map((x) => (
              <B
                key={x}
                onClick={() =>
                  run("Generating Pinyin", async () =>
                    edit({
                      lines: await worker("pinyin", {
                        style: x,
                        lines: p.lines,
                      }),
                    }),
                  )
                }
              >
                {x}
              </B>
            ))}
          </>
        )}
        {tab === "Style" && (
          <>
            {palette}
            <label>
              Typeface
              <select
                value={s.font}
                onChange={(e) => style({ font: e.target.value })}
              >
                {["Noto Sans SC", "SimSun", "Microsoft YaHei", "Segoe UI"].map(
                  (k) => (
                    <option key={k}>{k}</option>
                  ),
                )}
              </select>
            </label>
            {(
              [
                "background",
                "text",
                "py",
                "translation",
                "completed",
                "upcoming",
              ] as const
            ).map((k) => (
              <label className="row" key={k}>
                <input
                  type="color"
                  value={s[k]}
                  onChange={(e) => style({ [k]: e.target.value })}
                />
                {k === "py" ? "Pinyin" : k}
              </label>
            ))}
            <B onClick={() => open("Templates")}>Templates</B>
          </>
        )}
        {tab === "Karaoke" && (
          <>
            {palette}
            <label>
              Highlight mode
              <select
                value={s.mode}
                onChange={(e) => style({ mode: e.target.value })}
              >
                {[
                  "Box",
                  "Color",
                  "Fill",
                  "Underline",
                  "Glow",
                  "Outline",
                  "Fade",
                  "Line",
                  "Word",
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            {check("progress", "Progress bar")}
          </>
        )}
        {tab === "Subtitles" && (
          <>
            {check("subtitles", "In-video subtitles")}
            {check("showText", "Original text")}
            {check("pinyin", "Pinyin")}
            {check("translations", "Translations")}
            <B onClick={() => open("Import lyrics")}>Import TXT or LRC</B>
            <B onClick={() => open("Edit lyrics")}>Edit lyrics</B>
            {["lrc", "srt", "txt", "json", "ass"].map((ext) => (
              <B key={ext} onClick={() => process(ext)}>
                Save .{ext}
              </B>
            ))}
          </>
        )}
        {tab === "Layout" && (
          <>
            {check("showVideo", "Video panel")}
            {check("full", "Fullscreen visual")}
            {check("gradient", "Gradient background")}
            <label>
              Background pattern
              <select
                value={s.pattern ?? "None"}
                onChange={(e) => style({ pattern: e.target.value })}
              >
                {patterns.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <label>
              Gradient end
              <input
                type="color"
                value={s.gradientEnd}
                onChange={(e) => style({ gradientEnd: e.target.value })}
              />
            </label>
            {(
              [
                ["margin", 0, 100],
                ["size", 20, 100],
                ["rows", 1, 6],
                ["spacing", 0, 30],
                ["radius", 0, 120],
                ["videoHeight", 15, 75],
                ["scroll", 0, 1500],
                ["shadow", 0, 30],
                ["outline", 0, 10],
                ["lineGap", 0, 100],
                ["textY", 0, 100],
                ["videoY", 0, 100],
              ] as const
            ).map(([k, min, max]) => (
              <label key={k}>
                {k} · {s[k]}
                <input
                  type="range"
                  min={min}
                  max={max}
                  value={s[k]}
                  onChange={(e) => style({ [k]: +e.target.value })}
                />
              </label>
            ))}
          </>
        )}
        {tab === "Export" && (
          <>
            <h3>MP4 video</h3>
            <label>
              Resolution
              <select
                value={p.width + "×" + p.height}
                onChange={(e) => {
                  const [width, height] = e.target.value.split("×").map(Number);
                  edit({ width, height });
                }}
              >
                {resolutions.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Frame rate
              <select
                value={p.fps}
                onChange={(e) => edit({ fps: +e.target.value })}
              >
                {[24, 25, 30, 60].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label>
              Video bitrate · {p.bitrate} Mbps
              <input
                type="range"
                min={1}
                max={60}
                value={p.bitrate}
                onChange={(e) => edit({ bitrate: +e.target.value })}
              />
            </label>
            <B
              onClick={() =>
                run("Testing encoders", async () => H(await invoke("encoders")))
              }
            >
              Test installed encoders
            </B>
            <label>
              Encoder
              {choose("encoder", Array.from(new Set([...encoders, p.encoder])))}
            </label>
            <small>AAC · 192 kbps · Original audio</small>
            <B variant="default" onClick={exportVideo}>
              <Upload />
              Export video
            </B>
          </>
        )}
      </div>
    </section>
  );
}
