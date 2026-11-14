// Frame rate, long tasks and Graphite passes per frame for text input: typing into a vertical field at a person's speed
// (CDP key events through the browser's input pipeline, rows growing), and the text-edit menu opening on a double-click
// selection. One on-screen Chrome at the display's profile, the targets in turn for `--rounds`; rAF is read on runs
// without tracing, passes on traced runs. Run it under the machine's perf lock.
//
//   node scripts/input-perf.mjs [--rounds 2] [--scheme light] name=URL ...
//
// URL is the fixture page: http://localhost:3000/input?nowarm=1 (research) or http://127.0.0.1:3341/lab/input.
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
const PORT = 9379;
const R = (kind, title, k = {}) => ({ kind, title, ...k });
const SCENE = { title: "Input", container: "none", nav: 0, scheme, sections: [{ rows: [R("field", "Name"), R("multi", "Bio", { lineMin: 3, lineMax: 6 }), R("editor", "", { minHeight: 120 }), R("field", "Low", { text: "Lower field text here" })] }] };

if (await fetch(`http://127.0.0.1:${PORT}/json/version`).then(() => true, () => false)) throw new Error(`port ${PORT} is taken`);
const profile = mkdtempSync(join(tmpdir(), "glass-input-perf-"));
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
const click = async (x, y, count = 1) => {
  await mouse("mouseMoved", x, y);
  for (let c = 1; c <= count; c++) {
    await mouse("mousePressed", x, y, { button: "left", buttons: 1, clickCount: c });
    await wait(40);
    await mouse("mouseReleased", x, y, { button: "left", clickCount: c });
    if (c < count) await wait(60);
  }
};
const press = async (c) => {
  const named = { "\n": ["Enter", "Enter", 13, "\r"] }[c];
  const [key, code, vk, text] = named ?? [c, c === " " ? "Space" : `Key${c.toUpperCase()}`, c.toUpperCase().charCodeAt(0), c];
  cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, text, unmodifiedText: text });
  await wait(60);
  cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
};
const box = (i) =>
  page.evaluate((i) => {
    const r = document.querySelectorAll(".glass-input__field")[i].getBoundingClientRect();
    return [r.x, r.y, r.width, r.height];
  }, i);

async function open(url) {
  await page.goto(`${url}${url.includes("?") ? "&" : "?"}${new URLSearchParams({ scene: JSON.stringify(SCENE) })}`, { waitUntil: "networkidle" });
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => {
    for (const f of document.querySelectorAll(".glass-input__field")) f.focus();
    document.activeElement.blur();
    window.frames_ = [];
    window.long_ = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.long_.push([e.startTime, e.duration]))).observe({ entryTypes: ["longtask"] });
    const tick = (t) => {
      window.frames_.push(t);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.waitForFunction(() => [...document.querySelectorAll(".glass-effect")].every((el) => el.dataset.ready === "true"), null, { timeout: 60000 });
  // Until every edit menu's idle rehearsal has run (the research side runs with ?nowarm=1).
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        let calm = 0;
        const check = () => {
          calm = document.querySelector('[data-phase="rehearsing"], .glass-menu-edit[data-shown="true"]') ? 0 : calm + 100;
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
    return { rate: (t.length - 1) / ((t.at(-1) - t[0]) / 1000), long: window.long_.filter(([s]) => s >= a && s <= b).length };
  }, span);

async function typing() {
  const [x, y] = await box(1);
  await click(x + 30, y + 10);
  await wait(400);
  const a = await page.evaluate(() => performance.now());
  let i = 0;
  for (const c of "one two\nthree four\nfive\nsix seven\neight") {
    await press(c);
    await wait(125 - 60 + 25 * Math.sin(i++ * 2.1));
  }
  const b = await page.evaluate(() => performance.now());
  await page.evaluate(() => {
    const f = document.activeElement;
    f.value = "";
    f.dispatchEvent(new Event("input", { bubbles: true }));
    f.blur();
  });
  await wait(800);
  return [a, b];
}

/** Double-clicks a word in the lowest field and returns the span of the menu's spring. */
async function menu() {
  const [x, y, , h] = await box(3);
  const t = await page.evaluate(() => performance.now());
  await click(x + 20, y + h / 2, 2);
  await page.waitForFunction(() => document.querySelector(".glass-input-menu [data-open]"), null, { timeout: 5000 }).catch(() => console.log("menu not open"));
  await wait(500);
  await click(200, 860);
  await wait(600);
  return [t + 100, t + 450];
}

const targets = args.map((a) => [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)]);
const results = {};
const push = (key, field, v) => ((results[key] ??= { typing: [], menu: [] })[field].push(v));
for (let r = 0; r < rounds; r++) {
  for (const [name, url] of targets) {
    await open(url);
    for (let i = 0; i < 2; i++) {
      const tr = await rateOf(await typing());
      push(`${name} rAF`, "typing", tr.rate);
      push(`${name} long tasks`, "typing", tr.long);
      for (let k = 0; k < 2; k++) {
        const m = await rateOf(await menu());
        push(`${name} rAF`, "menu", m.rate);
        push(`${name} long tasks`, "menu", m.long);
      }
    }
    for (let i = 0; i < 2; i++) {
      push(`${name} passes`, "typing", await trace(typing));
      push(`${name} passes`, "menu", await trace(menu));
    }
  }
}
const f = (v) => v.map((x) => x.toFixed(0)).join(" ");
for (const [name, v] of Object.entries(results)) console.log(`${name.padEnd(22)} typing ${f(v.typing)}  menu ${f(v.menu)}`);
console.log("load", loadavg()[0].toFixed(1), errors.length ? `errors: ${[...new Set(errors)].slice(0, 3).join(" | ")}` : "no page errors");
await browser.close().catch(() => {});
proc.kill();
await wait(400);
rmSync(profile, { recursive: true, force: true });
