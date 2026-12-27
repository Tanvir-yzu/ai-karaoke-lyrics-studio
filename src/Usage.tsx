import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Button as B } from "./components/ui/button";
import { config, providers } from "./Inspector";
import { useStudio } from "./model";
type Policy = {
  limit: number;
  warning: number;
  rates: Record<string, number[]>;
};
type Row = { created: number; kind: string; detail: Record<string, unknown> };
const columns = [
  "provider",
  "model",
  "project",
  "action",
  "status",
  "ms",
  "seconds",
  "input",
  "output",
  "estimate",
];
export function csv(rows: unknown[][]) {
  return rows
    .map((r) =>
      r
        .map((v) => {
          const text = String(v ?? "");
          return (
            '"' +
            (/^[\s]*[=+\-@]/.test(text) ? "'" : "") +
            text.replaceAll('"', '""') +
            '"'
          );
        })
        .join(","),
    )
    .join("\r\n");
}
export function Usage({
  logs,
  fail,
}: {
  logs: Row[];
  fail: (e: unknown) => void;
}) {
  const { p } = useStudio(),
    [policy, P] = useState<Policy>(),
    [provider, F] = useState("All"),
    [own, O] = useState(false),
    [period, T] = useState("Month"),
    [model, M] = useState(p.provider + "/" + config(p.provider).model),
    [saved, D] = useState("");
  useEffect(() => {
    invoke<Policy>("budget").then(P).catch(fail);
  }, []);
  const today = new Date().toISOString();
  const rows = logs
    .filter(
      (l) =>
        l.kind === "api" &&
        (!own || p.id === l.detail.project) &&
        (provider === "All" || l.detail.provider === provider) &&
        (period === "All" ||
          new Date(l.created * 1000)
            .toISOString()
            .startsWith(today.slice(0, period === "Day" ? 10 : 7))),
    )
    .map((l) => {
      const u = l.detail.usage as Record<string, number> | null;
      const row: Record<string, unknown> = {
        ...l.detail,
        input: u?.prompt_tokens,
        output: u?.completion_tokens,
        status: l.detail.status ?? (l.detail.success ? "completed" : "failed"),
      };
      return [
        new Date(l.created * 1000).toISOString(),
        ...columns.map((k) => row[k]),
      ];
    });
  return (
    <div className="stack">
      <div className="row">
        <select value={period} onChange={(e) => T(e.target.value)}>
          {["Day", "Month", "All"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select value={provider} onChange={(e) => F(e.target.value)}>
          {["All", ...providers].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <B onClick={() => O(!own)}>{own ? "This project" : "All projects"}</B>
      </div>
      <strong>
        {rows.length} requests · USD{" "}
        {rows.reduce<number>((a, x) => a + Number(x.at(-1) ?? 0), 0).toFixed(5)}{" "}
        estimated · {rows.filter((x) => x.at(-1) == null).length} unknown
      </strong>
      <small>
        UTC periods. Estimates use rates you enter before each request. Actual
        billing comes from the provider. The monthly limit blocks new paid
        actions once known estimated charges reach it. Unknown costs can exceed
        it.
      </small>
      <B
        onClick={() =>
          invoke("write_lyrics", {
            ext: "csv",
            content: csv([["UTC", ...columns], ...rows]),
          }).catch(fail)
        }
      >
        Export filtered CSV
      </B>
      {policy && (
        <details>
          <summary>Budget and rates in USD</summary>
          {(["warning", "limit"] as const).map((k) => (
            <label key={k}>
              Monthly {k} · 0 disables
              <input
                type="number"
                min="0"
                value={policy[k]}
                onChange={(e) => P({ ...policy, [k]: +e.target.value })}
              />
            </label>
          ))}
          <label>
            Provider/model ID
            <input
              list="billingModels"
              value={model}
              onChange={(e) => M(e.target.value)}
            />
          </label>
          <datalist id="billingModels">
            {Array.from(
              new Set([
                ...Object.keys(policy.rates),
                "OpenAI/whisper-1",
                ...providers.map((x) => x + "/" + config(x).model),
              ]),
            ).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </datalist>
          {[
            "Input per million tokens",
            "Output per million tokens",
            "Audio per minute",
          ].map((k, j) => (
            <label key={k}>
              {k}
              <input
                type="number"
                min="0"
                step="any"
                value={policy.rates[model]?.[j] ?? ""}
                onChange={(e) => {
                  const rate = [...(policy.rates[model] || [0, 0, 0])];
                  rate[j] = +e.target.value;
                  P({ ...policy, rates: { ...policy.rates, [model]: rate } });
                }}
              />
            </label>
          ))}
          <B
            onClick={() =>
              invoke("budget", { value: policy })
                .then(() => D("Saved"))
                .catch(fail)
            }
          >
            Save budget
          </B>
          {saved}
        </details>
      )}
      <div style={{ overflow: "auto", maxHeight: 240 }}>
        <table>
          <thead>
            <tr>
              {["UTC", ...columns].map((k) => (
                <th key={k} className="p-2">
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, j) => (
              <tr key={j}>
                {r.map((x, k) => (
                  <td key={k} className="p-2 whitespace-nowrap">
                    {String(x ?? "—")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {logs
        .filter((l) => l.kind === "export")
        .map((l, i) => (
          <small key={i}>
            {String(l.detail.path)} · {String(l.detail.seconds)} s
          </small>
        ))}
    </div>
  );
}
