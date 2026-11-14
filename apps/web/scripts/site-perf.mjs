// The marketing page's frame rate and Graphite render passes per presented frame: each section while the page scrolls back
// and forth over it, one continuous scroll top to bottom, and a drag of the hero lens. One on-screen Chrome, 1440 x 900 at dsf 2 by default.
// Run it against a production build, under the machine's perf lock: one perf measurement at a time.
//
//   node scripts/site-perf.mjs [--url http://127.0.0.1:3461/] [--rounds 2] [--w 1440] [--h 900] [--dsf 2] [--only sections,whole,drag] [--css CSS]
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const url = flag("--url", "http://127.0.0.1:3461/");
const rounds = Number(flag("--rounds", 2));
const W = Number(flag("--w", 1440));
const H = Number(flag("--h", 900));
const DSF = Number(flag("--dsf", 2));
const css = flag("--css", null);
const only = flag("--only", null);
const PORT = 9376;
const profile = mkdtempSync(join(tmpdir(), "site-perf-"));
const proc = spawn(
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  [`--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`, "--no-first-run", "--no-default-browser-check", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--window-position=0,0", `--window-size=${W},${H + 88}`, "about:blank"],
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
const cdp = await context.newCDPSession(page);
await cdp.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DSF, mobile: false });

async function passesOver(ms, during) {
  const done = new Promise((res) => cdp.once("Tracing.tracingComplete", res));
  await cdp.send("Tracing.start", { transferMode: "ReturnAsStream", traceConfig: { includedCategories: ["disabled-by-default-skia.gpu", "viz"] } });
  const t0 = await page.evaluate(() => performance.now());
  await (during ? during() : wait(ms));
  const times = await page.evaluate((t) => window.frames_.filter((v) => v >= t), t0);
  await cdp.send("Tracing.end");
  const { stream } = await done;
  let text = "";
  for (;;) {
    const chunk = await cdp.send("IO.read", { handle: stream });
    text += chunk.data;
    if (chunk.eof) break;
  }
  const count = JSON.parse(text).traceEvents.filter((e) => e.ph === "X" && e.name.startsWith("bool skgpu::graphite::CommandBuffer::addRenderPass")).length;
  return count / Math.max(1, times.length);
}

async function rateOver(ms) {
  const t0 = await page.evaluate(() => performance.now());
  await wait(ms);
  const times = await page.evaluate((t) => window.frames_.filter((v) => v >= t), t0);
  return (times.length - 1) / ((times.at(-1) - times[0]) / 1000);
}

async function open() {
  await page.goto(url, { waitUntil: "load" });
  if (css) await page.addStyleTag({ content: css });
  await page.evaluate(() => {
    window.frames_ = [];
    const tick = (t) => {
      window.frames_.push(t);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await wait(3000);
}

const oscillate = (from, span, speed) =>
  page.evaluate(
    ({ from, span, speed }) => {
      window.stopScroll_?.();
      let y = from;
      let dir = 1;
      let last = performance.now();
      let id = 0;
      const step = (t) => {
        y += dir * speed * Math.min(0.05, (t - last) / 1000);
        last = t;
        if (y > from + span) dir = -1;
        if (y < from) dir = 1;
        window.scrollTo(0, y);
        id = requestAnimationFrame(step);
      };
      id = requestAnimationFrame(step);
      window.stopScroll_ = () => cancelAnimationFrame(id);
    },
    { from, span, speed },
  );

const sections = [];
const results = {};
const push = (name, key, value) => ((results[name] ??= { rate: [], passes: [] })[key].push(value));

for (let r = 0; r < rounds; r++) {
  await open();
  const tops = await page.evaluate(() => [...document.querySelectorAll("main > section")].map((s) => ({ name: s.getAttribute("aria-labelledby")?.replace(/-title$/, "") ?? "?", top: s.getBoundingClientRect().top + scrollY, height: s.offsetHeight })));
  if (!sections.length) sections.push(...tops);
  const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);

  for (const s of only && !only.split(",").includes("sections") ? [] : tops) {
    const from = Math.max(0, Math.min(end - 600, s.top - 80));
    await page.evaluate((y) => window.scrollTo(0, y), from);
    await wait(2000);
    await oscillate(from, 600, 1500);
    await wait(400);
    push(`scroll ${s.name}`, "rate", await rateOver(1500));
    push(`scroll ${s.name}`, "passes", await passesOver(1000));
    await page.evaluate(() => window.stopScroll_?.());
  }

  if (!only || only.split(",").includes("whole")) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(2000);
  const whole = await page.evaluate(
    (end) =>
      new Promise((resolve) => {
        const start = performance.now();
        const times = [];
        const speed = 2000;
        const step = (t) => {
          times.push(t);
          const y = ((t - start) / 1000) * speed;
          window.scrollTo(0, y);
          if (y < end) requestAnimationFrame(step);
          else {
            const gaps = times.slice(1).map((v, i) => v - times[i]);
            resolve({ fps: (times.length - 1) / ((times.at(-1) - times[0]) / 1000), over: gaps.filter((g) => g > 12).length, frames: gaps.length });
          }
        };
        requestAnimationFrame(step);
      }),
    end,
  );
  push("scroll whole page", "rate", whole.fps);
  push("scroll whole page", "passes", NaN);
  results["scroll whole page"].over = [...(results["scroll whole page"].over ?? []), `${whole.over}/${whole.frames} frames > 12 ms`];
  }
  if (only && !only.split(",").includes("drag")) continue;

  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(2500);
  const box = await page.evaluate(() => {
    const r = document.querySelector(".hero__lens").getBoundingClientRect();
    const s = document.querySelector(".hero__stage").getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, sx: s.x, sw: s.width, sy: s.y, sh: s.height };
  });
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: box.x, y: box.y, button: "left", clickCount: 1 });
  let dragging = true;
  const t0 = Date.now();
  const drive = (async () => {
    while (dragging) {
      const t = (Date.now() - t0) / 1000;
      const x = box.x + Math.sin(t * 2.2) * 0.25 * box.sw;
      const y = box.y + Math.sin(t * 4.4) * 0.18 * box.sh;
      cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "left", buttons: 1 }).catch(() => {});
      await wait(4);
    }
  })();
  await wait(500);
  push("drag hero lens", "rate", await rateOver(1500));
  push("drag hero lens", "passes", await passesOver(1000));
  dragging = false;
  await drive;
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: box.x, y: box.y, button: "left", clickCount: 1 });
}

for (const [name, v] of Object.entries(results))
  console.log(`${name.padEnd(28)} rAF ${v.rate.map((x) => x.toFixed(0)).join(" ")}  passes ${v.passes.map((x) => (Number.isNaN(x) ? "-" : x.toFixed(1))).join(" ")}${v.over ? `  ${v.over.join(", ")}` : ""}`);
console.log("load", loadavg()[0].toFixed(1));
await browser.close().catch(() => {});
proc.kill();
await wait(400);
rmSync(profile, { recursive: true, force: true });
