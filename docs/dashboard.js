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
const icons = {
  validate: "M12 2 3 6v6q1 7 9 10 8-3 9-10V6Z M8 12l3 3 5-6",
  test: "M8 3h8M10 3v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M7 15h10",
  build: "M12 2 2 7l10 5 10-5ZM2 12l10 5 10-5M2 17l10 5 10-5",
  sign: "M4 16 17 3l4 4L8 20l-5 1ZM14 6l4 4M13 21h8",
  publish: "M12 16V3m-6 6 6-6 6 6M3 15v6h18v-6",
  download: "M12 3v13m-6-6 6 6 6-6M3 15v6h18v-6",
  setup:
    "M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  success: "M4 12l5 5L20 6",
  failed: "M6 6l12 12M18 6 6 18",
  waiting: "M12 6v6l4 2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
};
function motion(stage, name) {
  if (
    /^post |complete job|set up job|windows-build|build_mode|login/i.test(name)
  )
    return "setup";
  if (/checkout|download|install pinned/i.test(name)) return "download";
  if (/^sign and verify updater/i.test(name)) return "sign";
  if (/upload-artifact|and publish/i.test(name)) return "publish";
  if (/verify|validate|audit|scan/i.test(name)) return "validate";
  if (/build .*installer|stage-release/i.test(name)) return "build";
  if (/test|lint|tsc|ruff|clippy|cargo fmt/i.test(name)) return "test";
  return icons[stage] ? stage : "setup";
}
function label(name) {
  return name
    .replace(/^Run /, "")
    .replace(/@[a-f0-9]{40}/gi, "")
    .replace(/^if .*BUILD_MODE.*/, "Check signing configuration")
    .replace("./.github/actions/windows-build", "Prepare Windows toolchain")
    .replace("actions/upload-artifact", "Upload verified installer")
    .replace("actions/checkout", "Check out source");
}
function clock(item) {
  const el = make("span", "time", duration(item));
  if (item?.status === "in_progress" && !item.conclusion && item.started_at)
    el.dataset.started = item.started_at;
  return el;
}
function activity(current, parts) {
  const failed = jobs.find((j) => state(j)[0] === "failed");
  const job = failed || jobs.find((j) => j.status === "in_progress");
  const step = job?.steps?.find((s) =>
    failed ? state(s)[0] === "failed" : s.status === "in_progress",
  );
  const stage =
    parts.find(
      ([, j]) => j?.id === job?.id && job && state(j)[0] === state(job)[0],
    )?.[0] || "Release";
  const status = failed ? "failed" : state(current)[0];
  const running = status === "running" && job;
  const effect = running
    ? motion(stage.toLowerCase(), step?.name || "")
    : status === "running"
      ? "waiting"
      : status;
  $("activity").className = running ? "running" : effect;
  $("activity").dataset.effect = effect;
  $("symbol").setAttribute("d", icons[effect]);
  $("phase").textContent = job
    ? stage + (failed ? " failed" : " in progress")
    : "Workflow status";
  $("detail").textContent = job
    ? label(step?.name || job.name)
    : status === "success"
      ? "Release workflow passed"
      : current.conclusion
        ? state(current)[1]
        : "Waiting for GitHub Actions";
  const list = jobs.flatMap((j) => (j.steps || []).map((s) => [j, s]));
  const sequence = job?.steps || [];
  const index = sequence.indexOf(step);
  $("subline").textContent = job
    ? [
        job.name,
        index >= 0 ? "Step " + (index + 1) + " of " + sequence.length : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "Windows x64 · " +
      (list.length
        ? list.filter(([, s]) => s.conclusion === "success").length +
          " steps passed"
        : "Awaiting workflow steps");
  if (duration(step)) $("subline").append(" · ", clock(step));
  $("activityLog").hidden = !list.length;
  $("activityCount").textContent = "(" + list.length + ")";
  $("tasks").replaceChildren(
    ...list.map(([j, s]) => {
      const row = make("li", state(s)[0], "");
      const link = make("a", "", label(s.name));
      link.href =
        runUrl(current.id) + "/job/" + j.id + "#step:" + s.number + ":1";
      row.append(link, clock(s), badge(s));
      return row;
    }),
  );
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
      li.className = cls;
      const box = make(job ? "a" : "div", "step " + cls, "");
      if (job) box.href = runUrl(current.id) + "/job/" + job.id;
      box.title = name + " · " + status + (job ? " · Open job logs" : "");
      const mark = make("span", "mark", "");
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      const path = document.createElementNS(svg.namespaceURI, "path");
      path.setAttribute("d", icons[name.toLowerCase()]);
      svg.append(path);
      mark.append(svg);
      box.setAttribute("aria-label", box.title);
      box.append(
        mark,
        make("span", "", name),
        duration(job) ? clock(job) : make("span", "time", status),
      );
      li.append(box);
      return li;
    }),
  );
  $("count").textContent = passed + " / 5 stages passed";
  $("bar").value = passed;
  activity(current, parts);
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
  if (r?.status === "in_progress" && !document.hidden) {
    $("elapsed").textContent = duration(r);
    document.querySelectorAll("[data-started]").forEach((el) => {
      el.textContent = duration({
        started_at: el.dataset.started,
        status: "in_progress",
      });
    });
  }
}, 1000);
refresh();
