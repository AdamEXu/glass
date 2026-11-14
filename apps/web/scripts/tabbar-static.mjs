// Static renders of the tab bar cases at rest, to compare this lab against the research fixture (same query names). Diff two
// output directories with scripts/static_diff.py.
//
//   node scripts/tabbar-static.mjs OUT_DIR [--base URL] [--prefix /lab/tabbar] [--real [--srgb]] [--dsf 3] [--only NAME,...]
//
// Research side: --base http://localhost:3000 --prefix /tabbar.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { TABBAR_CASES } from "./tabbar-cases.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const real = args.includes("--real");
const forceSrgb = args.includes("--srgb");
const dsf = Number(flag("--dsf", "3"));
const base = flag("--base", "http://127.0.0.1:3260");
const prefix = flag("--prefix", "/lab/tabbar");
const only = flag("--only", null)?.split(",");
const out = args.find((a) => !a.startsWith("--"));

// The research fixture's own defaults are a demo's; captures pin the iOS fixture's. A key's first value wins.
const PINNED = "idiom=phone&style=automatic&customize=1";

mkdirSync(out, { recursive: true });
const browser = await chromium.launch(
  real ? { channel: "chrome", headless: false, ignoreDefaultArgs: forceSrgb ? [] : ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000"] } : {},
);
const boxes = {};
for (const [name, { query, size: [width, height] = [402, 874], scroll = 0 }] of Object.entries(TABBAR_CASES)) {
  if (only && !only.includes(name)) continue;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dsf });
  page.on("pageerror", (e) => console.log(name, "pageerror", e.message));
  await page.goto(`${base}${prefix}?${query}&${PINNED}`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => [...document.querySelectorAll(".glass-effect:not(.glass-effect--member), .glass-container")].every((el) => el.dataset.ready === "true"), null, { timeout: 30_000 });
  await page.evaluate(() => document.fonts.ready);
  if (scroll) {
    await page.evaluate(async (distance) => {
      const scroller = [...document.querySelectorAll("div")].find((el) => el.style.overflowY === "auto" && el.offsetParent !== null);
      for (let y = 0; y < distance + 10; y += 10) {
        scroller.scrollTop = Math.min(y, distance);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
    }, scroll);
  }
  await page.waitForTimeout(1500);
  await page.waitForFunction(() => !document.querySelector(".tab-bar__rehearsal"), null, { timeout: 30_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(out, `${name}.png`) });
  boxes[name] = await page.evaluate(() => {
    const rects = [...document.querySelectorAll(".glass-effect")].map((el) => el.getBoundingClientRect());
    const pad = 14;
    return [
      Math.max(0, Math.min(...rects.map((r) => r.left)) - pad),
      Math.max(0, Math.min(...rects.map((r) => r.top)) - pad),
      Math.min(innerWidth, Math.max(...rects.map((r) => r.right)) + pad),
      Math.min(innerHeight, Math.max(...rects.map((r) => r.bottom)) + pad),
      innerWidth,
    ];
  });
  await page.close();
}
writeFileSync(join(out, "boxes.json"), JSON.stringify(boxes));
console.log(out, real ? (forceSrgb ? "real Chrome, sRGB" : "real Chrome, display profile") : "headless", `dsf ${dsf}`, browser.version());
await browser.close();
