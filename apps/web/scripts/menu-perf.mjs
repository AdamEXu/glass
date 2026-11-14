// Frame rate and Graphite passes per frame for a menu: its open (a tap on the source, the ~400 ms morph after set-off),
// its close (a tap outside), and a finger dragging over the open panel (highlight, lean, light). One on-screen Chrome at
// the display's profile, CDP mouse input, the targets in turn for `--rounds`; rAF is read on runs without tracing, passes
// on traced runs. Run it under the machine's perf lock.
//
//   node scripts/menu-perf.mjs [--rounds 2] [--scheme light] name=BASE_URL ...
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
const scheme = flag("--scheme", "light");
const W = 402;
const H = 874;
const PORT = 9378;
const SCENE = { kind: "menu", scheme, backdrop: "aurora", source: { x: 121, y: 400, w: 160, h: 44, title: "Show" }, items: [{ title: "Copy", icon: "copy" }, { title: "Share", icon: "share" }, { title: "Favorite", icon: "heart" }] };

const profile = mkdtempSync(join(tmpdir(), "glass-menu-perf-"));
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
const tap = async (x, y) => {
  await mouse("mouseMoved", x, y);
  await mouse("mousePressed", x, y, { button: "left", buttons: 1, clickCount: 1 });
  await wait(60);
  await mouse("mouseReleased", x, y, { button: "left", clickCount: 1 });
};
const phase = () => page.evaluate(() => document.querySelector(".menu-layer, .glass-menu-layer")?.dataset.phase);

async function open(base) {
  await page.goto(`${base}/menu?${new URLSearchParams({ scene: JSON.stringify(SCENE) })}`, { waitUntil: "networkidle" });
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.waitForFunction(() => [...document.querySelectorAll(".glass-effect")].every((el) => el.dataset.ready === "true"), null, { timeout: 60000 });
  await page.evaluate(() => {
    window.frames_ = [];
    const tick = (t) => {
      window.frames_.push(t);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  // Until its rehearsal has run and the page has been quiet a while.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        let calm = 0;
        const check = () => {
          calm = document.querySelector('[data-phase="rehearsing"]') ? 0 : calm + 100;
          if (calm >= 2500) resolve();
          else setTimeout(check, 100);
        };
        check();
      }),
  );
}

async function trace(run) {
  const done = new Promise((res) => cdp.once("Tracing.tracingComplete", res));
  await cdp.send("Tracing.start", { transferMode: "ReturnAsStream", traceConfig: { includedCategories: ["disabled-by-default-skia.gpu", "viz"] } });
  const span = await run();
  await cdp.send("Tracing.end");
  const { stream } = await done;
  let text = "";
  for (;;) {
    const chunk = await cdp.send("IO.read", { handle: stream });
    text += chunk.data;
    if (chunk.eof) break;
  }
  const count = JSON.parse(text).traceEvents.filter((e) => e.ph === "X" && e.name.startsWith("bool skgpu::graphite::CommandBuffer::addRenderPass")).length;
  const frames = await page.evaluate(([a, b]) => window.frames_.filter((v) => v >= a && v <= b).length, span);
  return count / Math.max(1, frames);
}

const rateOf = (span) =>
  page.evaluate(([a, b]) => {
    const t = window.frames_.filter((v) => v >= a && v <= b);
    return (t.length - 1) / ((t.at(-1) - t[0]) / 1000);
  }, span);

const source = () => page.evaluate(() => {
  const r = document.querySelector("[data-source] [data-menu-source]").getBoundingClientRect();
  return [r.x + r.width / 2, r.y + r.height / 2];
});

/** Taps the source and returns the span of the morph: from set-off (~270 ms) for 400 ms. */
async function openMenu() {
  const [x, y] = await source();
  const t = await page.evaluate(() => performance.now());
  await tap(x, y);
  await page.waitForFunction(() => document.querySelector(".menu-layer, .glass-menu-layer")?.dataset.phase === "open", null, { timeout: 5000 });
  await wait(300);
  return [t + 290, t + 690];
}

async function closeMenu() {
  const t = await page.evaluate(() => performance.now());
  await tap(30, 120);
  await page.waitForFunction(() => document.querySelector(".menu-layer, .glass-menu-layer")?.dataset.phase === "closed", null, { timeout: 5000 });
  await wait(300);
  return [t + 90, t + 380];
}

async function drag() {
  const box = await page.evaluate(() => {
    const r = document.querySelector('[data-menu-level="0"]').getBoundingClientRect();
    return [r.x, r.y, r.width, r.height];
  });
  const cx = box[0] + box[2] / 2;
  const cy = box[1] + box[3] / 2;
  await mouse("mouseMoved", cx, cy);
  mouse("mousePressed", cx, cy, { button: "left", buttons: 1, clickCount: 1 });
  await wait(200);
  const a = await page.evaluate(() => performance.now());
  const start = performance.now();
  for (;;) {
    const t = (performance.now() - start) / 1000;
    if (t > 2) break;
    mouse("mouseMoved", cx + 40 * Math.sin(2 * Math.PI * 0.9 * t), cy + 70 * Math.sin(2 * Math.PI * 1.3 * t), { button: "left", buttons: 1 });
    await wait(8);
  }
  const b = await page.evaluate(() => performance.now());
  // Off the rows before lifting, so nothing is chosen.
  await mouse("mouseMoved", cx, box[1] + box[3] + 120, { button: "left", buttons: 1 });
  await wait(100);
  await mouse("mouseReleased", cx, box[1] + box[3] + 120, { button: "left", clickCount: 1 });
  await wait(500);
  return [a, b];
}

const targets = args.map((a) => [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)]);
const results = {};
const push = (key, field, v) => ((results[key] ??= { open: [], close: [], drag: [] })[field].push(v));
for (let r = 0; r < rounds; r++) {
  for (const [name, base] of targets) {
    await open(base);
    for (let i = 0; i < 3; i++) {
      push(`${name} rAF`, "open", await rateOf(await openMenu()));
      push(`${name} rAF`, "drag", await rateOf(await drag()));
      push(`${name} rAF`, "close", await rateOf(await closeMenu()));
    }
    for (let i = 0; i < 2; i++) {
      push(`${name} passes`, "open", await trace(openMenu));
      push(`${name} passes`, "drag", await trace(drag));
      push(`${name} passes`, "close", await trace(closeMenu));
    }
    if ((await phase()) !== "closed") console.log("left open:", name);
  }
}
const f = (v) => v.map((x) => x.toFixed(0)).join(" ");
for (const [name, v] of Object.entries(results)) console.log(`${name.padEnd(18)} open ${f(v.open)}  drag ${f(v.drag)}  close ${f(v.close)}`);
console.log("load", loadavg()[0].toFixed(1), errors.length ? `errors: ${[...new Set(errors)].slice(0, 3).join(" | ")}` : "no page errors");
await browser.close().catch(() => {});
proc.kill();
await wait(400);
rmSync(profile, { recursive: true, force: true });
