import { useState, useEffect, useEffectEvent, useRef } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { check } from "@tauri-apps/plugin-updater";
import { Bell } from "lucide-react";
import { version } from "../package.json";
import {
  detect,
  exclusive,
  progress,
  repo,
  type Manifest,
} from "./updatePolicy";
const key = "karaflow.updates.1";
const defaults = {
  hours: 6,
  auto: true,
  notify: true,
  download: false,
  beta: false,
  last: 0,
  skip: "",
  later: 0,
};
type History = {
  previous: string;
  target: string;
  installed: string;
  notes: string;
  state: string;
  error: string;
  date: number;
};
const call = <T,>(action: string, data = {}) =>
  invoke<T>("application_update", { action, data });
async function stable() {
  const update = await check({ timeout: 35000 });
  try {
    return update?.rawJson;
  } finally {
    await update?.close();
  }
}
const mb = (n: number) => (n / 1048576).toFixed(2) + " MiB";
export function useUpdates(
  save: (install: () => Promise<void>) => Promise<void>,
  settings: () => void,
) {
  const [prefs, set] = useState<typeof defaults>(() => {
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem(key) || "{}") };
    } catch {
      return defaults;
    }
  });
  const [status, state] = useState("Idle"),
    [locked, lock] = useState(false),
    [offer, show] = useState<Manifest | null>(null),
    [ready, verified] = useState(""),
    [toast, pop] = useState(false),
    [history, list] = useState<History[]>(),
    [meter, measure] = useState<ReturnType<typeof progress>>();
  const gate = useRef(exclusive()),
    start = useRef(0);
  const change = (patch: Partial<typeof defaults>) => {
    const next = { ...prefs, ...patch };
    set(next);
    localStorage.setItem(key, JSON.stringify(next));
  };
  const cached = !!offer && offer.version === ready;
  const run = (task: () => Promise<void>) =>
    gate.current(async () => {
      lock(true);
      try {
        await task();
      } catch (e) {
        const message = String(e);
        if (message.includes("Verification Failed")) verified("");
        state(
          message === "Installation cancelled" ? "Ready to Install" : message,
        );
      } finally {
        lock(false);
      }
    });
  const transfer = async (m: Manifest, install = false) => {
    const data = { manifest: m, beta: prefs.beta };
    if (ready !== m.version) {
      state("Downloading");
      measure(undefined);
      start.current = performance.now();
      await call("download", data);
      verified(m.version);
      state("Ready to Install");
    }
    if (install) {
      pop(false);
      await save(async () => {
        await call("install", data);
        state("Restart Required");
      });
    }
  };
  const checkNow = (manual = true) =>
    run(async () => {
      if (!isTauri()) throw Error("Updates require the Windows desktop app.");
      state("Checking");
      change({ last: Date.now() });
      let m;
      try {
        m = detect(await (prefs.beta ? call("beta") : stable()), prefs.beta);
      } catch (e) {
        throw Error(
          "Update check failed. Check GitHub availability and retry. " +
            String(e).slice(0, 210),
        );
      }
      show(m);
      pop(false);
      if (!m) {
        state("Up to Date");
        return;
      }
      state(m.version === ready ? "Ready to Install" : "Update Available");
      if (!manual && (m.version === prefs.skip || Date.now() < prefs.later))
        return;
      if (!manual && prefs.notify) {
        pop(true);
        void invoke("publisher", {
          action: "notify",
          data: {
            message:
              "KaraFlow " +
              m.version +
              " is available. Open Settings to review.",
          },
        }).catch(() => {});
      }
      if (prefs.download && m.version !== ready) await transfer(m);
    });
  const tick = useEffectEvent((startup = false) => {
    if (!isTauri()) return;
    if (startup)
      void run(async () => {
        const rows = await call<History[]>("history");
        if (
          rows[0]?.state === "Updated" ||
          rows[0]?.state === "Installation Failed"
        )
          state(rows[0].state);
        const m = detect(
          await call("cached", { beta: prefs.beta }),
          prefs.beta,
        );
        if (m) {
          show(m);
          verified(m.version);
          state("Ready to Install");
        }
      });
    else if (prefs.auto && Date.now() - prefs.last >= prefs.hours * 3600000)
      void checkNow(false);
  });
  useEffect(() => {
    if (!isTauri()) return;
    const stops = [
      listen<string>("update-phase", (e) => state(e.payload)),
      listen<{ received: number; total?: number }>(
        "update-progress",
        ({ payload: p }) =>
          measure(
            progress(
              p.received,
              p.total,
              (performance.now() - start.current) / 1000,
            ),
          ),
      ),
    ];
    const init = setTimeout(() => tick(true), 1200),
      first = setTimeout(() => tick(), 5000),
      timer = setInterval(() => tick(), 60000);
    return () => {
      clearTimeout(init);
      clearTimeout(first);
      clearInterval(timer);
      for (const s of stops) void s.then((stop) => stop());
    };
  }, []);
  const view = () => {
    pop(false);
    settings();
  };
  const details = offer && (
    <>
      <strong>
        New Update Available · {version} → {offer.version}
      </strong>
      <small>
        {new Date(offer.pub_date).toLocaleDateString()}{" "}
        {offer.size ? " · " + mb(offer.size) : ""}
      </small>
      <details open>
        <summary>View Release Notes</summary>
        <div
          style={{ whiteSpace: "pre-wrap", maxHeight: 140, overflow: "auto" }}
        >
          {offer.notes}
        </div>
      </details>
      <div className="row" style={{ flexWrap: "wrap" }}>
        <button
          disabled={locked}
          onClick={() => {
            view();
            void run(() => transfer(offer, true));
          }}
        >
          {cached ? "Install Update" : "Download and Install"}
        </button>
        {!cached && (
          <button
            disabled={locked}
            onClick={() => {
              view();
              void run(() => transfer(offer));
            }}
          >
            Download Update
          </button>
        )}
        <button
          onClick={() => {
            change({ later: Date.now() + prefs.hours * 3600000 });
            pop(false);
          }}
        >
          Remind Me Later
        </button>
        <button
          onClick={() => {
            change({ skip: offer.version });
            pop(false);
          }}
        >
          Skip This Version
        </button>
      </div>
    </>
  );
  const badge =
    offer && prefs.skip !== offer.version && prefs.later <= Date.now();
  return {
    about: () => {
      view();
      void checkNow();
    },
    bell: (
      <button
        title="Application Updates"
        aria-label="Application Updates"
        onClick={view}
      >
        <Bell />
        {badge && <b style={{ color: "#58eadb" }}>●</b>}
      </button>
    ),
    toast: toast && badge && (
      <aside
        className="stack updateCard"
        style={{
          position: "fixed",
          right: 20,
          top: 65,
          width: 410,
          zIndex: 90,
        }}
      >
        {details}
        <button onClick={view}>{status} · Settings</button>
      </aside>
    ),
    panel: (
      <section className="stack updateCard">
        <h3>Application Updates</h3>
        <small>
          Updates keep your projects, settings, media and downloaded models.
          KaraFlow saves the current project before installation and reopens it
          after the update.
        </small>
        <span>
          Current {version} · Latest{" "}
          {offer?.version || (status === "Up to Date" ? version : "Unknown")}
        </span>
        <small>
          Last check ·{" "}
          {prefs.last ? new Date(prefs.last).toLocaleString() : "Never"}
        </small>
        <strong role="status">{status}</strong>
        {cached && (
          <small>
            Tauri signature verified · Installation requires confirmation and
            restarts KaraFlow
          </small>
        )}
        {status === "Downloading" && (
          <>
            <progress
              max={meter?.total}
              value={meter?.total ? meter.received : undefined}
            />
            {meter && (
              <small>
                {mb(meter.received)}{" "}
                {meter.total &&
                  " / " + mb(meter.total) + " · " + meter.percent + "%"}{" "}
                {meter.speed > 0 && mb(meter.speed) + "/s"}{" "}
                {meter.eta !== undefined && meter.eta + " s remaining"}
              </small>
            )}
            <button onClick={() => void call("cancel")}>Cancel Download</button>
          </>
        )}
        {details}
        <div className="row" style={{ flexWrap: "wrap" }}>
          <button disabled={locked} onClick={() => void checkNow()}>
            Check for Updates
          </button>
          <select
            aria-label="Update channel"
            disabled={locked}
            value={prefs.beta ? "beta" : "stable"}
            onChange={(e) => {
              show(null);
              verified("");
              state("Idle");
              change({ beta: e.target.value === "beta", last: 0 });
            }}
          >
            <option value="stable">Stable</option>
            <option value="beta">Beta and RC</option>
          </select>
          <select
            aria-label="Check interval"
            value={prefs.hours}
            onChange={(e) => change({ hours: +e.target.value })}
          >
            {[1, 3, 6, 12, 24, 48].map((n) => (
              <option key={n} value={n}>
                Every {n} hours
              </option>
            ))}
          </select>
        </div>
        {(["auto", "notify", "download"] as const).map((k, i) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={prefs[k]}
              onChange={(e) => change({ [k]: e.target.checked })}
            />{" "}
            {
              [
                "Automatically check for updates",
                "Notify when an update is available",
                "Automatically download updates · Always ask before installing",
              ][i]
            }
          </label>
        ))}
        {prefs.skip && (
          <button onClick={() => change({ skip: "", later: 0 })}>
            Undo skip {prefs.skip}
          </button>
        )}
        <small>{repo}</small>
        <div className="row">
          <button
            onClick={() =>
              void invoke("software_security", { action: "releases" }).catch(
                (e) => state(String(e)),
              )
            }
          >
            Open GitHub Releases
          </button>
          <button
            onClick={() =>
              history
                ? list(undefined)
                : void run(async () => list(await call("history")))
            }
          >
            {history ? "Close" : "View"} Update History
          </button>
        </div>
        {history && (
          <section>
            <h3>Update History</h3>
            {!history.length && "No updates recorded."}
            {history.map((h, i) => (
              <details key={i}>
                <summary>
                  {h.previous} → {h.target} · {h.state} ·{" "}
                  {new Date(h.date * 1000).toLocaleString()}
                </summary>
                Installed {h.installed || "unconfirmed"} · {h.error}
                <p>{h.notes}</p>
              </details>
            ))}
          </section>
        )}
      </section>
    ),
  };
}
