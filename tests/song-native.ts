// Explicit debug-only local archive test. No cloud services are invoked.
import { invoke } from "@tauri-apps/api/core";
import { portable } from "../src/portable";
import { useStudio, type Project } from "../src/model";
import { project, render } from "../src/services";
const out = document.createElement("pre");
out.style.cssText =
  "position:fixed;bottom:0;left:0;background:#161424;color:white;z-index:999";
document.body.append(out);
function show(s: string) {
  out.textContent = s;
}
async function testSong() {
  const multilingual = ["#multilingual", "#review"].includes(location.hash);
  const p = portable(
    await invoke("archive", { action: "fixture", data: { multilingual } }),
  );
  await project("save", p);
  const restored = await project<Project>("open", { id: p.id });
  useStudio.getState().load(restored);
  await new Promise((r) => setTimeout(r, 1500));
  const audio = document.querySelector("audio")!;
  audio.muted = true;
  audio.currentTime = 18;
  await audio.play();
  await new Promise((r) => setTimeout(r, 1500));
  audio.pause();
  if (audio.currentTime < 18.5) throw Error("Song clock did not advance");
  if (location.hash === "#review") {
    out.remove();
    return;
  }
  const start = performance.now();
  const results: string[] = [];
  for (const targets of multilingual
    ? [["Bengali", "English"], ["Bengali"], ["English"]]
    : [restored.targets]) {
    if (
      multilingual &&
      restored.lines.some((l) =>
        targets.some((k) => !l.translations[k]?.trim()),
      )
    )
      throw Error("Incomplete captions");
    const path = await render(
      { ...restored, targets },
      (s) => show(targets.join("+") + " " + s),
      () => false,
    );
    results.push(targets.join("+") + " " + path.split("\\").at(-1));
  }
  show(
    "PASS " +
      Math.round((performance.now() - start) / 1000) +
      " s " +
      results.join("\n"),
  );
}
testSong().catch((e) => show("FAIL " + String(e).slice(0, 400)));
