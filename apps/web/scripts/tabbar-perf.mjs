// Frame rate and Graphite render passes per frame while a finger swings the tab bar's lens from the first tab to the last and
// back (2 Hz, synthetic touch pointer events, one per frame) for 3 s, in an on-screen Google Chrome with the GPU (an off-screen
// window is held to 60 Hz). Passes are counted per rAF frame. Run it under the machine's perf lock: one perf measurement at a time.
//
//   node scripts/tabbar-perf.mjs [--rounds 2] [--dsf 2] name=SIZE@URL ...      (SIZE: WxH)
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const rounds = Number(flag("--rounds", "2"));
const dsf = Number(flag("--dsf", "2"));
const LABELS = ["Home", "Library", "Radio", "Favorites", "Inbox", "Music", "Photos", "Settings", "More"];

const PORT = 9377;
const profile = mkdtempSync(join(tmpdir(), "tabbar-perf-"));
const proc = spawn(
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  [`--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`, "--no-first-run", "--no-default-browser-check", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--window-position=20,20", "--window-size=1400,1100", "about:blank"],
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
const session = await context.newCDPSession(page);

async function measure(size, url) {
  const [width, height] = size.split("x").map(Number);
  await session.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: dsf, mobile: false });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForFunction(() => [...document.querySelectorAll(".glass-effect:not(.glass-effect--member), .glass-container")].every((el) => el.dataset.ready === "true"), null, { timeout: 30_000 });
  await page.waitForTimeout(1500);
  await page.waitForFunction(() => !document.querySelector(".tab-bar__rehearsal"), null, { timeout: 30_000 });
  await page.waitForTimeout(500);
  const done = new Promise((resolve) => session.once("Tracing.tracingComplete", resolve));
  await session.send("Tracing.start", { transferMode: "ReturnAsStream", traceConfig: { includedCategories: ["viz", "gpu", "disabled-by-default-skia.gpu"] } });
  const swing = await page.evaluate(
    (labels) =>
      new Promise((resolve) => {
        const hits = [...document.querySelectorAll(".tab-bar__hit")].filter((el) => labels.includes(el.getAttribute("aria-label")));
        const center = (el) => {
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        };
        const a = center(hits[0]);
        const b = center(hits[hits.length - 1]);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const ev = (el, type, p) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 9, pointerType: "touch", isPrimary: true, clientX: p.x, clientY: p.y, buttons: type === "pointerup" ? 0 : 1 }));
        const times = [];
        const target = document.elementFromPoint(a.x, a.y);
        ev(target, "pointerdown", a);
        const t0 = performance.now();
        const frame = (t) => {
          times.push(t);
          const u = Math.sin(((t - t0) / 1000) * 2 * Math.PI * 2 - Math.PI / 2);
          const p = { x: mid.x + ((b.x - a.x) / 2) * u, y: mid.y + ((b.y - a.y) / 2) * u };
          ev(target, "pointermove", p);
          if (t - t0 < 3000) requestAnimationFrame(frame);
          else {
            ev(target, "pointerup", p);
            setTimeout(() => resolve(times), 300);
          }
        };
        requestAnimationFrame(frame);
      }),
    LABELS,
  );
  await session.send("Tracing.end");
  const { stream } = await done;
  let text = "";
  for (;;) {
    const chunk = await session.send("IO.read", { handle: stream });
    text += chunk.data;
    if (chunk.eof) break;
  }
  const events = (JSON.parse(text).traceEvents ?? []).filter((e) => e.ph === "X");
  const passes = events.filter((e) => e.name.startsWith("bool skgpu::graphite::CommandBuffer::addRenderPass")).length;
  const d = swing
    .slice(1)
    .map((t, i) => t - swing[i])
    .sort((x, y) => x - y);
  return { fps: 1000 / d[d.length >> 1], meanFps: (swing.length - 1) / ((swing.at(-1) - swing[0]) / 1000), dropped: d.filter((x) => x > 1.5 * d[d.length >> 1]).length, passes: passes / swing.length };
}

const targets = args.map((a) => {
  const at = a.indexOf("=");
  const [size, url] = a.slice(at + 1).split(/@(.*)/s);
  return [a.slice(0, at), size, url];
});
const results = Object.fromEntries(targets.map(([name]) => [name, []]));
for (let r = 0; r < rounds; r++) for (const [name, size, url] of targets) results[name].push(await measure(size, url));
console.log(`real Chrome ${browser.version()} dsf ${dsf}`);
for (const [name, list] of Object.entries(results))
  console.log(`${name.padEnd(16)} fps ${list.map((x) => x.meanFps.toFixed(0)).join(" ")}  dropped ${list.map((x) => x.dropped).join(" ")}  passes/frame ${list.map((x) => x.passes.toFixed(1)).join(" ")}`);
await browser.close().catch(() => {});
proc.kill();
await wait(400);
rmSync(profile, { recursive: true, force: true });
