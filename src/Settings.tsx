import type { ReactNode } from "react";
import {
  ArrowUpRight,
  Check,
  Download,
  Languages,
  LayoutDashboard,
  Monitor,
  Moon,
  Repeat,
  Save,
  Scan,
  Share2,
  Sun,
  RefreshCw,
} from "lucide-react";
import type { useLayout } from "./Shell";
import { DownloaderSettings } from "./Social";
import { version } from "../package.json";

const sections = [
  ["Workspace", LayoutDashboard],
  ["Downloads", Download],
  ["Updates", RefreshCw],
] as const;
export type SettingsPage = (typeof sections)[number][0];

function ThemeChoice({
  light,
  selected,
  choose,
}: {
  light: boolean;
  selected: boolean;
  choose: () => void;
}) {
  const Icon = light ? Sun : Moon;
  return (
    <button
      className={"themeChoice " + (light ? "day" : "night")}
      aria-pressed={selected}
      onClick={choose}
    >
      <span className="themeSample" aria-hidden="true">
        <span className="sampleRail" />
        <span className="sampleCanvas">
          {[3, 6, 11, 5, 13, 19, 10, 15, 8, 12, 5, 8, 3].map((height, i) => (
            <i key={i} style={{ height }} />
          ))}
        </span>
        <span className="sampleTools" />
      </span>
      <span className="themeCaption">
        <Icon />
        {light ? "Light" : "Dark"}
        {selected && <Check />}
      </span>
    </button>
  );
}

type Props = {
  page: SettingsPage;
  change: (page: SettingsPage) => void;
  layout: ReturnType<typeof useLayout>;
  updates: ReactNode;
  publishing: () => void;
  autosave: boolean;
  toggleSave: () => void;
  loop: boolean;
  toggleLoop: () => void;
  safe: string;
  setSafe: (value: string) => void;
  quality: number;
  setQuality: (value: number) => void;
};
export function Settings({
  page,
  change,
  layout: { prefs, set },
  updates,
  publishing,
  autosave,
  toggleSave,
  loop,
  toggleLoop,
  safe,
  setSafe,
  quality,
  setQuality,
}: Props) {
  return (
    <div className="settingsBody">
      <div
        className="settingsMenu"
        role="navigation"
        aria-label="Settings sections"
      >
        {sections.map(([name, Icon]) => (
          <button
            key={name}
            aria-current={page === name ? "page" : undefined}
            onClick={() => change(name)}
          >
            <Icon />
            {name}
          </button>
        ))}
        <button onClick={publishing} aria-label="Social Publishing Settings">
          <Share2 />
          Publishing
          <ArrowUpRight />
        </button>
        <small>KaraFlow AI · v{version}</small>
      </div>
      <div className="settingsContent">
        {page === "Workspace" && (
          <>
            <h3>Appearance</h3>
            <div className="themeOptions" role="group" aria-label="Theme">
              {[false, true].map((light) => (
                <ThemeChoice
                  key={String(light)}
                  light={light}
                  selected={prefs.light === light}
                  choose={() => set({ ...prefs, light })}
                />
              ))}
            </div>
            <div className="preferenceGroup">
              <label>
                <Languages />
                <span>Navigation language</span>
                <select
                  value={prefs.locale}
                  onChange={(e) => set({ ...prefs, locale: e.target.value })}
                >
                  <option value="en">English</option>
                  <option value="zh">中文</option>
                  <option value="bn">বাংলা</option>
                </select>
              </label>
              <label>
                <Save />
                <span>Autosave changes</span>
                <input
                  type="checkbox"
                  checked={autosave}
                  onChange={toggleSave}
                />
              </label>
            </div>
            <h3>Preview &amp; playback</h3>
            <div className="preferenceGroup">
              <label>
                <Monitor />
                <span>
                  Preview resolution
                  <small>
                    Lower values improve playback. Export quality stays the
                    same.
                  </small>
                </span>
                <select
                  aria-label="Preview resolution"
                  value={quality}
                  onChange={(e) => setQuality(+e.target.value)}
                >
                  {[0.35, 0.65, 1].map((n) => (
                    <option key={n} value={n}>
                      {n * 100}%
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <Scan />
                <span>
                  Preview safe area
                  <small>Show approximate margins for your platform.</small>
                </span>
                <select
                  aria-label="Preview safe area"
                  value={safe}
                  onChange={(e) => setSafe(e.target.value)}
                >
                  <option value="">Off</option>
                  <option>General</option>
                  <option>Shorts</option>
                  <option>Reels</option>
                </select>
              </label>
              <label>
                <Repeat />
                <span>Loop selected lyric</span>
                <input type="checkbox" checked={loop} onChange={toggleLoop} />
              </label>
            </div>
          </>
        )}
        <div hidden={page !== "Downloads"}>
          <DownloaderSettings />
        </div>
        <div hidden={page !== "Updates"}>{updates}</div>
      </div>
    </div>
  );
}
