import {
  Clapperboard,
  Home,
  Stethoscope,
  PlusSquare,
  Folder,
  Film,
  Music,
  SlidersHorizontal,
  Link2,
  Send,
  PanelsTopLeft,
  Sparkles,
  Cpu,
  KeyRound,
  History,
  Settings,
  HelpCircle,
  Info,
  Menu,
  Sun,
  Moon,
} from "lucide-react";
import { useState, useEffect } from "react";
import { project } from "./services";
const nav = [
  "Dashboard",
  "AI Motion Studio",
  "AI Sync Doctor",
  "New Project",
  "My Projects",
  "Media Library",
  "Audio & Lyrics",
  "Audio Editor",
  "Social Media Importer",
  "Social Media Publisher",
  "Templates",
  "AI Tools",
  "AI Model Manager",
  "API Management",
  "History & Usage",
  "Settings",
  "Help",
  "About",
];
const glyphs = [
  Home,
  Clapperboard,
  Stethoscope,
  PlusSquare,
  Folder,
  Film,
  Music,
  SlidersHorizontal,
  Link2,
  Send,
  PanelsTopLeft,
  Sparkles,
  Cpu,
  KeyRound,
  History,
  Settings,
  HelpCircle,
  Info,
];
const labels: Record<string, string[]> = {
  en: nav,
  zh: "主页,同步诊断,新建项目,我的项目,媒体库,音频与歌词,音频编辑器,社交媒体导入,社交媒体发布,模板,AI 工具,模型管理,API 管理,历史与用量,设置,帮助,关于".split(
    ",",
  ),
  bn: "ড্যাশবোর্ড,সিঙ্ক পরীক্ষা,নতুন প্রকল্প,আমার প্রকল্প,মিডিয়া,অডিও ও গানের কথা,অডিও সম্পাদক,সামাজিক আমদানি,প্রকাশনা,টেমপ্লেট,এআই সরঞ্জাম,মডেল,এপিআই,ইতিহাস,সেটিংস,সহায়তা,পরিচিতি".split(
    ",",
  ),
};
labels.zh.splice(1, 0, "AI Motion Studio");
labels.bn.splice(1, 0, "AI Motion Studio");
const limits = {
  library: [19, 31, 23],
  inspector: [22, 32, 26],
  timeline: [19, 44, 26],
};
type Field = keyof typeof limits;
function clamp(k: Field, v: number) {
  const [min, max, d] = limits[k];
  return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d;
}
export function useLayout() {
  const [prefs, set] = useState(() => ({
    library: clamp("library", Number(localStorage.library)),
    inspector: clamp("inspector", Number(localStorage.inspector)),
    timeline: clamp("timeline", Number(localStorage.timeline)),
    compact: localStorage.compact !== "false",
    light: localStorage.light === "true",
    locale: Object.hasOwn(labels, localStorage.locale)
      ? String(localStorage.locale)
      : "en",
  }));
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.light ? "light" : "dark";
    for (const [k, v] of Object.entries(prefs))
      localStorage.setItem(k, String(v));
  }, [prefs]);
  return {
    prefs,
    set,
    style: {
      "--lib": prefs.library + "vw",
      "--inspect": prefs.inspector + "vw",
      "--time": prefs.timeline + "vh",
      height: "100dvh",
    },
  };
}
type Layout = ReturnType<typeof useLayout>;
export function Splitter({ field, layout }: { field: Field; layout: Layout }) {
  const vertical = field !== "timeline",
    value = layout.prefs[field],
    dir = field === "library" ? 1 : -1;
  function change(n: number) {
    layout.set((p) => ({ ...p, [field]: clamp(field, n) }));
  }
  return (
    <div
      className={"splitter " + field + "-handle"}
      role="separator"
      tabIndex={0}
      aria-label={"Resize " + field}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-valuemin={limits[field][0]}
      aria-valuemax={limits[field][1]}
      aria-valuenow={Math.round(value)}
      onDoubleClick={() => change(limits[field][2])}
      onKeyDown={(e) => {
        if (!e.key.startsWith("Arrow")) return;
        e.stopPropagation();
        e.preventDefault();
        change(
          value + dir * (["ArrowRight", "ArrowDown"].includes(e.key) ? 1 : -1),
        );
      }}
      onPointerDown={(e) => {
        const el = e.currentTarget;
        el.setPointerCapture(e.pointerId);
        el.onpointermove = (m) =>
          change(
            value +
              dir *
                100 *
                (vertical
                  ? (m.clientX - e.clientX) / innerWidth
                  : (m.clientY - e.clientY) / innerHeight),
          );
        el.onlostpointercapture = () => (el.onpointermove = null);
      }}
    />
  );
}
type Open = (n: string) => void;
export function Rail({
  open,
  active,
  layout: { prefs, set },
}: {
  open: Open;
  active: string;
  layout: Layout;
}) {
  return (
    <nav
      className={"panel " + (prefs.compact ? "compact" : "")}
      lang={prefs.locale}
    >
      <button
        title="Toggle navigation"
        aria-expanded={!prefs.compact}
        onClick={() => set({ ...prefs, compact: !prefs.compact })}
      >
        <Menu />
        {!prefs.compact && "Studio"}
      </button>
      {nav.map((n, i) => {
        const Icon = glyphs[i],
          label = labels[prefs.locale][i];
        return (
          <button
            key={n}
            className={active === n ? "on" : ""}
            title={label}
            aria-current={active === n ? "page" : undefined}
            onClick={() => open(n)}
          >
            <Icon />
            {!prefs.compact && label}
          </button>
        );
      })}
    </nav>
  );
}
export function Palette({ open }: { open: Open }) {
  const [q, Q] = useState(""),
    items = [...nav, "Export video"].filter((n, i) =>
      [n, labels[localStorage.locale]?.[i] || ""].some((s) =>
        s.toLowerCase().includes(q.trim().toLowerCase()),
      ),
    );
  return (
    <div className="stack">
      <input
        autoFocus
        aria-label="Find command"
        placeholder="Find command…"
        value={q}
        onChange={(e) => Q(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && items[0]) open(items[0]);
        }}
      />
      {items.map((n) => (
        <button className="outlineBtn" key={n} onClick={() => open(n)}>
          {n}
        </button>
      ))}
    </div>
  );
}
export type Health = { free: number | null; renders: number };
export function StatusBar({
  device,
  layout: { prefs, set },
  open,
  tab,
}: {
  device: string;
  layout: Layout;
  open: Open;
  tab: string;
}) {
  const [health, H] = useState<Health>();
  useEffect(() => {
    const poll = () =>
      project<Health>("studio_status")
        .then(H)
        .catch(() => H(undefined));
    void poll();
    const id = setInterval(poll, 5000);
    return () => clearInterval(id);
  }, []);
  return (
    <footer className="row">
      <button onClick={() => open("Commands")}>Commands · Ctrl+K</button>
      <strong>{tab}</strong>
      <div className="grow" />
      <button onClick={() => open("AI Model Manager")}>
        {device === "cuda" ? "GPU · CUDA" : "AI · " + device.toUpperCase()}
      </button>
      <span>Renders · {health?.renders ?? "—"}</span>
      <span
        style={{
          color:
            health?.free != null && health.free < 2 ** 31
              ? "var(--warning)"
              : undefined,
        }}
      >
        {health?.free != null
          ? (health.free / 2 ** 30).toFixed(1) + " GiB free"
          : "Storage —"}
      </span>
      <select
        aria-label="Navigation language"
        value={prefs.locale}
        onChange={(e) => set({ ...prefs, locale: e.target.value })}
      >
        <option value="en">English</option>
        <option value="zh">中文</option>
        <option value="bn">বাংলা</option>
      </select>
      <button
        title="Toggle theme"
        onClick={() => set({ ...prefs, light: !prefs.light })}
      >
        {prefs.light ? <Moon /> : <Sun />}
      </button>
    </footer>
  );
}
