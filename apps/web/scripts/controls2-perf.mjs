// Frame rate and Graphite passes per frame for the flat controls: a page of spinners left alone, and a stepper held down
// through its repeats (CDP mouse). One on-screen Chrome at the display's profile, the pages in turn for `--rounds`. Run it
// under the machine's perf lock.
//
//   node scripts/controls2-perf.mjs [--rounds 2] [--seconds 2.5] [--scheme light] name=BASE_URL ...
//
// BASE_URL is the fixtures' root: http://localhost:3000 (research) or http://127.0.0.1:3307/lab.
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

const R = (kind, title = "", k = {}) => ({ kind, title, ...k });
const scene = (rows) => ({ title: "Controls", container: "none", nav: 0, scheme, sections: [{ rows }] });
const SIZES = ["mini", "small", "regular", "large", "extraLarge"];
// Stepper "Quantity" is the first row: its plus side sits at (288.67 + 70.37, 82 + 16) in a 402-wide window.
const CASES = {
  spinners: { page: "controls", scene: scene([...SIZES.map((s) => R("spinner", "", { size: s })), R("spinner", "", { tint: "#FF2D55" }), R("spinner", "Loading"), R("spinner", "Large", { size: "large" })]) },
  stepper: { page: "controls", scene: scene([R("stepper", "Quantity: %d", { number: 500, max: 100000 }), R("bar", "Label", { number: 0.4, current: "40%" }), R("gauge", "Battery", { number: 0.7 })]), at: [359, 98] },
};

const profile = mkdtempSync(join(tmpdir(), "glass-controls2-perf-"));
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
  await page.waitForFunction(() => !document.querySelector('[class*="__rehearsal"]'), null, { timeout: 20000 });
  await wait(1500);
}

async function measure(c) {
  if (c.at) {
    await mouse("mouseMoved", ...c.at);
    await wait(50);
    mouse("mousePressed", ...c.at, { button: "left", buttons: 1, clickCount: 1 });
  }
  await wait(400);
  const t0 = await page.evaluate(() => performance.now());
  const tracing = new Promise((res) => cdp.once("Tracing.tracingComplete", res));
  await cdp.send("Tracing.start", { transferMode: "ReturnAsStream", traceConfig: { includedCategories: ["disabled-by-default-skia.gpu", "viz"] } });
  await wait(seconds * 1000);
  const t1 = await page.evaluate(() => performance.now());
  await cdp.send("Tracing.end");
  if (c.at) mouse("mouseReleased", ...c.at, { button: "left", clickCount: 1 });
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
  const steps = c.at ? await page.evaluate(() => (window.__controlsLog ?? []).filter(([, w]) => w.startsWith("value")).length) : 0;
  await wait(1200);
  return { rate: (times.length - 1) / ((times.at(-1) - times[0]) / 1000), passes: count / Math.max(1, times.length), p95: gaps[Math.floor(gaps.length * 0.95)], steps };
}

const targets = args.map((a) => [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)]);
const results = {};
for (let r = 0; r < rounds; r++) {
  for (const [name, c] of Object.entries(CASES)) {
    if (only && !only.includes(name)) continue;
    for (const [target, base] of targets) {
      await open(base, c);
      const result = await measure(c);
      ((results[`${name} ${target}`] ??= { rate: [], passes: [], p95: [] }), results[`${name} ${target}`]).rate.push(result.rate);
      results[`${name} ${target}`].passes.push(result.passes);
      results[`${name} ${target}`].p95.push(result.p95);
      (results[`${name} ${target}`].steps ??= []).push(result.steps);
    }
  }
}
for (const [name, v] of Object.entries(results)) console.log(`${name.padEnd(22)} rAF ${v.rate.map((x) => x.toFixed(0)).join(" ")}  passes ${v.passes.map((x) => x.toFixed(1)).join(" ")}  p95 ${v.p95.map((x) => x.toFixed(1)).join(" ")} ms  steps ${v.steps.join(" ")}`);
console.log("load", loadavg()[0].toFixed(1), errors.length ? `errors: ${[...new Set(errors)].slice(0, 3).join(" | ")}` : "no page errors");
await browser.close().catch(() => {});
proc.kill();
await wait(400);
rmSync(profile, { recursive: true, force: true });
