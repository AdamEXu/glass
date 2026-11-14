// Films the tab bar wherever it sits in a page (the site's demo, the lab, the research fixture) under Playwright's clock, one
// PNG of the tab view per step, so the site's demo can be compared frame by frame with the research tab bar (film_diff.py).
//
//   node scripts/site-tabbar-film.mjs OUT_DIR GESTURE --url URL [--root SELECTOR] [--size WxH] [--dsf 2] [--real [--srgb]]
//
// GESTURE: tap | drag | minimize (scroll down, then back up to expand). --root picks the tab view (default the first .tab-view).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const real = args.includes("--real");
const forceSrgb = args.includes("--srgb");
const url = flag("--url", "http://127.0.0.1:3471/");
const root = flag("--root", ".tab-view");
const [width, height] = flag("--size", "1440x900").split("x").map(Number);
const dsf = Number(flag("--dsf", "2"));
const [out, gesture] = args.filter((a) => !a.startsWith("--"));
const STEP = 1000 / 60;

mkdirSync(out, { recursive: true });
const browser = await chromium.launch(
  real ? { channel: "chrome", headless: false, ignoreDefaultArgs: forceSrgb ? [] : ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000"] } : {},
);
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dsf });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.addInitScript(() => {
  const style = document.createElement("style");
  style.textContent = "nextjs-portal { display: none !important; }";
  document.addEventListener("DOMContentLoaded", () => document.head.append(style));
});
await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
await page.goto(url, { waitUntil: "networkidle" });
await page.evaluate((selector) => {
  const section = document.querySelector(".section--tabbar .device");
  if (section) window.scrollTo(0, section.getBoundingClientRect().top + window.scrollY - (innerHeight - section.offsetHeight) / 2);
  return selector;
}, root);
await page.clock.runFor(500);
await page.waitForSelector(`${root} .tab-bar__hit`, { timeout: 30_000 });
await page.waitForFunction(
  (selector) => [...document.querySelector(selector).querySelectorAll(".glass-effect:not(.glass-effect--member), .glass-container")].every((el) => el.dataset.ready === "true"),
  root,
  { timeout: 30_000 },
);
await page.evaluate(() => document.fonts.ready);
await page.clock.runFor(1500);
for (let i = 0; i < 200 && (await page.evaluate((s) => !!document.querySelector(s).querySelector(".tab-bar__rehearsal"), root)); i++) await page.clock.runFor(100);
await page.clock.runFor(3000);
await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
await page.waitForTimeout(500);

const clip = await page.evaluate((selector) => {
  const r = document.querySelector(selector).getBoundingClientRect();
  return { x: r.left, y: r.top, width: r.width, height: r.height };
}, root);
await page.evaluate((selector) => {
  let target = null;
  window.__filmTouch = (phase, x, y) => {
    if (phase === "pointerdown") target = document.elementFromPoint(x, y);
    const event = new PointerEvent(phase, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerId: 7, pointerType: "touch", isPrimary: true, button: 0, buttons: phase === "pointerup" ? 0 : 1 });
    Object.defineProperty(event, "timeStamp", { value: performance.now() });
    target?.dispatchEvent(event);
  };
  window.__filmScroller = () =>
    [...document.querySelector(selector).querySelectorAll("div")].find((el) => getComputedStyle(el).overflowY === "auto" && el.offsetParent !== null && el.scrollHeight > el.clientHeight);
}, root);
const tabs = await page.evaluate(
  (selector) =>
    [...document.querySelector(selector).querySelectorAll(".tab-bar__hit")]
      .filter((el) => !el.closest(".tab-bar__rehearsal"))
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { label: el.getAttribute("aria-label"), x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }),
  root,
);

let frame = 0;
const trace = [];
const shoot = async () => {
  trace.push(
    await page.evaluate(
      (selector) =>
        [".tab-bar", ".tab-bar__pill", ".tab-bar__lens", ".tab-bar__copy", ".tab-bar__lens-shadow", ".tab-bar__ink-button", ".tab-bar__glow", ".tab-bar__accessory", ".tab-bar__circle", ".tab-bar__layer"].flatMap((s) =>
          [...document.querySelector(selector).querySelectorAll(s)].filter((el) => !el.closest(".tab-bar__rehearsal")).map((el) => `${s} ${el.getAttribute("style")?.replace(/url\("?#[^)]*\)/g, "url(#)") ?? ""}`),
        ),
      root,
    ),
  );
  await page.screenshot({ path: join(out, `${String(frame++).padStart(4, "0")}.png`), clip });
};
const step = async (n = 1) => {
  for (let i = 0; i < n; i++) {
    await page.waitForTimeout(30);
    await page.clock.runFor(STEP);
    await page.waitForTimeout(30);
    await shoot();
  }
};
const touch = async (phase, at) => {
  await page.evaluate(([p, x, y]) => window.__filmTouch(p, x, y), [phase, at.x, at.y]);
  await page.waitForTimeout(30);
};
const scrollTo = (y) =>
  page.evaluate(async (top) => {
    const scroller = window.__filmScroller();
    if (scroller.scrollTop === top) return;
    const scrolled = new Promise((resolve) => scroller.addEventListener("scroll", resolve, { once: true }));
    scroller.scrollTop = top;
    await scrolled;
  }, y);

await shoot();
const pressed = tabs[2];
if (gesture === "tap") {
  await touch("pointerdown", pressed);
  await step(5);
  await touch("pointerup", pressed);
  await step(50);
} else if (gesture === "drag") {
  const to = tabs[0];
  await touch("pointerdown", pressed);
  await step(12);
  const moves = 30;
  for (let i = 1; i <= moves; i++) {
    await touch("pointermove", { x: pressed.x + ((to.x - pressed.x) * i) / moves, y: pressed.y + ((to.y - pressed.y) * i) / moves });
    await step(1);
  }
  await step(15);
  await touch("pointerup", to);
  await step(60);
} else if (gesture === "minimize") {
  for (let i = 1; i <= 30; i++) {
    await scrollTo(i * 12);
    await step(1);
  }
  await step(40);
  for (let i = 29; i >= 0; i--) {
    await scrollTo(i * 12);
    await step(1);
  }
  await step(60);
}
writeFileSync(join(out, "trace.json"), JSON.stringify(trace, null, 1));
console.log(out, gesture, frame, "frames", tabs.map((t) => t.label).join(","), browser.version());
await browser.close();
