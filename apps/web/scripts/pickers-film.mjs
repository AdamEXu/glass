// Frames of the pickers in motion on a virtual clock (performance.now, requestAnimationFrame and setTimeout), in headed real
// Chrome on the display's own colour profile, for the research fixture and this lab alike; compare the two directories
// with static_diff.py. Wheel flings at three speeds, a tap on a row, a rubber band past an end; calendar paging (a slow
// swipe, a flick, an arrow); the date pop-up's open, close and pill-to-pill morph; the colour sheet's open.
//
//   node scripts/pickers-film.mjs OUT_DIR [--base http://127.0.0.1:3343] [--prefix /lab] [--research] [--only a,b] [--dark]
//
// Actions: [ms, "touch", x, y, "began"|"moved"|"ended"] | [ms, "click", x, y] (a press, lift and click on what's there)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { SCENES, selectors, settled } from "./pickers-cases.mjs";
import { film, hideDevOverlay, installVirtualClock } from "./virtual-clock.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const research = args.includes("--research") ? (args.splice(args.indexOf("--research"), 1), true) : false;
const dark = args.includes("--dark") ? (args.splice(args.indexOf("--dark"), 1), true) : false;
const base = flag("--base", "http://127.0.0.1:3343");
const prefix = flag("--prefix", research ? "" : "/lab");
const query = research ? "?nowarm=1" : "";
const only = flag("--only", null)?.split(",");
const [out] = args;
mkdirSync(out, { recursive: true });
const SEL = selectors(research);

/** A finger from (x0, y0) to (x1, y1) over `ms`, an event every 8 ms, lifted at the end (or `hold` ms later). */
const drag = (t0, x0, y0, x1, y1, ms, hold = 0) => {
  const out = [[t0, "touch", x0, y0, "began"]];
  for (let t = 8; t <= ms; t += 8) {
    const u = t / ms;
    out.push([t0 + t, "touch", x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, "moved"]);
  }
  out.push([t0 + ms + hold, "touch", x1, y1, "ended"]);
  return out;
};

// The "Both" wheel's minute column and its AM/PM column on a phone, the calendar's grid and next arrow, the first row's pills, the first well.
const MINUTE = [263, 316];
const PERIOD = [318, 316];
const jobs = [
  { name: "wheel-fling-fast", scene: "wheels", actions: drag(0, ...MINUTE, MINUTE[0], MINUTE[1] - 160, 96), shots: [60, 120, 200, 300, 450, 650, 900, 1300, 1800, 2600] },
  { name: "wheel-fling-mid", scene: "wheels", actions: drag(0, MINUTE[0], MINUTE[1] + 60, MINUTE[0], MINUTE[1] - 100, 240), shots: [120, 260, 340, 450, 650, 900, 1300, 2000] },
  { name: "wheel-fling-slow", scene: "wheels", actions: drag(0, MINUTE[0], MINUTE[1] + 40, MINUTE[0], MINUTE[1] - 40, 700, 40), shots: [200, 500, 760, 820, 900, 1100, 1500] },
  { name: "wheel-tap-row", scene: "wheels", actions: [[0, "touch", MINUTE[0], MINUTE[1] + 64, "began"], [70, "touch", MINUTE[0], MINUTE[1] + 64, "ended"]], shots: [100, 140, 200, 260, 330, 420, 500] },
  { name: "wheel-rubber", scene: "wheels", actions: drag(0, PERIOD[0], PERIOD[1], PERIOD[0], PERIOD[1] - 150, 400, 100), shots: [150, 300, 450, 520, 560, 620, 700, 850, 1100] },
  { name: "page-swipe-slow", scene: "graphical", actions: drag(0, 300, 420, 120, 420, 700, 120), shots: [200, 500, 700, 830, 870, 920, 1000, 1150, 1400] },
  { name: "page-flick", scene: "graphical", actions: drag(0, 320, 420, 170, 420, 96), shots: [48, 96, 130, 160, 200, 260, 340, 500, 800] },
  { name: "page-arrow", scene: "graphical", actions: [[0, "click", 350, 240]], shots: [40, 80, 130, 180, 240, 300, 380, 500] },
  { name: "popup-open", scene: "compact", actions: [[0, "click", 212, 200]], shots: [40, 70, 100, 140, 180, 240, 320, 450, 700] },
  { name: "popup-close", scene: "compact", setup: [212, 200], actions: [[0, "touch", 200, 780, "began"], [60, "touch", 200, 780, "ended"]], shots: [60, 90, 120, 160, 200, 260, 340, 500] },
  { name: "popup-morph", scene: "compact", setup: [212, 200], actions: [[0, "click", 322, 200]], shots: [30, 60, 100, 150, 200, 280, 400, 600] },
  { name: "sheet-open", scene: "color", actions: [[0, "click", 352, 197]], shots: [40, 80, 120, 180, 240, 320, 420, 600, 900] },
];

const browser = await chromium.launch({ channel: "chrome", headless: false, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000", "--window-size=600,1000"] });
const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3 });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await installVirtualClock(page);
await hideDevOverlay(page);
await page.goto(`${base}${prefix}/pickers${query}`, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
const boxes = {};
const act = async (kind, [x, y]) => {
  if (kind !== "click") return;
  const vt = window.__vt;
  await vt.touch(x, y, "began");
  await vt.touch(x, y, "ended");
  vt.target?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: x, clientY: y, detail: 1 }));
};
for (const job of jobs.filter((j) => !only || only.includes(j.name))) {
  await page.evaluate((s) => window.__setPickersScene(s), { ...SCENES[job.scene], device: "phone", scheme: dark ? "dark" : "light" });
  await page.waitForTimeout(700);
  await settled(page, SEL.layer);
  if (job.setup) {
    await page.mouse.click(job.setup[0], job.setup[1], { delay: 60 });
    await page.waitForTimeout(900);
    await settled(page, SEL.layer);
  }
  await page.waitForTimeout(300);
  const name = `${job.name}${dark ? "-dark" : ""}`;
  const frames = await film(page, { ...job, name }, out, act);
  for (const frame of frames) boxes[frame] = [0, 0, 402, 874, 402];
  await page.waitForTimeout(300);
}
writeFileSync(join(out, "boxes.json"), JSON.stringify(boxes));
console.log(Object.keys(boxes).length, "frames", out, browser.version());
await browser.close();
