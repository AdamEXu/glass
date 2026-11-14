// Films a scripted gesture on the tab bar under a virtual clock, one PNG per step, so the lab and the research fixture can be
// compared frame by frame (scripts/film_diff.py). Touches are synthetic pointer events stamped with the page's virtual time.
//
//   node scripts/tabbar-film.mjs OUT_DIR GESTURE [--base URL] [--prefix /lab/tabbar] [--query Q] [--size WxH] [--dsf 2] [--real [--srgb]]
//
// GESTURE: tap | drag | minimize | padtap | paddrag. Research side: --base http://localhost:3000 --prefix /tabbar.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const real = args.includes("--real");
const forceSrgb = args.includes("--srgb");
const base = flag("--base", "http://127.0.0.1:3260");
const prefix = flag("--prefix", "/lab/tabbar");
const query = flag("--query", "");
const [width, height] = flag("--size", "402x874").split("x").map(Number);
const dsf = Number(flag("--dsf", "2"));
const [out, gesture] = args.filter((a) => !a.startsWith("--"));
const STEP = 1000 / 60;

mkdirSync(out, { recursive: true });
const browser = await chromium.launch(
  real ? { channel: "chrome", headless: false, ignoreDefaultArgs: forceSrgb ? [] : ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000"] } : {},
);
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dsf });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
await page.goto(`${base}${prefix}?${query}&idiom=phone&style=automatic&customize=1`, { waitUntil: "networkidle" });
await page.waitForFunction(() => [...document.querySelectorAll(".glass-effect:not(.glass-effect--member), .glass-container")].every((el) => el.dataset.ready === "true"), null, { timeout: 30_000 });
await page.evaluate(() => document.fonts.ready);
await page.clock.runFor(1500);
for (let i = 0; i < 200 && (await page.evaluate(() => !!document.querySelector(".tab-bar__rehearsal"))); i++) await page.clock.runFor(100);
await page.clock.runFor(3000);
await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
await page.waitForTimeout(500);

await page.evaluate(() => {
  let target = null;
  window.__filmTouch = (phase, x, y) => {
    if (phase === "pointerdown") target = document.elementFromPoint(x, y);
    const event = new PointerEvent(phase, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerId: 7, pointerType: "touch", isPrimary: true, button: 0, buttons: phase === "pointerup" ? 0 : 1 });
    Object.defineProperty(event, "timeStamp", { value: performance.now() });
    target?.dispatchEvent(event);
  };
});
const tabs = await page.evaluate(() =>
  [...document.querySelectorAll(".tab-bar__hit")].filter((el) => ["Home", "Library", "Radio", "Favorites", "Inbox", "Music", "Photos", "Settings", "More"].includes(el.getAttribute("aria-label"))).map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }),
);

let frame = 0;
const trace = [];
const shoot = async () => {
  trace.push(
    await page.evaluate(() =>
      [".tab-bar", ".tab-bar__pill", ".tab-bar__lens", ".tab-bar__copy", ".tab-bar__lens-shadow", ".tab-bar__ink-button", ".tab-bar__glow", ".tab-bar__accessory", ".tab-bar__circle", ".tab-bar__layer"].flatMap((selector) =>
        [...document.querySelectorAll(`.tab-view ${selector}`)].filter((el) => !el.closest(".tab-bar__rehearsal")).map((el) => `${selector} ${el.getAttribute("style")?.replace(/url\("?#[^)]*\)/g, "url(#)") ?? ""}`),
      ),
    ),
  );
  await page.screenshot({ path: join(out, `${String(frame++).padStart(4, "0")}.png`) });
};
const step = async (n = 1) => {
  for (let i = 0; i < n; i++) {
    // React schedules effects on a real MessageChannel: let them run before and after each virtual frame, so both sides see the same order.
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

await shoot();
if (gesture === "tap" || gesture === "padtap") {
  await touch("pointerdown", tabs[2]);
  await step(5);
  await touch("pointerup", tabs[2]);
  await step(50);
} else if (gesture === "drag" || gesture === "paddrag") {
  const from = tabs[gesture === "drag" ? 2 : 1];
  const to = tabs[0];
  await touch("pointerdown", from);
  await step(12);
  const moves = 30;
  for (let i = 1; i <= moves; i++) {
    await touch("pointermove", { x: from.x + ((to.x - from.x) * i) / moves, y: from.y + ((to.y - from.y) * i) / moves });
    await step(1);
  }
  await step(15);
  await touch("pointerup", to);
  await step(60);
} else if (gesture === "minimize") {
  for (let i = 1; i <= 30; i++) {
    await page.evaluate(async (y) => {
      const scroller = [...document.querySelectorAll("div")].find((el) => el.style.overflowY === "auto" && el.offsetParent !== null);
      const scrolled = new Promise((resolve) => scroller.addEventListener("scroll", resolve, { once: true }));
      scroller.scrollTop = y;
      await scrolled;
    }, i * 12);
    await step(1);
  }
  await step(60);
}
writeFileSync(join(out, "trace.json"), JSON.stringify(trace, null, 1));
console.log(out, gesture, frame, "frames", browser.version());
await browser.close();
