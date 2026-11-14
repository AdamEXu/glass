// Frame rate and Graphite passes per frame for the pickers: a wheel flung again and again, the date pop-up opening and
// closing, the colour sheet opening and closing (research's is over budget there: matched, not fixed). One on-screen Chrome
// at the display's profile, CDP mouse input, the pages in turn for `--rounds`. Run it under the machine's perf lock.
//
//   node scripts/pickers-perf.mjs [--rounds 2] [--seconds 2.5] [--scheme light] [--only a,b] name=BASE_URL ...
//
// BASE_URL is the fixtures' root: http://localhost:3000 (research) or http://127.0.0.1:3343/lab.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { SCENES } from "./pickers-cases.mjs";

const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(n) ? args.splice(args.indexOf(n), 2)[1] : d);
const rounds = Number(flag("--rounds", 2));
const seconds = Number(flag("--seconds", 2.5));
const scheme = flag("--scheme", "light");
const only = flag("--only", null)?.split(",");
const W = 402;
const H = 874;
const PORT = 9379;

const scene = (name) => ({ ...SCENES[name], device: "phone", scheme });
/** Each case: a schedule of [ms from the cycle's start, action] repeated every `period` ms. */
const fling = [[0, ["press", 263, 380]], ...Array.from({ length: 12 }, (_, i) => [8 * (i + 1), ["move", 263, 380 - (160 * (i + 1)) / 12]]), [104, ["release", 263, 220]]];
const CASES = {
  "wheel-fling": { scene: scene("wheels"), period: 900, steps: fling },
  "popup-open": { scene: scene("compact"), period: 1200, steps: [[0, ["click", 212, 200]], [700, ["click", 200, 780]]] },
  "sheet-open": { scene: scene("color"), period: 2000, steps: [[0, ["click", 352, 197]], [1200, ["click", 200, 60]]] },
};

const profile = mkdtempSync(join(tmpdir(), "glass-pickers-perf-"));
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
  await page.goto(`${base}/pickers?${base.includes("/lab") ? "" : "nowarm=1&"}${query}`, { waitUntil: "networkidle" });
  // Next's dev issue badge is a blur(48px) backdrop filter over the sheet's bottom edge: ~10 passes a frame on whichever side shows it.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.waitForFunction(() => [...document.querySelectorAll(".glass-effect:not(.glass-effect--member)")].every((el) => el.dataset.ready === "true"), null, { timeout: 60000 });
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

async function run(c) {
  const start = performance.now();
  const total = seconds + 1.4;
  let tracing = null;
  let t0 = 0;
  let cycle = 0;
  let k = 0;
  const act = ([kind, x, y]) => {
    if (kind === "press" || kind === "click") {
      mouse("mouseMoved", x, y);
      mouse("mousePressed", x, y, { button: "left", buttons: 1, clickCount: 1 });
      if (kind === "click") mouse("mouseReleased", x, y, { button: "left", clickCount: 1 });
    } else if (kind === "move") mouse("mouseMoved", x, y, { button: "left", buttons: 1 });
    else mouse("mouseReleased", x, y, { button: "left", clickCount: 1 });
  };
  for (;;) {
    const ms = performance.now() - start;
    if (ms / 1000 >= total) break;
    if (!tracing && ms >= 400) {
      t0 = await page.evaluate(() => performance.now());
      tracing = new Promise((res) => cdp.once("Tracing.tracingComplete", res));
      await cdp.send("Tracing.start", { transferMode: "ReturnAsStream", traceConfig: { includedCategories: ["disabled-by-default-skia.gpu", "viz"] } });
    }
    while (k < c.steps.length && cycle * c.period + c.steps[k][0] <= ms) act(c.steps[k++][1]);
    if (k === c.steps.length && ms >= (cycle + 1) * c.period) {
      cycle++;
      k = 0;
    }
    await wait(4);
  }
  const t1 = await page.evaluate(() => performance.now());
  await cdp.send("Tracing.end");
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
      const result = await run(c);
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
