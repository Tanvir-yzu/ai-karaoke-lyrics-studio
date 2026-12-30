import { version } from "../package.json";
export const repo = "https://github.com/Tanvir-yzu/ai-karaoke-lyrics-studio";
export type Manifest = {
  version: string;
  notes: string;
  pub_date: string;
  size?: number;
  platforms: Record<string, { url: string; signature: string }>;
};
function parts(v: string) {
  const m =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(beta|rc)\.([1-9]\d*))?$/.exec(
      v,
    );
  if (!m) throw Error("Invalid release version");
  return [
    +m[1],
    +m[2],
    +m[3],
    m[4] === "beta" ? 0 : m[4] === "rc" ? 1 : 2,
    Number(m[5] || 0),
  ];
}
export function newer(a: string, b: string) {
  const x = parts(a),
    y = parts(b);
  const i = x.findIndex((n, i) => n !== y[i]);
  return i >= 0 && x[i] > y[i];
}
export function detect(raw: unknown, beta: boolean, current = version) {
  if (raw == null) return null;
  const m = raw as Manifest,
    v = m.version,
    p = m.platforms?.["windows-x86_64"];
  if (
    typeof v !== "string" ||
    typeof m.notes !== "string" ||
    !Number.isFinite(Date.parse(m.pub_date)) ||
    typeof p?.signature !== "string" ||
    !p.signature.trim() ||
    p.url !==
      repo + "/releases/download/v" + v + "/KaraFlow_" + v + "_x64-setup.exe" ||
    (m.size !== undefined && (!Number.isSafeInteger(m.size) || m.size <= 0))
  )
    throw Error("Invalid Windows update manifest");
  return newer(v, current) && (beta || !v.includes("-")) ? m : null;
}
export function progress(
  received: number,
  total: number | undefined,
  seconds: number,
) {
  const speed = seconds >= 1 ? received / seconds : 0;
  return {
    received,
    total,
    speed,
    percent: total ? Math.floor((received * 100) / total) : undefined,
    eta: speed && total ? Math.ceil((total - received) / speed) : undefined,
  };
}
export async function saveBeforeUpgrade<T>(
  read: () => T,
  save: (p: T) => Promise<unknown>,
  install: () => Promise<void>,
) {
  const snapshot = read();
  await save(snapshot);
  if (read() !== snapshot)
    throw Error("Project changed during save. Retry installation.");
  await install();
}
const resumeKey = "karaflow.update.resume";
export async function installWithResume(
  storage: Storage,
  id: string,
  install: () => Promise<void>,
) {
  storage.setItem(resumeKey, JSON.stringify({ id, from: version }));
  try {
    await install();
  } catch (error) {
    storage.removeItem(resumeKey);
    throw error;
  }
}

export function takeResumeProject(
  storage: Storage,
  current = version,
): string | null {
  const value = storage.getItem(resumeKey);
  if (!value) return null;
  storage.removeItem(resumeKey);
  const { from, id } = JSON.parse(value);
  return typeof id === "string" && typeof from === "string" && from !== current
    ? id
    : null;
}

export function exclusive() {
  let pending = false;
  return async (run: () => Promise<void>) => {
    if (pending) return;
    pending = true;
    try {
      await run();
    } finally {
      pending = false;
    }
  };
}
