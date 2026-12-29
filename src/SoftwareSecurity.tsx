import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

type Snapshot = {
  app: string;
  mode: string;
  version: string;
  integrity: string;
  updates: string;
  report: Record<string, string | null>;
};
const request = <T,>(action: string) =>
  invoke<T>("software_security", { action });
export function SoftwareSecurity() {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [busy, setBusy] = useState(true);
  const [details, showDetails] = useState(false);
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState<{
    received: number;
    total?: number;
  }>();
  const verify = () => {
    setBusy(true);
    setMessage("");
    setSnapshot(undefined);
    void request<Snapshot>("verify")
      .then(setSnapshot)
      .catch((e) => setMessage("Verification unavailable. " + e))
      .finally(() => setBusy(false));
  };
  useEffect(() => {
    const task = listen<{ received: number; total?: number }>(
      "update-progress",
      (e) => setProgress(e.payload),
    );
    const start = setTimeout(verify, 0);
    return () => {
      clearTimeout(start);
      void task.then((stop) => stop());
    };
  }, []);
  const report = snapshot?.report;
  const updates = () => {
    setBusy(true);
    setMessage("Checking for updates…");
    void request<string>("updates")
      .then(setMessage)
      .catch((e) => setMessage("Update failed. Retry when ready. " + e))
      .finally(() => {
        setProgress(undefined);
        setBusy(false);
      });
  };
  return (
    <section className="stack" style={{ overflowWrap: "anywhere" }}>
      <h3>Security and Software Integrity</h3>
      {snapshot && report ? (
        <>
          <strong>
            {snapshot.app} · {snapshot.version} · {snapshot.mode}
          </strong>
          <div role="status">{report.status}</div>
          <div>Certificate publisher · {report.publisher || "Unavailable"}</div>
          <div>Certificate trust · {report.trust || "Unknown"}</div>
          <div>
            Expires ·{" "}
            {report.expires
              ? new Date(report.expires).toLocaleString()
              : "Unavailable"}
          </div>
          <div>Timestamp · {report.timestamp || "Unknown"}</div>
          <div>Installed resources · {snapshot.integrity}</div>
          <div>Update signatures · {snapshot.updates}</div>
          {details && (
            <div className="stack">
              <small>Subject · {report.subject || "None"}</small>
              <small>Thumbprint · {report.thumbprint || "None"}</small>
              <small>Windows result · {report.windows || "Unknown"}</small>
              <small>
                Timestamp signer · {report.timestampSigner || "None"}
              </small>
              <small>
                Executable SHA-256 · {report.sha256 || "Unavailable"}
              </small>
            </div>
          )}
        </>
      ) : (
        busy && <div>Checking Windows signature and installed files…</div>
      )}
      <div role="status">{message}</div>
      {progress && (
        <progress
          aria-label="Downloading update"
          max={progress.total}
          value={progress.total ? progress.received : undefined}
        />
      )}
      <div className="row" style={{ flexWrap: "wrap" }}>
        <button disabled={busy} onClick={verify}>
          Verify Application Signature
        </button>
        <button
          disabled={!snapshot}
          aria-expanded={details}
          onClick={() => showDetails(!details)}
        >
          {details
            ? "Hide Certificate Information"
            : "View Certificate Information"}
        </button>
        <button disabled={busy} onClick={updates}>
          Check for Updates
        </button>
        <button
          onClick={() =>
            void request("repository").catch((e) => setMessage(String(e)))
          }
        >
          Open Official GitHub Repository
        </button>
      </div>
    </section>
  );
}
