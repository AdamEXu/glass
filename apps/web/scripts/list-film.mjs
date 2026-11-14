// Frames of a list in motion on a virtual clock (timers, frames and Web Animations; see virtual-clock.mjs) in headed real
// Chrome on the display's own colour profile, for the research fixture and this lab alike: a held press on a link row and the
// push it makes, a release off the row, a swipe to the actions, a full swipe that deletes, edit mode in and out, a row
// deleted and one inserted. Two output directories compare with static_diff.py.
//
//   node scripts/list-film.mjs OUT_DIR [--base http://127.0.0.1:3311] [--prefix /lab] [--research] [--only a,b]
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { film, hideDevOverlay, installVirtualAnimations, installVirtualClock } from "./virtual-clock.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const research = args.includes("--research") ? (args.splice(args.indexOf("--research"), 1), true) : false;
const base = flag("--base", "http://127.0.0.1:3311");
const prefix = flag("--prefix", research ? "" : "/lab");
const query = research ? "?nowarm=1" : "";
const only = flag("--only", null)?.split(",");
const [out] = args;
mkdirSync(out, { recursive: true });

const FLAT = Array.from({ length: 20 }, (_, i) => ({ kind: i % 3 ? "link" : "text", title: `Row ${i + 1}` }));
const SWIPE = [{ title: "Delete", role: "destructive" }, { title: "Flag", tint: "#FF9500" }];
const move = (x0, y0, x1, y1, start, ms, hold = 0, step = 8) => {
  const t = [[start - 20, "touch", x0, y0, "began"]];
  for (let at = start; at <= start + ms; at += step) t.push([at, "touch", x0 + ((x1 - x0) * (at - start)) / ms, y0 + ((y1 - y0) * (at - start)) / ms, "moved"]);
  t.push([start + ms + hold, "touch", x1, y1, "ended"]);
  return t;
};
// Row 2 (a link) of the flat list on a phone, under the large title.
const ROW = 268;
const jobs = [];
for (const scheme of ["light", "dark"]) {
  const s = scheme[0];
  const flat = { title: "Title", rows: FLAT, scheme };
  jobs.push({ name: `list-press-${s}`, scene: flat, actions: [[0, "touch", 200, ROW, "began"], [420, "touch", 200, ROW, "ended"]], shots: [100, 200, 300, 440, 500, 560, 650, 800, 1200] });
  jobs.push({ name: `list-press-off-${s}`, scene: flat, actions: [[0, "touch", 200, ROW, "began"], [300, "touch", 200, ROW + 4, "moved"], [320, "touch", 200, ROW + 3, "moved"], [330, "touch", 80, ROW + 3, "moved"], [340, "touch", 30, ROW - 60, "moved"], [360, "touch", 30, ROW - 60, "ended"]], shots: [250, 350, 400, 450, 550, 750] });
  jobs.push({ name: `list-swipe-${s}`, scene: { ...flat, swipe: SWIPE }, actions: move(330, ROW, 140, ROW, 20, 240), shots: [80, 160, 240, 280, 320, 400, 520, 800] });
  jobs.push({ name: `list-full-swipe-${s}`, scene: { ...flat, swipe: SWIPE }, actions: move(370, ROW, 20, ROW, 20, 300), shots: [120, 240, 330, 360, 420, 520, 700, 1000] });
  jobs.push({ name: `list-edit-${s}`, scene: { title: "Title", edit: 0, delete: 1, move: 1, rows: FLAT.slice(0, 12), scheme }, actions: [[0, "control", "edit", 1], [900, "control", "edit", 0]], shots: [50, 100, 150, 200, 300, 450, 700, 950, 1050, 1150, 1500] });
  jobs.push({ name: `list-delete-${s}`, scene: { title: "Title", rows: FLAT.slice(0, 12), scheme }, actions: [[0, "control", "delete", 2], [800, "control", "insert", 1]], shots: [34, 84, 150, 250, 400, 650, 834, 884, 950, 1050, 1300] });
}

const browser = await chromium.launch({ channel: "chrome", headless: false, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000", "--window-size=600,1000"] });
const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3 });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await installVirtualClock(page);
await installVirtualAnimations(page);
await hideDevOverlay(page);
await page.addInitScript(() => {
  const capture = Element.prototype.setPointerCapture;
  Element.prototype.setPointerCapture = function (id) {
    try {
      capture.call(this, id);
    } catch {}
  };
});
await page.goto(`${base}${prefix}/list${query}`, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
const boxes = {};
for (const job of jobs.filter((j) => !only || only.includes(j.name))) {
  await page.evaluate((s) => window.__setListScene(s), job.scene);
  await page.waitForTimeout(500);
  await page.waitForFunction(() => [...document.querySelectorAll(".glass-effect:not(.glass-effect--member), .glass-container")].every((el) => el.dataset.ready !== "false"), null, { timeout: 20000 });
  await page.waitForTimeout(900);
  const frames = await film(page, job, out, (kind, args) => window.__listControl(args[0], args[1]));
  for (const frame of frames) boxes[frame] = [0, 0, 402, 874, 402];
  await page.waitForTimeout(300);
}
writeFileSync(`${out}/boxes.json`, JSON.stringify(boxes));
console.log(Object.keys(boxes).length, "frames", out, browser.version());
await browser.close();
