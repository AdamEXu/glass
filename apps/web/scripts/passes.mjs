// Graphite render passes per presented frame, and rAF rate, for static glass over a backdrop that moves under it (the
// fixture's image slides 24 px back and forth, so the glass re-filters every frame). One on-screen Chrome, the pages in
// turn, alternating for `--rounds`. Run it under the machine's perf lock: one perf measurement at a time.
//
//   node scripts/passes.mjs [--rounds 2] [--seconds 2] name=URL name=URL ...
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(n) ? args.splice(args.indexOf(n), 2)[1] : d);
const rounds = Number(flag("--rounds", 2));
const seconds = Number(flag("--seconds", 2));
const W = 402;
const H = 874;
const PORT = 9375;
const profile = mkdtempSync(join(tmpdir(), "glass-passes-"));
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
const cdp = await context.newCDPSession(page);
await cdp.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: false });

const MOVE = "main > img { animation: glass-passes-move 0.5s linear infinite alternate; } @keyframes glass-passes-move { from { transform: translateX(0); } to { transform: translateX(-24px); } }";

async function open(url) {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForFunction(() => [...document.querySelectorAll(".glass-effect:not(.glass-effect--member), .glass-container")].every((el) => el.dataset.ready === "true"), null, { timeout: 60000 });
  await page.addStyleTag({ content: MOVE });
  await page.evaluate(() => {
    window.frames_ = [];
    const tick = (t) => {
      window.frames_.push(t);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await wait(1500);
}

async function rate() {
  const t0 = await page.evaluate(() => performance.now());
  await wait(seconds * 1000);
  const times = await page.evaluate((t) => window.frames_.filter((v) => v >= t), t0);
  return times.length / ((times.at(-1) - times[0]) / 1000);
}

async function passes() {
  const done = new Promise((res) => cdp.once("Tracing.tracingComplete", res));
  await cdp.send("Tracing.start", { transferMode: "ReturnAsStream", traceConfig: { includedCategories: ["disabled-by-default-skia.gpu", "viz"] } });
  const t0 = await page.evaluate(() => performance.now());
  await wait(1000);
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

const targets = args.map((a) => {
  const i = a.indexOf("=");
  return [a.slice(0, i), a.slice(i + 1)];
});
const results = Object.fromEntries(targets.map(([name]) => [name, { rate: [], passes: [] }]));
for (let r = 0; r < rounds; r++) {
  for (const [name, url] of targets) {
    await open(url);
    results[name].rate.push(await rate());
    results[name].passes.push(await passes());
  }
}
for (const [name, v] of Object.entries(results)) console.log(`${name.padEnd(28)} rAF ${v.rate.map((x) => x.toFixed(0)).join(" ")}  passes ${v.passes.map((x) => x.toFixed(1)).join(" ")}`);
console.log("load", loadavg()[0].toFixed(1));
await browser.close().catch(() => {});
proc.kill();
await wait(400);
rmSync(profile, { recursive: true, force: true });
