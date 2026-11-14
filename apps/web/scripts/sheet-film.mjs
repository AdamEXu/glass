// Frames of a sheet in motion on a virtual clock (see virtual-clock.mjs) in headed real Chrome on the display's own colour
// profile, for the research fixture and this lab alike: presenting, a drag up through the glass-to-opaque change, a fling
// that dismisses, a grabber tap, a drag down from large. Two output directories compare with static_diff.py.
//
//   node scripts/sheet-film.mjs OUT_DIR [--base http://127.0.0.1:3271] [--prefix /lab] [--research] [--only a,b] [--content text|nav]
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { film, hideDevOverlay, installVirtualClock } from "./virtual-clock.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const research = args.includes("--research") ? (args.splice(args.indexOf("--research"), 1), true) : false;
const base = flag("--base", "http://127.0.0.1:3271");
const prefix = flag("--prefix", research ? "" : "/lab");
const query = research ? "?nowarm=1" : "";
const only = flag("--only", null)?.split(",");
const content = flag("--content", "text");
const [out] = args;
mkdirSync(out, { recursive: true });
const P = research ? "" : "glass-";

const drag = (x, y0, y1, start, ms, hold = 0, step = 8) => {
  const t = [[0, "touch", x, y0, "began"]];
  for (let at = start; at <= start + ms; at += step) t.push([at, "touch", x, y0 + ((y1 - y0) * (at - start)) / ms, "moved"]);
  t.push([start + ms + hold, "touch", x, y1, "ended"]);
  return t;
};
const SHEET = { backdrop: "aurora", detents: ["medium", "large"], content };
// Medium's top on a phone: 874 - 8 - 469.67 x 386/402.
const MEDIUM_TOP = 415;
const jobs = [];
for (const scheme of ["light", "dark"]) {
  const s = scheme[0];
  jobs.push({ name: `sheet-present-${s}`, scene: { ...SHEET, scheme }, actions: [[0, "open"]], shots: [100, 160, 220, 280, 360, 520, 800] });
  jobs.push({ name: `sheet-dismiss-${s}`, scene: { ...SHEET, scheme, open: 1 }, actions: [[0, "close"]], shots: [30, 80, 140, 220, 400] });
  jobs.push({ name: `sheet-drag-up-${s}`, scene: { ...SHEET, scheme, open: 1 }, actions: drag(201, MEDIUM_TOP + 60, 140, 40, 360, 200), shots: [60, 160, 260, 330, 400, 520, 640, 700, 800, 1000, 1300] });
  jobs.push({ name: `sheet-fling-${s}`, scene: { ...SHEET, scheme, open: 1 }, actions: drag(201, MEDIUM_TOP + 60, MEDIUM_TOP + 260, 20, 60, 0, 6), shots: [40, 70, 100, 150, 220, 320, 500] });
  jobs.push({ name: `sheet-grabber-${s}`, scene: { ...SHEET, scheme, open: 1 }, actions: [[0, "touch", 201, MEDIUM_TOP + 8, "began"], [90, "touch", 201, MEDIUM_TOP + 8, "ended"]], shots: [60, 140, 220, 300, 420, 700] });
  jobs.push({ name: `sheet-large-down-${s}`, scene: { ...SHEET, scheme, open: 1, selected: 1 }, actions: drag(201, 200, 560, 30, 320, 150), shots: [100, 200, 280, 360, 450, 520, 600, 760, 1000] });
}

const browser = await chromium.launch({ channel: "chrome", headless: false, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000", "--window-size=600,1000"] });
const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3 });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await installVirtualClock(page);
await hideDevOverlay(page);
await page.goto(`${base}${prefix}/sheet${query}`, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
const boxes = {};
for (const job of jobs.filter((j) => !only || only.includes(j.name))) {
  await page.evaluate((s) => window.__setSheetScene(s), job.scene);
  if (job.scene.open) await page.waitForFunction((p) => document.querySelector(`.${p}pres-layer[data-kind=sheet]`)?.dataset.phase === "open", P, { timeout: 8000 });
  await page.waitForTimeout(700);
  const frames = await film(page, job, out, (kind) => window.__sheetOpen(kind === "open"));
  for (const frame of frames) boxes[frame] = [0, 0, 402, 874, 402];
  await page.waitForTimeout(300);
}
writeFileSync(`${out}/boxes.json`, JSON.stringify(boxes));
console.log(Object.keys(boxes).length, "frames", out, browser.version());
await browser.close();
