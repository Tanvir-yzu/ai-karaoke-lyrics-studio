import { useStudio } from "../src/model";
import { project } from "../src/services";
import { portable } from "../src/portable";
const wait = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const state = () => useStudio.getState().p;
function check(value: boolean, message: string) {
  if (!value) throw Error(message);
}
async function click(label: string) {
  const b = Array.from(document.querySelectorAll("button")).find((node) =>
    node.textContent?.trim().startsWith(label),
  );
  if (!b || b.disabled) throw Error("Unavailable control " + label);
  b.click();
  await wait();
}
async function shortcut(key: string) {
  document.body.dispatchEvent(
    new KeyboardEvent("keydown", {
      key,
      ctrlKey: key !== "Delete",
      bubbles: true,
      cancelable: true,
    }),
  );
  await wait();
}
export async function exerciseTimeline() {
  const base = state(),
    count = base.layers.length;
  await click("Layers");
  const select = document.querySelector<HTMLSelectElement>(".layerBar select")!;
  for (const kind of [
    "hanzi",
    "pinyin",
    "Bengali",
    "English",
    "main:" + base.visual,
  ]) {
    select.value = kind;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await wait();
  }
  check(state().layers.length === count + 5, "Channel creation");
  await shortcut("b");
  check(state().layers.length === count + 6, "Clip split");
  await click("Lock");
  await shortcut("Delete");
  check(state().layers.length === count + 6, "Lock protection");
  await click("Unlock");
  await shortcut("d");
  check(state().layers.length === count + 7, "Clip duplication");
  await shortcut("z");
  check(state().layers.length === count + 6, "Undo");
  await shortcut("y");
  check(state().layers.length === count + 7, "Redo");
  await shortcut("Delete");
  check(state().layers.length === count + 6, "Clip deletion");
  await project("save", state());
  const reopened = portable(await project("open", { id: base.id }));
  check(reopened.layers.length === count + 6, "Saved tracks");
  await click("Main timeline");
  await click("Edit Lyrics & Translation");
  await click("Shift character");
  await click("Apply edits");
  check(
    state().lines.some((l) =>
      l.chars.some((c) => c.locked && c.source === "manual"),
    ),
    "Character shift",
  );
  await shortcut("z");
  check(
    JSON.stringify(base.lines) === JSON.stringify(state().lines),
    "Timing undo",
  );
  await click("Layers");
}
