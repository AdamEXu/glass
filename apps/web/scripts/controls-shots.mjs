// Stills of the controls on a virtual clock in headed real Chrome (GPU, the display's own colour profile), the research
// repo's switch-shots method: each job is a scene, optional touches (dispatched as pointer events at their virtual times)
// and a shot time. The same jobs run against the research fixtures and this lab, so two output directories compare with
// static_diff.py. With no touches a job is a rest shot.
//
//   node scripts/controls-shots.mjs JOBS.json OUT_DIR [--base http://127.0.0.1:3241] [--prefix /lab] [--query ?nowarm=1] [--dsf 3] [--only a,b]
//
// JOBS: [{ "name", "page": "switch"|"slider"|"segmented"|"buttons", "scene": {...}, "touches": [[ms, x, y, phase], ...], "at": ms }]
// or { ..., "mouse": [x, y], "at": ms } to hold a real mouse down and shoot after `at` ms of real time.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const base = flag("--base", "http://127.0.0.1:3241");
const prefix = flag("--prefix", "/lab");
const query = flag("--query", "");
const dsf = Number(flag("--dsf", "3"));
const only = flag("--only", null)?.split(",");
const [jobsFile, out] = args;
mkdirSync(out, { recursive: true });
const jobs = JSON.parse(readFileSync(jobsFile, "utf8")).filter((j) => !only || only.includes(j.name));
const HOOKS = { switch: "__setSwitchScene", slider: "__setSliderScene", segmented: "__setSegmentedScene", buttons: "__setButtonScene" };
const ROOTS = ".glass-switch, .glass-slider, .glass-segmented:not(.glass-segmented__rehearsal), .glass-button, .glass-effect";

const browser = await chromium.launch({ channel: "chrome", headless: false, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000", "--window-size=600,1000"] });
const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: dsf });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.addInitScript(() => {
  const realNow = performance.now.bind(performance);
  const realRaf = window.requestAnimationFrame.bind(window);
  const realCaf = window.cancelAnimationFrame.bind(window);
  const realSet = window.setTimeout.bind(window);
  const vt = { on: false, now: 0, id: 1e6, raf: new Map(), realRaf, realSet };
  window.__vt = vt;
  performance.now = () => (vt.on ? vt.now : realNow());
  window.requestAnimationFrame = (cb) => {
    if (!vt.on) return realRaf(cb);
    const id = ++vt.id;
    vt.raf.set(id, cb);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    if (vt.raf.has(id)) vt.raf.delete(id);
    else if (vt.handedOver?.has(id)) realCaf(vt.handedOver.get(id));
    else realCaf(id);
  };
  const flush = () => new Promise((r) => realSet(r, 0));
  vt.enable = () => {
    vt.now = realNow();
    vt.on = true;
  };
  vt.disable = () => {
    vt.on = false;
    vt.handedOver = new Map([...vt.raf].map(([id, cb]) => [id, realRaf(cb)]));
    vt.raf.clear();
  };
  vt.frame = async () => {
    const callbacks = [...vt.raf.values()];
    vt.raf.clear();
    for (const cb of callbacks) cb(vt.now);
    await flush();
  };
  vt.touch = async ([, x, y, phase]) => {
    const type = phase === "began" ? "pointerdown" : phase === "moved" || phase === "stationary" ? "pointermove" : phase === "cancelled" ? "pointercancel" : "pointerup";
    if (phase === "began") vt.target = document.elementFromPoint(x, y);
    const event = new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: x, clientY: y, button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1 });
    Object.defineProperty(event, "timeStamp", { value: vt.now });
    vt.target.dispatchEvent(event);
    await flush();
  };
});

let current = null;
const boxes = {};
for (const job of jobs) {
  if (current !== job.page) {
    await page.goto(`${base}${prefix}/${job.page}${query}`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction((hook) => typeof window[hook] === "function", HOOKS[job.page]);
    current = job.page;
  }
  await page.evaluate(([hook, scene]) => window[hook](scene), [HOOKS[job.page], job.scene]);
  await page.waitForTimeout(job.settle ?? 450);
  await page.waitForFunction(() => [...document.querySelectorAll(".glass-effect:not(.glass-effect--member)")].every((el) => el.dataset.ready === "true"), null, { timeout: 30_000 });
  // The lab rehearses each control's touch once per page (the research side runs with ?nowarm=1): wait until none is running.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        let quiet = 0;
        const check = () => {
          quiet = document.querySelector('[class*="__rehearsal"]') ? 0 : quiet + 100;
          if (quiet >= 1200) resolve();
          else setTimeout(check, 100);
        };
        check();
      }),
  );
  if (job.mouse) {
    // Real input in real time, for what runs on CSS transitions: hold the mouse down at [x, y], shoot after `at` ms.
    const [x, y] = job.mouse;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(job.at);
  } else if (job.touches) {
    await page.evaluate(
      async ({ touches, at }) => {
        const vt = window.__vt;
        vt.enable();
        const t0 = vt.now;
        let i = 0;
        for (let t = 0; t <= at; t += 4) {
          vt.now = t0 + t;
          while (i < touches.length && touches[i][0] <= t) await vt.touch(touches[i++]);
          await vt.frame();
        }
      },
      { touches: job.touches, at: job.at },
    );
    await page.evaluate(() => new Promise((r) => window.__vt.realRaf(() => window.__vt.realRaf(() => window.__vt.realRaf(r)))));
    await page.waitForTimeout(job.gpu ?? 150);
  }
  await page.screenshot({ path: join(out, `${job.name}.png`) });
  boxes[job.name] = await page.evaluate((roots) => {
    const rects = [...document.querySelectorAll(roots)].map((el) => el.getBoundingClientRect());
    const pad = 30;
    if (!rects.length) return [0, 0, innerWidth, innerHeight, innerWidth];
    return [
      Math.max(0, Math.min(...rects.map((r) => r.left)) - pad),
      Math.max(0, Math.min(...rects.map((r) => r.top)) - pad),
      Math.min(innerWidth, Math.max(...rects.map((r) => r.right)) + pad),
      Math.min(innerHeight, Math.max(...rects.map((r) => r.bottom)) + pad),
      innerWidth,
    ];
  }, ROOTS);
  if (job.mouse) {
    await page.mouse.up();
    await page.waitForTimeout(600);
  }
  if (job.touches) await page.evaluate(() => window.__vt.disable());
  if (job.log) console.log(job.name, JSON.stringify(await page.evaluate((name) => window[name]?.splice(0), job.log)));
}
writeFileSync(join(out, "boxes.json"), JSON.stringify(boxes));
console.log(jobs.length, "shots", out, "real Chrome, display profile", `dsf ${dsf}`, browser.version());
await browser.close();
