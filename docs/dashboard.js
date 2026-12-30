const repo = "Tanvir-yzu/ai-karaoke-lyrics-studio";
const web = "https://github.com/" + repo;
const api = "https://api.github.com/repos/" + repo;
const $ = (id) => document.getElementById(id);
const theme = localStorage.getItem("theme");
document.documentElement.classList.toggle(
  "light",
  theme
    ? theme === "light"
    : matchMedia("(prefers-color-scheme: light)").matches,
);
$("theme").onclick = () =>
  localStorage.setItem(
    "theme",
    document.documentElement.classList.toggle("light") ? "light" : "dark",
  );
const date = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
});
let runs = [],
  selected = null,
  jobs = [],
  timer,
  checked,
  loading = false,
  blocked = 0,
  lastFull = 0;
const runUrl = (id) => web + "/actions/runs/" + id;
function make(tag, cls, text) {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
}
function state(item) {
  if (!item) return ["waiting", "Waiting"];
  const status = item.conclusion || item.status;
  if (status === "success") return ["success", "Passed"];
  if (status === "in_progress") return ["running", "Running"];
  if (
    ["failure", "timed_out", "action_required", "startup_failure"].includes(
      status,
    )
  )
    return [
      "failed",
      status === "failure" ? "Failed" : status.replaceAll("_", " "),
    ];
  return [
    "waiting",
    status.charAt(0).toUpperCase() + status.slice(1).replaceAll("_", " "),
  ];
}
function badge(item) {
  const [cls, label] = state(item);
  return make("span", "badge " + cls, label);
}
function duration(item) {
  if (!item?.started_at && !item?.run_started_at) return "";
  if (!item.conclusion && item.status !== "in_progress") return "";
  const end = item.completed_at || (item.conclusion && item.updated_at);
  const n = Math.max(
    0,
    Math.floor(
      ((end ? Date.parse(end) : Date.now()) -
        Date.parse(item.started_at || item.run_started_at)) /
        1000,
    ),
  );
  return (
    (n >= 3600 ? Math.floor(n / 3600) + "h " : "") +
    (Math.floor(n / 60) % 60) +
    "m " +
    (n % 60) +
    "s"
  );
}
function stages(list) {
  const find = (re) => list.find((j) => re.test(j.name));
  const test = find(/test \/ windows|windows checks/i);
  const sign = find(/^(sign|build and sign)/i);
  const publish = find(/^(publish|publish release)/i);
  const steps = sign?.steps || [];
  const start = steps.findIndex((s) => /sign and verify updater/i.test(s.name));
  const split = start < 0 ? null : steps[start];
  // Build and updater signing share an isolated runner. Never infer a pass from elapsed time.
  const built =
    split?.started_at &&
    split.status !== "skipped" &&
    split.conclusion !== "skipped" &&
    steps
      .slice(0, start)
      .every((s) => ["success", "skipped"].includes(s.conclusion));
  const build = built
    ? { ...sign, conclusion: "success", completed_at: split.started_at }
    : sign;
  const signed = built
    ? { ...sign, started_at: split.started_at }
    : sign?.conclusion === "success"
      ? sign
      : null;
  return [
    ["Validate", find(/^validate/i)],
    ["Test", test],
    ["Build", build],
    ["Sign", signed],
    ["Publish", publish],
  ];
}
function render() {
  const current = runs.find((r) => r.id === selected) || runs[0];
  if (!current) return;
  $("runLabel").textContent = "Release run #" + current.run_number;
  $("tag").textContent = current.head_branch;
  $("logs").href = runUrl(current.id);
  $("state").replaceChildren(badge(current));
  $("meta").textContent =
    current.head_sha.slice(0, 7) +
    " · " +
    new Date(current.created_at).toLocaleString();
  $("elapsed").textContent = duration(current);
  const parts = stages(jobs);
  let passed = 0;
  $("steps").replaceChildren(
    ...parts.map(([name, job]) => {
      const [cls, status] = state(job);
      if (cls === "success") passed++;
      const li = document.createElement("li");
      const box = make(job ? "a" : "div", "step " + cls, "");
      if (job) box.href = runUrl(current.id) + "/job/" + job.id;
      box.title = name + " · " + status + (job ? " · Open job logs" : "");
      box.append(
        make(
          "span",
          "mark",
          { success: "✓", failed: "!", running: "", waiting: "·" }[cls],
        ),
        make("span", "", name),
        make("span", "time", duration(job) || status),
      );
      li.append(box);
      return li;
    }),
  );
  const failed = jobs.find((j) => state(j)[0] === "failed");
  const active = failed || jobs.find((j) => j.status === "in_progress");
  const step = active?.steps?.find((s) =>
    failed ? s.conclusion === "failure" : s.status === "in_progress",
  );
  $("count").textContent = passed + " / 5 passed";
  $("bar").value = passed;
  $("detail").textContent = failed
    ? "Failed · " + (step?.name || failed.name)
    : current.conclusion === "success"
      ? "Release workflow passed"
      : current.conclusion
        ? state(current)[1]
        : active
          ? step?.name || active.name
          : "Waiting for GitHub Actions";
  $("runs").replaceChildren(
    ...runs.map((r) => {
      const btn = make("button", "", "");
      btn.setAttribute("aria-pressed", String(current.id === r.id));
      btn.append(
        make("strong", "", r.head_branch),
        make("small", "", date.format(new Date(r.created_at))),
        make("small", "time", duration(r)),
        badge(r),
      );
      btn.onclick = () => {
        if (loading) return;
        selected = r.id === runs[0].id ? null : r.id;
        jobs = [];
        render();
        refresh(true);
        $("pipeline").scrollIntoView({ block: "nearest" });
      };
      return btn;
    }),
  );
}
async function get(path) {
  const response = await fetch(api + path, {
    signal: AbortSignal.timeout(15000),
    credentials: "omit",
    cache: "no-cache",
  });
  if (response.status === 403 || response.status === 429) {
    blocked =
      Number(response.headers.get("x-ratelimit-reset")) * 1000 ||
      Date.now() + 300000;
    throw Error(
      "GitHub request limit reached. Next check after " +
        new Date(blocked).toLocaleTimeString() +
        ".",
    );
  }
  if (!response.ok) throw Error("GitHub returned " + response.status + ".");
  return response.json();
}
function stable(release) {
  $("latest").textContent = release.tag_name;
  $("date").textContent =
    "Windows · x64 · " + date.format(new Date(release.published_at));
  $("notes").href =
    web + "/releases/tag/" + encodeURIComponent(release.tag_name);
  const installer = release.assets.find((a) =>
    /^KaraFlow_[0-9.]+_x64-setup\.exe$/.test(a.name),
  );
  const checksum = release.assets.find((a) => a.name === "SHA256SUMS.txt");
  for (const [id, file] of [
    ["download", installer],
    ["checksum", checksum],
  ]) {
    $(id).hidden = !file;
    if (file)
      $(id).href =
        web +
        "/releases/download/" +
        encodeURIComponent(release.tag_name) +
        "/" +
        encodeURIComponent(file.name);
  }
  if (installer)
    $("download").querySelector("span").textContent =
      "Download installer · " + Math.round(installer.size / 1048576) + " MiB";
}
function schedule() {
  clearTimeout(timer);
  const active = !selected && runs[0]?.status === "in_progress";
  timer = setTimeout(
    () => refresh(active && Date.now() - lastFull < 420000),
    Math.max(blocked - Date.now() + 3000, active ? 110000 : 270000),
  );
}
async function refresh(jobsOnly = false) {
  if (loading || document.hidden || Date.now() < blocked) return;
  loading = true;
  $("refresh").disabled = true;
  try {
    if (!jobsOnly) {
      lastFull = Date.now();
      const [recent, latest] = await Promise.allSettled([
        get("/actions/workflows/windows-release.yml/runs?per_page=8"),
        get("/releases/latest"),
      ]);
      if (latest.status === "fulfilled") stable(latest.value);
      if (recent.status === "rejected") throw recent.reason;
      const next = recent.value.workflow_runs.filter((r) =>
        r.head_branch?.startsWith("v"),
      );
      if (!next.length) throw Error("No tagged release runs found.");
      if (!next.some((r) => r.id === selected)) selected = null;
      if (!selected && runs[0]?.id !== next[0].id) jobs = [];
      runs = next;
      if (latest.status === "rejected") throw latest.reason;
    }
    const current = runs.find((r) => r.id === selected) || runs[0];
    jobs = (await get("/actions/runs/" + current.id + "/jobs")).jobs;
    if (
      jobsOnly &&
      current.status === "in_progress" &&
      (jobs.some((j) => j.conclusion === "failure") ||
        jobs.some(
          (j) => /^(publish|publish release)/i.test(j.name) && j.conclusion,
        ))
    ) {
      lastFull = 0;
    }
    checked = Date.now();
    $("updated").textContent =
      "Auto-refresh on · Updated " + new Date(checked).toLocaleTimeString();
    $("warning").hidden = true;
  } catch (error) {
    lastFull = 0;
    $("warning").hidden = false;
    $("warning").textContent =
      error.message +
      " Live data unavailable. Use the GitHub links for current status.";
    if (!runs.length) $("tag").textContent = "Status unavailable";
  } finally {
    loading = false;
    $("refresh").disabled = false;
    render();
    schedule();
  }
}
$("refresh").onclick = () => refresh();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    if (!checked || Date.now() - checked > 150000) refresh();
    schedule();
  }
});
setInterval(() => {
  const r = runs.find((r) => r.id === selected) || runs[0];
  if (r?.status === "in_progress" && !document.hidden)
    $("elapsed").textContent = duration(r);
}, 1000);
refresh();
