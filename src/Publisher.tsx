import { Calendar, Thumbnail } from "./Planner";
import { useEffect, useRef, useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  Send,
  Sparkles,
  MonitorPlay,
  Globe,
  Copy,
  FolderOpen,
  Clock3,
} from "lucide-react";
import { Button as B } from "./components/ui/button";
import { config, providers } from "./Inspector";
import { gateway } from "./services";
import { useStudio } from "./model";
import {
  fields,
  sites,
  tags,
  validate,
  csv,
  joinPost,
  type Clip,
  type Records,
  type Body,
  type Post,
  type Job,
} from "./publishing";
import "./publisher.css";
const call = <T,>(action: string, data: unknown = {}) =>
  invoke<T>("publisher", { action, data });
export const routes = [
  "Export Only",
  "Export and Generate AI Post",
  ...sites.map((s) => "Export and Open " + s),
  "Export and Prepare Publishing",
  "Export and Publish via Official API",
  "Export and Add to Publishing Queue",
];
const styles =
  "Emotional Romantic Sad Professional Casual Educational Storytelling Promotional Minimal Friendly Entertainment"
    .split(" ")
    .concat("Music fan", "Custom");
const languages = [
  "Bengali",
  "English",
  "Simplified Chinese",
  "Traditional Chinese",
  "Hindi",
  "Urdu",
  "Vietnamese",
  "Japanese",
  "Korean",
  "Arabic",
  "Spanish",
  "French",
  "Indonesian",
  "Thai",
  "Chinese + Pinyin + Bengali",
  "Bengali + English",
];
const base = {
  browser: "Default",
  mode: "Assisted",
  provider: "",
  language: "English",
  tone: "Friendly",
  count: "5",
  variants: "2",
  length: "Short",
  emoji: "Light",
  timeout: "900",
  warning: "90",
  retry: "3",
  favorites: "",
  brand: "",
  notifications: false,
};
const saved = (k: string) => {
  try {
    return JSON.parse(localStorage.getItem("publisher." + k) || "{}");
  } catch {
    return {};
  }
};
const save = (k: string, v: unknown) =>
  localStorage.setItem("publisher." + k, JSON.stringify(v));
const when = (s: number) =>
  s ? new Date(s * 1000).toLocaleString() : "On review";
const size = (n: number) => (n / 1048576).toFixed(2) + " MB";
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
function desktop(message: string) {
  if (saved("prefs").notifications)
    void call("notify", { message }).catch(() => {
      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      )
        new Notification("KaraFlow", { body: message });
    });
}
export function useReminders(show: (s: string) => void) {
  useEffect(() => {
    const seen = new Set<string>();
    const unlisten = listen<string>("publisher-notice", ({ payload }) => {
      show(payload);
      desktop(payload);
    });
    const poll = () =>
      call<Records>("list")
        .then(({ jobs }) => {
          for (const j of jobs) {
            if (
              !j.paused &&
              j.due &&
              j.due <= Date.now() / 1000 &&
              ["Queued", "Ready to Publish", "Scheduled"].includes(j.state)
            ) {
              const key = j.id + j.due + j.state;
              if (!seen.has(key)) {
                seen.add(key);
                const message =
                  "Review scheduled post • " + j.platform + " / " + j.label;
                show(message);
                desktop(message);
              }
            }
          }
        })
        .catch(() => {});
    poll();
    const timer = setInterval(poll, 30000);
    return () => {
      clearInterval(timer);
      void unlisten.then((fn) => fn());
    };
  }, [show]);
}
function select(
  label: string,
  value: string,
  options: string[],
  change: (v: string) => void,
) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => change(e.target.value)}>
        {options.map((x) => (
          <option key={x} value={x}>
            {x || "Choose…"}
          </option>
        ))}
      </select>
    </label>
  );
}
function input(
  label: string,
  value: string,
  change: (v: string) => void,
  type = "text",
) {
  return (
    <label>
      {label}
      <input
        type={type}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
const empty = (site: string, language: string): Body => ({
  title: "",
  caption: "",
  description: "",
  tags: "",
  hashtags: "",
  promo: "",
  emoji: "",
  keywords: "",
  language,
  privacy: site === "YouTube" ? "private" : "public",
  audience: "",
  format: site === "YouTube" ? "Video" : "Reel",
  cover: "",
  zone,
});
const templates: Record<string, string> = {
  "Chinese + Bengali": "{title} • চীনা গানের সঙ্গে বাংলা অর্থ দেখে গাইতে শিখুন।",
  "Chinese + English":
    "Practice {title} with Chinese lyrics and their English meaning.",
  "Romantic karaoke": "A love song for two • {title}. Who would sing with you?",
  "Sad music": "For the quiet moments • {title}",
  "Educational Chinese": "Study one Chinese line at a time with {title}.",
  "Pinyin learning": "Follow the pinyin and practice the tones in {title}.",
  "Music promotion":
    "Try {title} at your next karaoke night. Share your favorite part.",
  "General entertainment": "Your turn at the mic • {title}",
  "Karaoke invitation":
    "Sing along with {title}. Which part would you practice first?",
  "Translation focus": "Follow the meaning of {title} line by line.",
  "Music discovery": "Now playing • {title}",
  "Practice session":
    "Practice {title} at your own pace. Save it for your next session.",
};
const tabs = ["Compose", "Calendar", "Queue", "History", "Settings"];
export function Publisher({
  start,
  notify,
}: {
  start?: { path: string; route: string };
  notify: (s: string) => void;
}) {
  const p = useStudio((x) => x.p);
  const [pref, Prefs] = useState<typeof base>(() => ({
    ...base,
    provider: p.provider,
    ...saved("prefs"),
  }));
  const [records, RecordsState] = useState<Records>({
    accounts: [],
    jobs: [],
    exports: [],
  });
  const [tab, Tab] = useState(
    start?.route === "Settings" ? "Settings" : "Compose",
  );
  const [site, Site] = useState(
    sites.find((x) => start?.route.endsWith(x)) || sites[0],
  );
  const [mode, Mode] = useState(
    start?.route.includes("API") ? "API" : pref.mode,
  );
  const [smartApi, SmartApi] = useState(true);
  const [label, Label] = useState(""),
    [selected, Selected] = useState<string[]>([]);
  const [clip, Media] = useState<Clip>(),
    [working, Working] = useState(""),
    [notice, Notice] = useState(""),
    [test, Test] = useState("");
  const [bodies, Bodies] = useState<Record<string, Body>>({}),
    [variants, Variants] = useState<Post[]>([]),
    [part, Part] = useState("All");
  const [context, Context] = useState(""),
    [excerpts, Excerpts] = useState(false),
    [due, Due] = useState(""),
    [filter, Filter] = useState(""),
    [status, Status] = useState(""),
    [ref, Reference] = useState<Record<string, string>>({});
  const [preview, Preview] = useState(""),
    [platformFilter, PlatformFilter] = useState(""),
    [accountFilter, AccountFilter] = useState(""),
    [dateFilter, DateFilter] = useState("");
  const [library, Library] = useState<Record<string, Body>>(() =>
    saved("templates"),
  );
  const [target, Target] = useState(""),
    [cta, Cta] = useState(""),
    [song, Song] = useState(""),
    [artist, Artist] = useState(""),
    [genre, Genre] = useState("");
  const body = bodies[site] || empty(site, pref.language);
  const patch = (v: Partial<Body>) =>
    Bodies((old) => ({ ...old, [site]: { ...(old[site] || body), ...v } }));
  function prefs(v: Partial<typeof base>) {
    const next = { ...pref, ...v };
    Prefs(next);
    save("prefs", next);
  }
  const refresh = () => call<Records>("list").then(RecordsState);
  const message = (s: string) => {
    if (s.startsWith("AI versions")) desktop(s);
    Notice(s);
    notify(s);
  };
  function work(name: string, fn: () => Promise<unknown>) {
    Working(name);
    Notice("");
    void fn()
      .catch((e) => message(String(e)))
      .finally(() => {
        Working("");
        void refresh().catch((e) => Notice(String(e)));
      });
  }
  useEffect(() => {
    let active = true;
    const poll = () =>
      call<Records>("list")
        .then((v) => {
          if (active) RecordsState(v);
        })
        .catch((e) => Notice(String(e)));
    void poll();
    const t = setInterval(poll, 2500);
    const listenTask = listen<{ stage: string; sent: number; total: number }>(
      "publisher-progress",
      ({ payload: v }) => {
        if (v.stage === "Downloading Chromium")
          Notice(size(v.sent) + " / " + size(v.total));
      },
    );
    return () => {
      active = false;
      clearInterval(t);
      void listenTask.then((f) => f());
    };
  }, []);
  useEffect(() => {
    if (start?.path)
      void call<Clip>("export", start)
        .then(Media)
        .catch((e) => Notice(String(e)));
  }, [start]);
  const accounts = records.accounts.filter((a) => a.platform === site);
  const destinations = records.accounts.filter((a) => selected.includes(a.id));
  const canSave = !!clip && destinations.length > 0 && !working;
  const firstAccount = useRef<HTMLInputElement>(null);
  const accountForm = useRef<HTMLDetailsElement>(null);
  function showDestinations() {
    const form = accountForm.current;
    if (!firstAccount.current && form) form.open = true;
    const target = firstAccount.current ?? form?.querySelector("input");
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "center" });
  }
  const issues = clip ? validate(clip, body, site) : ["Choose a video."];
  const pick = (action: string, data = {}) =>
    work("Inspecting video", async () => Media(await call<Clip>(action, data)));
  const copy = (value: string) =>
    work("Copying", async () => {
      await navigator.clipboard.writeText(value);
      Notice("Copied to clipboard");
    });
  const button = (title: string, action: string, data: object) => (
    <B
      onClick={() =>
        work(title, async () => {
          const result = await call(action, data);
          message(
            title +
              " • " +
              (action === "verify" ? JSON.stringify(result) : "Done"),
          );
        })
      }
    >
      {title}
    </B>
  );
  function apply(v: Partial<Body>): void {
    if (
      v.format &&
      (site === "YouTube") !== ["Video", "Short"].includes(v.format)
    ) {
      const text = Object.fromEntries(fields.map((k) => [k, v[k] || ""]));
      return applyText(text);
    }
    return applyText(v);
  }
  function applyText(v: Partial<Body>) {
    if (
      fields.some((k) => body[k] && k in v) &&
      !window.confirm("Replace the affected text with the selected version?")
    )
      return;
    patch(v);
  }
  const count = Math.min(30, Math.max(0, Number(pref.count) || 0));
  function generate() {
    const brief = {
      project: p.name,
      song,
      verifiedArtist: artist,
      genre,
      platform: site,
      format: body.format,
      language: body.language,
      tone: pref.tone,
      brand: pref.brand,
      targetAudience: target,
      callToAction: cta,
      length: pref.length,
      emoji: pref.emoji,
      hashtags: count,
      preferredTags: pref.favorites,
      context,
      duration: clip?.seconds,
      variants: Number(pref.variants),
      focus: part,
      lyrics: excerpts
        ? p.lines.slice(0, 4).map((l) => [l.original || l.text, l.translations])
        : undefined,
    };
    if (
      !window.confirm(
        "Review text to send to " +
          pref.provider +
          "\n" +
          JSON.stringify(brief, null, 2),
      )
    )
      return;
    work("Generating AI content", async () => {
      Variants(
        await gateway<Post[]>("post", {
          ...config(pref.provider),
          project: p.id,
          brief,
        }),
      );
      message("AI versions ready. Review each before applying.");
    });
  }
  const schedule = due ? Math.floor(new Date(due).getTime() / 1000) : null;
  function enqueue(draft: boolean) {
    if (!clip || !canSave) return;
    work("Saving", async () => {
      const jobs = destinations.map((a) => {
        const b = bodies[a.platform] || empty(a.platform, pref.language);
        const errors = validate(clip, b, a.platform);
        if (!draft && a.remote && errors.length)
          throw Error(a.label + " • " + errors.join(" "));
        return {
          account: a.id,
          body: b,
          project: p.id,
          media: clip.id,
          due: schedule,
          draft,
        };
      });
      for (const job of jobs) {
        await call("enqueue", job);
        Selected((old) => old.filter((k) => k !== job.account));
      }
      Tab("Queue");
      Notice("Saved locally. Review each destination before transfer.");
    });
  }
  const timing = (
    <>
      {input("Local time • " + zone, due, Due, "datetime-local")}
      <small>
        Browser and Instagram reminders require KaraFlow to be running. A
        confirmed native schedule may publish while closed.
      </small>
    </>
  );
  const chooseSite = (v: string) => {
    Site(v);
    Variants([]);
  };
  const common = (
    <>
      {select(
        "Browser",
        pref.browser,
        ["Default", "Chrome", "Brave", "Edge", "Chromium"],
        (v) => prefs({ browser: v }),
      )}
      <small>
        Browser selection applies to new accounts. Saved accounts keep their own
        browser and sign-in.
      </small>
      {select(
        "Mode",
        mode,
        ["Assisted", "Browser Automation", "Smart", "API"],
        (v) => {
          Mode(v);
          prefs({ mode: v });
        },
      )}
    </>
  );
  const ai = (
    <>
      {select("AI provider", pref.provider, providers, (v) =>
        prefs({ provider: v }),
      )}
      {select("Writing style", pref.tone, styles, (v) => prefs({ tone: v }))}
      {input(
        "Hashtag limit (0–30)",
        pref.count,
        (v) => prefs({ count: v }),
        "number",
      )}
      {input("Brand", pref.brand, (v) => prefs({ brand: v }))}
      {input("Favorite hashtags", pref.favorites, (v) =>
        prefs({ favorites: v }),
      )}
    </>
  );
  const rows = records.jobs.filter(
    (j) =>
      (tab === "History" || !["Cancelled", "Published"].includes(j.state)) &&
      (!status || j.state === status) &&
      (!platformFilter || j.platform === platformFilter) &&
      (!accountFilter || j.account === accountFilter) &&
      (!dateFilter ||
        new Date(j.updated * 1000).toDateString() ===
          new Date(dateFilter + "T00:00:00").toDateString()) &&
      [
        j.platform,
        j.label,
        j.body.title,
        j.path,
        j.remote,
        j.body.caption,
        j.project,
      ]
        .join(" ")
        .toLowerCase()
        .includes(filter.toLowerCase()),
  );
  function row(j: Job) {
    const id = j.id,
      s = j.state,
      api = j.mode === "API" || (j.mode === "Smart" && !!j.actor),
      r = j.progress;
    const op = (name: string, op: string, extra = {}) =>
      button(name, "control", { id, op, ...extra });
    const act = (name: string, action: string) =>
      button(name, action, {
        id,
        timeout: Number(pref.timeout),
        warning: Number(pref.warning),
        retry: Number(pref.retry),
        reference: ref[id],
      });
    return (
      <article key={id}>
        <div className="pub-line">
          <strong>
            {j.platform} / {j.label}
          </strong>
          <span>
            {j.mode}{" "}
            {j.mode !== "Browser Automation" &&
              (api ? "· Official API" : "· Manual browser")}{" "}
            {j.actor}
          </span>
          <b>
            {s}
            {j.paused ? " • Paused" : ""}
          </b>
          <small>
            {when(j.updated)} • Retries {j.attempts} • Priority {j.priority}
          </small>
        </div>
        <div className="pub-line">
          <button
            onClick={() =>
              work("Checking file", async () => {
                await call("reviewMedia", { id: j.media });
                Preview(id);
              })
            }
          >
            <img
              width="110"
              src={convertFileSrc(j.thumb)}
              alt="Preview video"
            />
            Preview video
          </button>
          <h3>{j.body.title}</h3>
        </div>
        {preview === id && <video controls src={convertFileSrc(j.path)} />}
        {j.url && (
          <div className="pub-line">
            <B onClick={() => copy(j.url)}>Copy reference</B>
            {j.url.startsWith("https://") &&
              act("Open published post", "openPost")}
          </div>
        )}
        <small>{j.path}</small>
        <p>
          {j.body.format} · {j.body.privacy} · {j.body.audience} · {when(j.due)}{" "}
          {j.body.zone} {j.remote} {j.url}
        </p>
        <div className="pub-preview">{joinPost(j.body, j.platform, true)}</div>
        {j.body.tags && <p>Tags · {j.body.tags}</p>}
        {j.body.cover && <p>Cover · {j.body.cover} ms</p>}
        {j.error && <p className="pub-alert">{j.error}</p>}
        {s === "Waiting for Browser" && r.browserStep && (
          <p role="status">{r.browserStep}</p>
        )}
        {r.evidence && (
          <p>
            {r.evidence} · {when(j.updated)}
          </p>
        )}
        {r.watch && s === "Waiting for User Review" && (
          <p>
            Watching browser process. Verify login and posting in the browser.
          </p>
        )}
        {s === "Queued" && r.approved && (
          <p>
            Background transfer approved ·{" "}
            {j.due ? when(j.due) : "Next available worker"}
          </p>
        )}
        {s === "Waiting for Browser" && (
          <progress
            max={100}
            value={r.browserPercent}
            aria-label="Browser progress"
          />
        )}
        {([
          "Processing Video",
          "Preparing Upload",
          "Publishing",
          "Waiting for Network",
          "Upload Stalled",
        ].includes(s) ||
          (s === "Uploading" && !r.total)) && <progress aria-label={s} />}
        {s === "Uploading" && !!r.total && (
          <>
            <progress max={r.total} value={r.sent || 0} />
            <small>
              {size(r.sent || 0)} / {size(r.total)}{" "}
              {r.confirmed ? "acknowledged" : "sent"}{" "}
              {r.speed
                ? size(r.speed) +
                  "/s • " +
                  r.elapsed +
                  "s elapsed • ETA " +
                  r.eta +
                  "s"
                : ""}
            </small>
          </>
        )}
        {s === "Waiting for Network" && r.retryIn && (
          <p>Retry in {r.retryIn}s</p>
        )}
        <div className="pub-line">
          <B onClick={() => copy(joinPost(j.body, j.platform, true))}>
            Copy post
          </B>
          {button("Show file", "folder", { id: j.media })}
          <B
            onClick={() =>
              work("Reading video", async () => {
                const c = await call<Clip>("media", { id: j.media });
                if (c.id !== j.media) throw Error("Source file changed");
                if (
                  !window.confirm(
                    "Load this post into Compose and replace this platform’s text?",
                  )
                )
                  return;
                Media(c);
                Bodies((old) => ({ ...old, [j.platform]: j.body }));
                chooseSite(j.platform);
                Selected([j.account]);
                Tab("Compose");
              })
            }
          >
            Reuse
          </B>
          {s === "Draft" && op("Queue", "queue")}
          {["Queued", "Draft"].includes(s) && (
            <>
              {op(j.paused ? "Resume" : "Pause", j.paused ? "resume" : "pause")}
              {op("Move up", "priority", { priority: j.priority + 1 })}
              {op("Move down", "priority", { priority: j.priority - 1 })}
              {op(due ? "Apply time" : "Clear time", "schedule", {
                due: schedule,
              })}
            </>
          )}
          {s === "Queued" &&
            !j.paused &&
            act(
              api
                ? "Review upload"
                : j.mode === "Browser Automation"
                  ? "Start browser upload"
                  : "Prepare in browser",
              api ? "upload" : "assist",
            )}
          {s === "Queued" &&
            api &&
            !j.paused &&
            !r.approved &&
            act("Approve background upload", "authorize")}
          {api &&
            j.remote &&
            !!j.submitted &&
            j.platform !== "Facebook" &&
            ["Scheduled", "Verification Required"].includes(s) &&
            act("Verify via API", "readback")}
          {(s === "Processing Video" ||
            (api &&
              s === "Verification Required" &&
              !!j.remote &&
              !j.submitted)) &&
            act("Check processing", "status")}
          {s === "Ready to Publish" && act("Review & publish", "publish")}
          {[
            "Waiting for Browser",
            "Uploading",
            "Preparing Upload",
            "Processing Video",
            "Upload Stalled",
            "Waiting for Network",
            "Publishing",
          ].includes(s) && act("Stop locally", "cancel")}
          {["Failed", "Cancelled"].includes(s) &&
            !j.remote &&
            op("Retry", "retry")}
          {[
            "Draft",
            "Queued",
            "Ready to Publish",
            "Failed",
            "Waiting for User Review",
            "Verification Required",
            "Processing Video",
            "Scheduled",
          ].includes(s) && op("Cancel job", "cancel")}
          {s === "Verification Required" &&
            api &&
            j.platform === "YouTube" &&
            !j.remote &&
            act("Resume session", "resumeUpload")}
          {[
            "Waiting for User Review",
            "Verification Required",
            "Scheduled",
          ].includes(s) && (
            <>
              {button("Check site", "launch", { id: j.account })}
              {input("Verified post link or ID", ref[id] || "", (v) =>
                Reference({ ...ref, [id]: v }),
              )}
              {act("Confirm published", "verifyPost")}
            </>
          )}
          {["Published", "Cancelled", "Draft", "Failed"].includes(s) &&
            op("Remove", "remove")}
        </div>
      </article>
    );
  }
  return (
    <div className="pub">
      <div className="pub-line">
        {tabs.map((x) => (
          <B
            key={x}
            variant={x === tab ? "default" : "outline"}
            onClick={() => {
              Tab(x);
              Filter("");
              PlatformFilter("");
              AccountFilter("");
              DateFilter("");
              Status("");
            }}
          >
            {x}
          </B>
        ))}
        <small>
          {records.jobs.length} saved • Up to {records.workers || 1} concurrent
          operations
        </small>
      </div>
      {(notice || working) && (
        <div role="status" className="pub-alert">
          {working} {notice}
        </div>
      )}
      {tab === "Compose" ? (
        <>
          <div className="pub-grid">
            <article>
              <h3>
                <MonitorPlay /> Video
              </h3>
              <strong>{p.name}</strong>
              {clip ? (
                <>
                  <video
                    controls
                    preload="metadata"
                    poster={convertFileSrc(clip.thumb)}
                    src={convertFileSrc(clip.path)}
                  />
                  <small>{clip.path}</small>
                  <p>
                    {clip.width} × {clip.height} ·{" "}
                    {(clip.width / clip.height).toFixed(2)}:1 ·{" "}
                    {clip.seconds.toFixed(1)} s · {size(clip.bytes)} ·{" "}
                    {clip.video} / {clip.audio} · {clip.fps} fps
                  </p>
                </>
              ) : (
                <div className="pub-empty">
                  Choose a finished MP4 to preview
                </div>
              )}
              <B onClick={() => pick("pick")}>Choose MP4</B>
              {select(
                "Recent exports",
                "",
                ["", ...new Set(records.exports.filter(Boolean))],
                (path) => {
                  if (path) pick("export", { path });
                },
              )}
              {clip && (
                <>
                  <B
                    onClick={() =>
                      work("Opening folder", () =>
                        call("folder", { id: clip.id }),
                      )
                    }
                  >
                    <FolderOpen /> Open Video Folder
                  </B>
                  {select(
                    "Convert a copy • H.264 / AAC",
                    "",
                    ["", "vertical", "wide", "square"],
                    (v) => {
                      if (v) pick("convert", { id: clip.id, size: v });
                    },
                  )}
                  <small>
                    {issues.join(" ") ||
                      "Basic format checks passed. Platform review still applies."}
                  </small>
                </>
              )}
              <Thumbnail key={site} initial={body.title || p.name} />
              <details>
                <summary>Song information</summary>
                {input("Song title", song, Song)}
                {input("Verified artist", artist, Artist)}
                {input("Genre / source language", genre, Genre)}
                <label>
                  <input
                    type="checkbox"
                    checked={excerpts}
                    onChange={(e) => Excerpts(e.target.checked)}
                  />{" "}
                  Include first four lyric lines and translations in reviewed AI
                  brief
                </label>
              </details>
            </article>
            <article>
              <h3>
                <Sparkles /> Compose for {site}
              </h3>
              <div className="pub-line">
                {sites.map((x) => (
                  <B
                    key={x}
                    variant={x === site ? "default" : "outline"}
                    onClick={() => chooseSite(x)}
                  >
                    {x}
                  </B>
                ))}
              </div>
              <div className="pub-pair">
                {select(
                  "Language",
                  languages.includes(body.language) ? body.language : "",
                  ["", ...languages],
                  (language) => patch({ language }),
                )}
                {input("Custom / multilingual", body.language, (language) =>
                  patch({ language }),
                )}
              </div>
              <details open={start?.route.includes("Generate")}>
                <summary>AI writing options • {pref.provider}</summary>
                <div className="pub-pair">
                  {ai}
                  {select(
                    "Length",
                    pref.length,
                    ["Short", "Medium", "Long"],
                    (length) => prefs({ length }),
                  )}
                  {select(
                    "Emoji",
                    pref.emoji,
                    ["None", "Light", "Expressive"],
                    (emoji) => prefs({ emoji }),
                  )}
                  {input("Target audience", target, Target)}
                  {input("Call to action", cta, Cta)}
                  {select(
                    "Versions",
                    pref.variants,
                    ["1", "2", "3"],
                    (variants) => prefs({ variants }),
                  )}
                  {select("Regenerate", part, ["All", ...fields], Part)}
                </div>
                {input("Theme / custom instructions", context, Context)}
              </details>
              {variants.map((v, i) => (
                <details key={i}>
                  <summary>
                    Version {i + 1} · {v.title}
                  </summary>
                  {fields.map((k) => (
                    <p key={k}>
                      {k} · {v[k]}
                    </p>
                  ))}
                  <B
                    onClick={() =>
                      apply(
                        Object.fromEntries(
                          fields
                            .filter((k) => part === "All" || part === k)
                            .map((k) => [
                              k,
                              k === "hashtags" ? tags(v[k], count) : v[k],
                            ]),
                        ),
                      )
                    }
                  >
                    Apply {part}
                  </B>
                </details>
              ))}
              {select(
                "Templates",
                "",
                ["", ...Object.keys(templates), ...Object.keys(library)],
                (x) => {
                  if (x)
                    apply(
                      library[x] || {
                        caption: templates[x].replace(
                          "{title}",
                          song || p.name,
                        ),
                      },
                    );
                },
              )}
              {fields.map((k) => (
                <label key={k}>
                  <span>
                    {k} · {body[k].length}{" "}
                    <button title={"Copy " + k} onClick={() => copy(body[k])}>
                      <Copy />
                    </button>
                  </span>
                  {["caption", "description"].includes(k) ? (
                    <textarea
                      rows={k === "caption" ? 4 : 2}
                      value={body[k]}
                      onChange={(e) => patch({ [k]: e.target.value })}
                    />
                  ) : (
                    <input
                      value={body[k]}
                      onChange={(e) => patch({ [k]: e.target.value })}
                    />
                  )}
                </label>
              ))}
              <div className="pub-line">
                <B
                  onClick={() =>
                    apply({
                      hashtags: tags(
                        [
                          body.hashtags,
                          pref.favorites,
                          pref.brand,
                          "Karaoke",
                          body.keywords,
                          genre,
                          body.language,
                          site,
                        ].join(" "),
                        count,
                      ),
                    })
                  }
                >
                  Suggest hashtags
                </B>
                <B
                  onClick={() => {
                    const name = window.prompt(
                      "Save all fields as a named local preset",
                    );
                    if (
                      name &&
                      !Object.hasOwn(templates, name) &&
                      (!library[name] ||
                        window.confirm("Replace existing preset?"))
                    ) {
                      const next = { ...library, [name]: body };
                      Library(next);
                      save("templates", next);
                    }
                  }}
                >
                  Save template
                </B>
                {select(
                  "Delete preset",
                  "",
                  ["", ...Object.keys(library)],
                  (name) => {
                    if (name && window.confirm("Delete preset " + name + "?")) {
                      const next = { ...library };
                      delete next[name];
                      Library(next);
                      save("templates", next);
                    }
                  },
                )}
              </div>
            </article>
            <article>
              <h3>
                <Globe /> Destinations
              </h3>
              <small>
                {records.accounts.length
                  ? "Check each account you want to use. Each platform keeps its own text."
                  : "Enter an account label and click Add account. In Assisted mode, you sign in and post manually in your browser."}
              </small>
              {records.accounts.map((a, index) => (
                <div className="pub-account" key={a.id}>
                  <label>
                    <input
                      ref={index === 0 ? firstAccount : undefined}
                      type="checkbox"
                      checked={selected.includes(a.id)}
                      onChange={(e) =>
                        Selected(
                          e.target.checked
                            ? [...selected, a.id]
                            : selected.filter((k) => k !== a.id),
                        )
                      }
                    />{" "}
                    {a.platform} • {a.label}
                  </label>
                  <small>
                    {a.mode} · {a.browser} ·{" "}
                    {a.remote || "Check login manually"}
                  </small>
                  <div className="pub-line">
                    {button("Open Browser", "launch", { id: a.id })}
                    {a.remote && (
                      <>
                        {button("Verify", "verify", { id: a.id })}
                        {button("Reconnect", "reconnect", { id: a.id })}
                      </>
                    )}
                    {button("Disconnect", "disconnect", { id: a.id })}
                  </div>
                </div>
              ))}
              <details ref={accountForm} open={!accounts.length}>
                <summary>Add {site} account</summary>
                {input("Account label", label, Label)}
                {common}
                {mode === "Smart" && (
                  <label>
                    <input
                      type="checkbox"
                      checked={smartApi}
                      onChange={(e) => SmartApi(e.target.checked)}
                    />{" "}
                    Connect official API for upload, text insertion and status
                    checks. Uncheck for manual browser posting.
                  </label>
                )}
                <small>
                  {mode === "Browser Automation"
                    ? pref.browser === "Default"
                      ? "Select Chrome, Brave, Edge or installed Chromium for a dedicated profile."
                      : "Use Open Browser to sign in once, then close that window. In Queue, choose Start browser upload. Check the account before transfer and review visibility before publishing. English site controls are required."
                    : mode === "API" || (mode === "Smart" && smartApi)
                      ? site === "YouTube"
                        ? "Select your Google Desktop OAuth client JSON."
                        : "Select a provisioned Meta credential JSON. Page or professional accounts only."
                      : "Sign in and complete posting manually. Default uses your existing browser. Chrome, Brave, Edge and Chromium isolate accounts."}
                </small>
                <B
                  disabled={
                    !label.trim() ||
                    (mode === "Browser Automation" &&
                      pref.browser === "Default")
                  }
                  onClick={() =>
                    work("Adding account", async () => {
                      const id = await call<string>("add", {
                        platform: site,
                        label,
                        mode,
                        api: mode === "Smart" && smartApi,
                        browser: pref.browser,
                      });
                      Selected((old) => [...old, id]);
                      Label("");
                    })
                  }
                >
                  Add account
                </B>
              </details>
              {select(
                "Format",
                body.format,
                site === "YouTube"
                  ? ["Video", "Short"]
                  : ["Reel", "Post", "Story"],
                (format) => patch({ format }),
              )}
              {select(
                "Visibility",
                body.privacy,
                site === "YouTube"
                  ? ["private", "unlisted", "public"]
                  : ["public", "friends", "private"],
                (privacy) => patch({ privacy }),
              )}
              {site === "YouTube" &&
                select(
                  "Audience",
                  body.audience,
                  ["", "For kids", "Not for kids"],
                  (audience) => patch({ audience }),
                )}
              {site === "Instagram" &&
                input(
                  "Cover frame (ms)",
                  body.cover,
                  (cover) => patch({ cover }),
                  "number",
                )}
              <h3>
                <Clock3 /> Schedule
              </h3>
              {timing}
              <strong>Post preview</strong>
              <div className="pub-preview">
                {body.title}
                {"\n"}
                {joinPost(body, site, true)}
              </div>
              <small>
                Review music and video permissions, account, audience and
                visibility. Audio effects cannot guarantee clearance.
              </small>
            </article>
          </div>
          <div className="pub-line pub-actions">
            {(!clip || !destinations.length) && (
              <div className="pub-line pub-required">
                <small>Required</small>
                {!clip && (
                  <B disabled={!!working} onClick={() => pick("pick")}>
                    Choose video
                  </B>
                )}
                {!destinations.length && (
                  <B onClick={showDestinations}>
                    {records.accounts.length
                      ? "Select account"
                      : `Add ${site} account`}
                  </B>
                )}
              </div>
            )}
            <B disabled={!!working} onClick={generate}>
              <Sparkles /> Generate AI Post
            </B>
            <B onClick={() => copy(joinPost(body, site, true))}>Copy post</B>
            <B disabled={!canSave} onClick={() => enqueue(true)}>
              Save draft
            </B>
            <B
              disabled={!canSave}
              variant="default"
              onClick={() => enqueue(false)}
            >
              <Send /> Prepare Upload · {destinations.length}
            </B>
          </div>
        </>
      ) : tab === "Settings" ? (
        <article>
          <h3>Social Publishing Settings</h3>
          <div className="pub-pair">
            {common}
            {ai}
            {input("Default caption language", pref.language, (language) =>
              prefs({ language }),
            )}
            {input(
              "Inactivity warning (10–3600 seconds)",
              pref.warning,
              (warning) => prefs({ warning }),
              "number",
            )}
            {select(
              "Maximum workers",
              String(records.workers || 1),
              ["1", "2", "3", "4"],
              (v) =>
                work("Updating limit", () =>
                  call("workers", { count: Number(v) }),
                ),
            )}
            {input(
              "Network timeout (60–7200 seconds)",
              pref.timeout,
              (timeout) => prefs({ timeout }),
              "number",
            )}
            {input(
              "YouTube retries (0–6)",
              pref.retry,
              (retry) => prefs({ retry }),
              "number",
            )}
          </div>
          <label>
            <input
              type="checkbox"
              checked={pref.notifications}
              onChange={(e) => {
                prefs({ notifications: e.target.checked });
                if (e.target.checked) desktop("Publishing reminders enabled");
              }}
            />{" "}
            Windows desktop reminders
          </label>
          <p>
            History stays local until removed. API connections are configured
            per destination in Compose. Workers share CPU and memory limits. One
            operation per destination.
          </p>
          <div className="pub-line">
            <B
              onClick={() =>
                work("Testing browsers", async () =>
                  Test(JSON.stringify(await call("diagnostics"), null, 2)),
                )
              }
            >
              Test Configuration
            </B>
            {button("Install optional browser (332 MB)", "install", {})}
            {working.startsWith("Install") &&
              button("Cancel download", "stopInstall", {})}
          </div>
          <pre>{test}</pre>
        </article>
      ) : (
        <>
          <div className="pub-line">
            {input("Search", filter, Filter)}
            {select("Platform", platformFilter, ["", ...sites], PlatformFilter)}
            <label>
              Account
              <select
                value={accountFilter}
                onChange={(e) => AccountFilter(e.target.value)}
              >
                <option value="">All accounts</option>
                {Array.from(
                  new Map(records.jobs.map((j) => [j.account, j])),
                ).map(([id, j]) => (
                  <option key={id} value={id}>
                    {j.platform} · {j.label} · {id?.slice(-6)}
                  </option>
                ))}
              </select>
            </label>
            {input("Updated", dateFilter, DateFilter, "date")}
            {select(
              "Status",
              status,
              ["", ...new Set(records.jobs.map((j) => j.state))],
              Status,
            )}
            {["csv", "json"].map((ext) => (
              <B
                key={ext}
                onClick={() =>
                  work("Saving", () =>
                    invoke("write_lyrics", {
                      ext,
                      content:
                        ext === "csv"
                          ? csv(rows)
                          : JSON.stringify(rows, null, 2),
                    }),
                  )
                }
              >
                Export {ext.toUpperCase()}
              </B>
            ))}
          </div>
          {tab === "Queue" && timing}
          {tab === "Calendar" ? (
            <Calendar jobs={rows} row={row} />
          ) : rows.length ? (
            rows.map(row)
          ) : (
            <article>No matching posts</article>
          )}
        </>
      )}
    </div>
  );
}
