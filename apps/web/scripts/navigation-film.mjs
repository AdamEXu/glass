// Frames of the navigation stack in motion on a virtual clock (see virtual-clock.mjs) in headed real Chrome on the display's own
// colour profile, for the research fixture and this lab alike: push, pop, swipe back (completed and cancelled), and the large
// title handing over to the inline one as the page scrolls and back. Two output directories compare with static_diff.py.
//
//   node scripts/navigation-film.mjs OUT_DIR [--base http://127.0.0.1:3311] [--prefix /lab] [--research] [--only a,b]
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { film, hideDevOverlay, installVirtualClock } from "./virtual-clock.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const research = args.includes("--research") ? (args.splice(args.indexOf("--research"), 1), true) : false;
const base = flag("--base", "http://127.0.0.1:3311");
const prefix = flag("--prefix", research ? "" : "/lab");
const query = research ? "?nowarm=1" : "";
const only = flag("--only", null)?.split(",");
const [out] = args;
mkdirSync(out, { recursive: true });

const B = (placement, icon, title) => ({ kind: "button", placement, icon, title });
const pages = (scheme) => ({
  scheme,
  pages: [
    { title: "Title", mode: "large", content: "rows", items: [B("topBarLeading", "star", "Star"), B("topBarTrailing", "plus", "Add"), B("topBarTrailing", "share", "Share")] },
    { title: "Detail", mode: "inline", content: "rows", items: [B("topBarTrailing", "plus", "Add")] },
  ],
});
const drag = (x0, x1, y, start, ms, hold = 0, step = 8) => {
  const t = [[start - 20, "touch", x0, y, "began"]];
  for (let at = start; at <= start + ms; at += step) t.push([at, "touch", x0 + ((x1 - x0) * (at - start)) / ms, y, "moved"]);
  t.push([start + ms + hold, "touch", x1, y, "ended"]);
  return t;
};
const jobs = [];
for (const scheme of ["light", "dark"]) {
  const s = scheme[0];
  const scene = pages(scheme);
  jobs.push({ name: `nav-push-${s}`, scene, actions: [[0, "path", 1]], shots: [17, 50, 84, 117, 150, 200, 267, 350, 500, 800] });
  jobs.push({ name: `nav-pop-${s}`, scene: { ...scene, path: 1 }, actions: [[0, "path", 0]], shots: [17, 50, 84, 117, 150, 200, 267, 350, 500, 800] });
  jobs.push({ name: `nav-swipe-${s}`, scene: { ...scene, path: 1 }, actions: drag(4, 322, 500, 40, 600), shots: [100, 250, 400, 600, 680, 760, 900, 1200] });
  jobs.push({ name: `nav-swipe-cancel-${s}`, scene: { ...scene, path: 1 }, actions: drag(4, 120, 500, 40, 400, 100), shots: [200, 440, 560, 640, 760, 1000] });
  jobs.push({ name: `nav-collapse-${s}`, scene, actions: [[0, "scroll", 140], [700, "scroll", 0]], shots: [17, 50, 84, 117, 151, 216, 350, 600, 717, 750, 800, 900, 1300] });
}

const browser = await chromium.launch({ channel: "chrome", headless: false, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000", "--window-size=600,1000"] });
const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3 });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await installVirtualClock(page);
await hideDevOverlay(page);
// Synthetic pointers have no active pointer to capture: both sides capture nothing and keep their events on the touched element.
await page.addInitScript(() => {
  const capture = Element.prototype.setPointerCapture;
  Element.prototype.setPointerCapture = function (id) {
    try {
      capture.call(this, id);
    } catch {}
  };
});
await page.goto(`${base}${prefix}/navigation${query}`, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
const boxes = {};
for (const job of jobs.filter((j) => !only || only.includes(j.name))) {
  await page.evaluate((s) => window.__setNavigationScene(s), job.scene);
  await page.waitForTimeout(500);
  await page.waitForFunction(() => [...document.querySelectorAll(".glass-effect:not(.glass-effect--member), .glass-container")].every((el) => el.dataset.ready !== "false"), null, { timeout: 20000 });
  await page.waitForTimeout(900);
  const frames = await film(page, job, out, (kind, args) => {
    if (kind === "path") return window.__setNavigationPath(args[0]);
    for (const s of document.querySelectorAll(".nav-page__scroller, .glass-nav-page__scroller")) {
      s.scrollTop = args[0];
      s.dispatchEvent(new Event("scroll"));
    }
  });
  for (const frame of frames) boxes[frame] = [0, 0, 402, 874, 402];
  await page.waitForTimeout(300);
}
writeFileSync(`${out}/boxes.json`, JSON.stringify(boxes));
console.log(Object.keys(boxes).length, "frames", out, browser.version());
await browser.close();
