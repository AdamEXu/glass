// Frame rate and Graphite passes per frame for presentations: alerts, popovers and sheets opening and closing in a loop, a
// finger leaning on an alert, a finger dragging a sheet. One on-screen Chrome at the display's profile, CDP mouse input at
// ~120 Hz, the pages in turn for `--rounds`. Run it under the machine's perf lock.
//
//   node scripts/presentation-perf.mjs [--rounds 2] [--seconds 2.5] [--scheme light] [--only a,b] name=BASE_URL ...
//
// BASE_URL is the fixtures' root: http://localhost:3000 (research) or http://127.0.0.1:3271/lab.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(n) ? args.splice(args.indexOf(n), 2)[1] : d);
const rounds = Number(flag("--rounds", 2));
const seconds = Number(flag("--seconds", 2.5));
const scheme = flag("--scheme", "light");
const only = flag("--only", null)?.split(",");
const W = 402;
const H = 874;
const PORT = 9378;

const ALERT = { kind: "alert", title: "Delete Item?", message: "This action can't be undone.", buttons: [{ title: "Delete", role: "destructive" }, { title: "Cancel", role: "cancel" }], backdrop: "aurora", scheme };
const POPOVER = { kind: "popover", backdrop: "aurora", lines: 2, source: { x: 121, y: 600, w: 160, h: 44 }, scheme };
const SHEET = { backdrop: "aurora", detents: ["medium", "large"], content: "text", scheme };
const toggle = (hook, open, closed) => ({ cycle: [open, closed], hook });
const CASES = {
  "alert-open": { page: "presentation", scene: ALERT, ...toggle("__presentationOpen", 700, 500) },
  "popover-open": { page: "presentation", scene: POPOVER, ...toggle("__presentationOpen", 700, 500) },
  "sheet-open": { page: "sheet", scene: SHEET, ...toggle("__sheetOpen", 900, 600) },
  "alert-lean": { page: "presentation", scene: { ...ALERT, open: 1 }, at: [201, 470], swing: (t) => [201 + 140 * Math.sin(2 * Math.PI * 0.9 * t), 470 + 90 * Math.sin(2 * Math.PI * 1.3 * t)] },
  "sheet-drag": { page: "sheet", scene: { ...SHEET, open: 1 }, at: [201, 520], swing: (t) => [201 + 30 * Math.sin(2 * Math.PI * 1.1 * t), 520 - 70 * (1 - Math.cos(2 * Math.PI * 0.8 * t))] },
};

const profile = mkdtempSync(join(tmpdir(), "glass-controls-perf-"));
const proc = spawn(
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  [`--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`, "--no-first-run", "--no-default-browser-check", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--window-position=20,20", `--window-size=${W + 2},${H + 88}`, "about:blank"],
  { stdio: "ignore" },
);
process.on("exit", () => proc.kill());
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
for (let i = 0; i < 100 && !browser; i++) {
  try {
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  } catch {
    await wait(100);
  }
}
const context = browser.contexts()[0];
const page = context.pages()[0];
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const cdp = await context.newCDPSession(page);
await cdp.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: false });
const mouse = (type, x, y, extra = {}) => cdp.send("Input.dispatchMouseEvent", { type, x, y, ...extra });

async function open(base, c) {
  const query = new URLSearchParams({ scene: JSON.stringify(c.scene) });
  await page.goto(`${base}/${c.page}?${query}`, { waitUntil: "networkidle" });
  // Next's dev issue badge is a blur(48px) backdrop filter over the sheet's bottom edge: ~10 passes a frame on whichever side shows it.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.waitForFunction(() => [...document.querySelectorAll(".glass-effect:not(.glass-effect--member)")].every((el) => el.dataset.ready === "true"), null, { timeout: 60000 });
  if (c.scene.open && c.page === "sheet") await page.evaluate(() => window.__sheetOpen(true));
  await page.evaluate(() => {
    window.frames_ = [];
    const tick = (t) => {
      window.frames_.push(t);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await wait(1500);
  await page.waitForFunction(() => !document.querySelector('[class*="rehearsal"]') && !document.querySelector('[data-phase="rehearsing"]'), null, { timeout: 20000 });
  await wait(1500);
}

async function drag(c) {
  const cycling = !!c.cycle;
  if (!cycling) {
    const [x0, y0] = c.at;
    await mouse("mouseMoved", x0, y0);
    await wait(50);
    mouse("mousePressed", x0, y0, { button: "left", buttons: 1, clickCount: 1 });
  }
  const start = performance.now();
  const total = seconds + 1.4;
  let tracing = null;
  let t0 = 0;
  let next = 0;
  let shown = false;
  for (;;) {
    const t = (performance.now() - start) / 1000;
    if (t >= total) break;
    if (!tracing && t >= 0.4) {
      t0 = await page.evaluate(() => performance.now());
      tracing = new Promise((res) => cdp.once("Tracing.tracingComplete", res));
      await cdp.send("Tracing.start", { transferMode: "ReturnAsStream", traceConfig: { includedCategories: ["disabled-by-default-skia.gpu", "viz"] } });
    }
    if (cycling) {
      if (t * 1000 >= next) {
        shown = !shown;
        page.evaluate(([hook, on]) => window[hook](on), [c.hook, shown]);
        next += c.cycle[shown ? 0 : 1];
      }
    } else {
      const [x, y] = c.swing(t);
      mouse("mouseMoved", x, y, { button: "left", buttons: 1 });
    }
    await wait(8);
  }
  const t1 = await page.evaluate(() => performance.now());
  await cdp.send("Tracing.end");
  if (cycling) await page.evaluate((hook) => window[hook](false), c.hook);
  else {
    const [x, y] = c.swing(total);
    mouse("mouseReleased", x, y, { button: "left", clickCount: 1 });
  }
  const times = await page.evaluate(([a, b]) => window.frames_.filter((v) => v >= a && v <= b), [t0, t1]);
  const { stream } = await tracing;
  let text = "";
  for (;;) {
    const chunk = await cdp.send("IO.read", { handle: stream });
    text += chunk.data;
    if (chunk.eof) break;
  }
  const count = JSON.parse(text).traceEvents.filter((e) => e.ph === "X" && e.name.startsWith("bool skgpu::graphite::CommandBuffer::addRenderPass")).length;
  const gaps = times.slice(1).map((v, i) => v - times[i]).sort((a, b) => a - b);
  await wait(1200);
  return { rate: (times.length - 1) / ((times.at(-1) - times[0]) / 1000), passes: count / Math.max(1, times.length), p95: gaps[Math.floor(gaps.length * 0.95)] };
}

const targets = args.map((a) => [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)]);
const results = {};
for (let r = 0; r < rounds; r++) {
  for (const [name, c] of Object.entries(CASES)) {
    if (only && !only.includes(name)) continue;
    for (const [target, base] of targets) {
      await open(base, c);
      const result = await drag(c);
      ((results[`${name} ${target}`] ??= { rate: [], passes: [], p95: [] }), results[`${name} ${target}`]).rate.push(result.rate);
      results[`${name} ${target}`].passes.push(result.passes);
      results[`${name} ${target}`].p95.push(result.p95);
    }
  }
}
for (const [name, v] of Object.entries(results)) console.log(`${name.padEnd(22)} rAF ${v.rate.map((x) => x.toFixed(0)).join(" ")}  passes ${v.passes.map((x) => x.toFixed(1)).join(" ")}  p95 ${v.p95.map((x) => x.toFixed(1)).join(" ")} ms`);
console.log("load", loadavg()[0].toFixed(1), errors.length ? `errors: ${[...new Set(errors)].slice(0, 3).join(" | ")}` : "no page errors");
await browser.close().catch(() => {});
proc.kill();
await wait(400);
rmSync(profile, { recursive: true, force: true });
