// Static renders of the parity cases (the research repo's glass-static set, less the tab bar's), to compare this lab
// against the research fixture or against itself before and after an engine change. Diff two output directories with
// scripts/static_diff.py.
//
//   node scripts/glass-static.mjs OUT_DIR [--base URL] [--prefix /lab/glass] [--real [--srgb]] [--saturated] [--dsf 3] [--only NAME,...]
//
// --real: headed Google Chrome with the GPU and the display's colour profile (its PNGs carry the display's ICC profile);
// with --srgb, Chrome's profile is forced to sRGB. Default: Playwright's headless Chromium (sRGB).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { CASES, SATURATED } from "./cases.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const real = args.includes("--real");
const forceSrgb = args.includes("--srgb");
const saturated = args.includes("--saturated");
const dsf = Number(flag("--dsf", "3"));
const base = flag("--base", "http://127.0.0.1:3210");
const prefix = flag("--prefix", "/lab/glass");
const only = flag("--only", null)?.split(",");
const out = args.find((a) => !a.startsWith("--"));

mkdirSync(out, { recursive: true });
const browser = await chromium.launch(
  real ? { channel: "chrome", headless: false, ignoreDefaultArgs: forceSrgb ? [] : ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000"] } : {},
);
const boxes = {};
for (const [name, query] of Object.entries(saturated ? SATURATED : CASES)) {
  if (only && !only.includes(name)) continue;
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: dsf });
  page.on("pageerror", (e) => console.log(name, "pageerror", e.message));
  const transform = new URLSearchParams(query).get("transform");
  await page.goto(`${base}${prefix}?${query}`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => [...document.querySelectorAll(".glass-effect:not(.glass-effect--member), .glass-container")].every((el) => el.dataset.ready === "true"), null, { timeout: 30_000 });
  if (transform) await page.evaluate((t) => (document.querySelector(".glass-effect").style.transform = t), transform);
  await page.waitForTimeout(1200);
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
