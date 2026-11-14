// Frames of presentations in motion on a virtual clock (performance.now, requestAnimationFrame and setTimeout), in headed
// real Chrome on the display's own colour profile, for the research fixtures and this lab alike. Each job sets a scene, runs
// a timeline of actions and shoots at the given virtual times; two output directories compare with static_diff.py.
//
//   node scripts/presentation-film.mjs OUT_DIR [--base http://127.0.0.1:3271] [--prefix /lab] [--research] [--only a,b]
//
// Actions: [ms, "open"] | [ms, "close"] | [ms, "touch", x, y, "began"|"moved"|"ended"]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { film, hideDevOverlay, installVirtualClock } from "./virtual-clock.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const research = args.includes("--research") ? (args.splice(args.indexOf("--research"), 1), true) : false;
const base = flag("--base", "http://127.0.0.1:3271");
const prefix = flag("--prefix", research ? "" : "/lab");
const query = research ? "?nowarm=1" : "";
const only = flag("--only", null)?.split(",");
const [out] = args;
mkdirSync(out, { recursive: true });
const P = research ? "pres" : "glass-pres";

const ALERT = { kind: "alert", title: "Delete Item?", message: "This action can't be undone.", buttons: [{ title: "Delete", role: "destructive" }, { title: "Cancel", role: "cancel" }], backdrop: "aurora" };
const DIALOG = { kind: "dialog", title: "Choose an Option", titleVisibility: "visible", buttons: [{ title: "Save" }, { title: "Discard", role: "destructive" }], backdrop: "aurora", source: { x: 121, y: 600, w: 160, h: 44 } };
const POPOVER = { kind: "popover", backdrop: "aurora", lines: 2, source: { x: 121, y: 600, w: 160, h: 44 } };
const OPEN_SHOTS = [40, 90, 130, 170, 220, 300, 500];
const CLOSE_SHOTS = [10, 40, 80, 120, 200, 400];
const jobs = [];
for (const scheme of ["light", "dark"]) {
  const s = scheme[0];
  jobs.push({ name: `alert-open-${s}`, scene: { ...ALERT, scheme }, actions: [[0, "open"]], shots: OPEN_SHOTS });
  jobs.push({ name: `dialog-open-${s}`, scene: { ...DIALOG, scheme }, actions: [[0, "open"]], shots: [...OPEN_SHOTS, 260] });
  jobs.push({ name: `popover-open-${s}`, scene: { ...POPOVER, scheme }, actions: [[0, "open"]], shots: OPEN_SHOTS });
  jobs.push({ name: `alert-close-${s}`, scene: { ...ALERT, scheme, open: 1 }, actions: [[0, "close"]], shots: CLOSE_SHOTS });
  jobs.push({ name: `popover-close-${s}`, scene: { ...POPOVER, scheme, open: 1 }, actions: [[0, "close"]], shots: CLOSE_SHOTS });
  // A finger on the alert, dragged sideways and down off its middle: the lean, the light, the button under it.
  const lean = [[0, "touch", 201, 470, "began"]];
  for (let t = 16; t <= 320; t += 16) lean.push([t, "touch", 201 + (t / 320) * 150, 470 + (t / 320) * 120, "moved"]);
  lean.push([700, "touch", 351, 590, "ended"]);
  jobs.push({ name: `alert-lean-${s}`, scene: { ...ALERT, scheme, open: 1 }, actions: lean, shots: [60, 160, 320, 520, 690, 760, 900, 1200] });
}

const browser = await chromium.launch({ channel: "chrome", headless: false, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000", "--window-size=600,1000"] });
const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3 });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await installVirtualClock(page);
await hideDevOverlay(page);
await page.goto(`${base}${prefix}/presentation${query}`, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
const boxes = {};
for (const job of jobs.filter((j) => !only || only.includes(j.name))) {
  await page.evaluate((s) => window.__setPresentationScene(s), job.scene);
  if (job.scene.open) await page.waitForFunction((p) => document.querySelector(`.${p}-layer`)?.dataset.phase === "open", P, { timeout: 8000 });
  else await page.waitForTimeout(600);
  await page.waitForTimeout(400);
  const frames = await film(page, job, out, (kind) => window.__presentationOpen(kind === "open"));
  for (const frame of frames) boxes[frame] = [0, 0, 402, 874, 402];
  await page.waitForTimeout(300);
}
writeFileSync(join(out, "boxes.json"), JSON.stringify(boxes));
console.log(Object.keys(boxes).length, "frames", out, browser.version());
await browser.close();
