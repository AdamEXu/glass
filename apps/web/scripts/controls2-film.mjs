// Stepper presses and holds on a virtual clock (performance.now, requestAnimationFrame and setTimeout), and an animated
// gauge value change held at fixed times, in headed real Chrome on the display's own colour profile, for the research
// controls fixture (/controls) and this lab (/lab/controls). Frames compare with static_diff.py; log.json holds each
// job's value log, in ms from touch-down.
//
//   node scripts/controls2-film.mjs OUT_DIR [--base http://127.0.0.1:3307] [--prefix /lab] [--only a,b]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { film, hideDevOverlay, installVirtualClock } from "./virtual-clock.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const base = flag("--base", "http://127.0.0.1:3307");
const prefix = flag("--prefix", "/lab");
const only = flag("--only", null)?.split(",");
const [out] = args;
mkdirSync(out, { recursive: true });

const R = (kind, title = "", k = {}) => ({ kind, title, ...k });
const STEPPERS = [R("stepper", "Quantity: %d", { id: "q", number: 500, max: 1000 }), R("stepper", "Min %d", { id: "m", number: 3 }), R("stepper", "Max %d", { id: "x", number: 8 }), R("stepper", "Manual %d", { id: "n", number: 3, manual: 1 })];
// Touches are given at a capsule's minus or plus side ("q-", "x+"), or with an offset in pt from that point.
const STEPPER_JOBS = [
  { name: "tap-plus", touches: [[0, "q+", "began"], [110, "q+", "ended"]], shots: [8, 100, 140, 400] },
  { name: "tap-minus-manual", touches: [[0, "n-", "began"], [90, "n-", "ended"]], shots: [8, 120] },
  { name: "hold-plus", touches: [[0, "q+", "began"], [5000, "q+", "ended"]], shots: [20, 500, 520, 1020, 2600, 3200, 4100, 4990, 5040] },
  { name: "hold-minus-to-end", touches: [[0, "m-", "began"], [2400, "m-", "ended"]], shots: [100, 1100, 1530, 2000, 2440] },
  { name: "hold-plus-to-end", touches: [[0, "x+", "began"], [1700, "x+", "ended"]], shots: [100, 1020, 1300, 1720] },
  { name: "drag-off-and-back", touches: [[0, "q+", "began"], [200, "q+", "moved", 0, 40], [400, "q+", "moved", 0, 60], [1400, "q+", "moved", 0, 2], [2200, "q+", "ended", 0, 2]], shots: [100, 300, 1200, 1500, 2300] },
  { name: "slide-across", touches: [[0, "q-", "began"], [150, "q-", "moved", 30, 0], [300, "q+", "moved"], [450, "q+", "ended"]], shots: [100, 200, 350, 500] },
  { name: "release-off", touches: [[0, "q+", "began"], [150, "q+", "moved", 0, 80], [300, "q+", "ended", 0, 80]], shots: [100, 200, 350] },
];
const GAUGES = [R("gauge", "Battery", { number: 0.7 }), R("gauge", "Grad", { number: 0.7, gradient: ["#FF2D55", "#34C759"] }), R("gauge", "Range", { number: 0.7, current: "70%", minLabel: "0", maxLabel: "1" }), R("bar", "Label", { number: 0.4, current: "40%" }), R("gauge", "aL", { number: 0.7, style: "accessoryLinear" }), R("gauge", "aCC", { number: 0.7, style: "accessoryCircularCapacity", current: "70" })];
const GAUGE_SHOTS = [0, 50, 100, 150, 200, 300, 450, 700, 1000, 1200];

const browser = await chromium.launch({ channel: "chrome", headless: false, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000", "--window-size=600,1000"] });
const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3 });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await installVirtualClock(page);
await hideDevOverlay(page);
await page.goto(`${base}${prefix}/controls`, { waitUntil: "networkidle" });
await page.waitForFunction(() => typeof window.__setControlsScene === "function");
const setScene = async (scheme, rows) => {
  await page.evaluate((s) => window.__setControlsScene(s), { title: "Controls", container: "none", nav: 0, scheme, device: "phone", sections: [{ rows }] });
  await page.waitForTimeout(500);
  await page.evaluate(() => document.fonts.ready);
};
const logs = {};
const boxes = {};
for (const scheme of ["light", "dark"]) {
  for (const job of STEPPER_JOBS) {
    const name = `${job.name}-${scheme[0]}`;
    if (only && !only.some((o) => name.includes(o))) continue;
    await setScene(scheme, STEPPERS);
    const capsules = await page.evaluate(() => [...document.querySelectorAll(".glass-stepper__capsule")].map((el) => { const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
    const ids = STEPPERS.map((r) => r.id);
    const at = (spot, dx = 0, dy = 0) => {
      const [x, y, w, h] = capsules[ids.indexOf(spot.slice(0, -1))];
      return [x + (spot.endsWith("+") ? w * 0.75 : w * 0.25) + dx, y + h / 2 + dy];
    };
    const actions = job.touches.map(([ms, spot, phase, dx, dy]) => [ms, "touch", ...at(spot, dx, dy), phase]);
    await page.evaluate(() => {
      window.__controlsLog = [];
      window.__downAt = null;
      window.addEventListener("pointerdown", () => (window.__downAt ??= performance.now()), { capture: true, once: true });
    });
    const frames = await film(page, { name, actions, shots: job.shots }, out, () => {});
    for (const frame of frames) boxes[frame] = [0, 0, 402, 874, 402];
    logs[name] = await page.evaluate(() => window.__controlsLog.splice(0).map(([t, what]) => [Math.round(t - window.__downAt), what]));
  }
  // A link's press runs on CSS transitions in real time: held 300 ms (fully dimmed) and 700 ms after release (back).
  const linkName = `link-held-${scheme[0]}`;
  if (!only || only.some((o) => linkName.includes(o))) {
    await setScene(scheme, [R("link", "Link", { id: "a" }), R("link", "Icon", { id: "b", icon: "star" }), R("link", "Tint", { id: "c", tint: "#FF2D55" })]);
    for (const [i, el] of (await page.$$(".glass-link")).entries()) {
      const box = await el.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(out, `${linkName}${i}-held.png`) });
      await page.mouse.up();
      await page.waitForTimeout(700);
      await page.screenshot({ path: join(out, `${linkName}${i}-back.png`) });
      boxes[`${linkName}${i}-held`] = boxes[`${linkName}${i}-back`] = [0, 0, 402, 874, 402];
    }
    logs[linkName] = await page.evaluate(() => (window.__controlsLog ?? []).splice(0).map(([, what]) => what));
  }
  const name = `gauge-value-${scheme[0]}`;
  if (only && !only.some((o) => name.includes(o))) continue;
  await setScene(scheme, GAUGES);
  await page.evaluate(() => window.__controlsControl("value", 20));
  await page.waitForTimeout(100);
  for (const t of GAUGE_SHOTS) {
    for (const time of [t + 37, t]) {
      await page.evaluate((time) => {
        for (const a of document.getAnimations()) {
          if (a.animationName) continue;
          a.pause();
          a.currentTime = time;
        }
      }, time);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    }
    await page.waitForTimeout(120);
    await page.screenshot({ path: join(out, `${name}-${t}.png`) });
    boxes[`${name}-${t}`] = [0, 0, 402, 874, 402];
  }
  logs[name] = await page.evaluate(() => document.getAnimations().filter((a) => !a.animationName).length);
}
writeFileSync(join(out, "boxes.json"), JSON.stringify(boxes));
writeFileSync(join(out, "log.json"), JSON.stringify(logs, null, 1));
console.log(Object.keys(boxes).length, "frames", out, browser.version());
await browser.close();
