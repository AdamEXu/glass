// Stills of the presentation fixture (alert, dialog, popover open at rest) in headed real Chrome on the display's own
// colour profile, for the research fixture and this lab alike, so two output directories compare with static_diff.py.
// Cases come from the research repo's tools/presentation/cases.py (phone and pad), written as JSON by presentation-cases.py.
//
//   node scripts/presentation-shots.mjs CASES.json OUT_DIR [--base http://127.0.0.1:3271] [--prefix /lab] [--research] [--query ?nowarm=1] [--filter S]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { hideDevOverlay } from "./virtual-clock.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const research = args.includes("--research") ? (args.splice(args.indexOf("--research"), 1), true) : false;
const base = flag("--base", "http://127.0.0.1:3271");
const prefix = flag("--prefix", research ? "" : "/lab");
const query = flag("--query", research ? "?nowarm=1" : "");
const filter = flag("--filter", "");
const [casesFile, out] = args;
mkdirSync(out, { recursive: true });
const SIZES = { phone: [402, 874], pad: [1032, 1376] };
const P = research ? "pres" : "glass-pres";
const all = JSON.parse(readFileSync(casesFile, "utf8")).filter((c) => c.name.includes(filter));
const browser = await chromium.launch({ channel: "chrome", headless: false, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000", "--window-size=600,1000"] });
const boxes = {};
for (const dsf of [3, 2]) {
  const cases = all.filter((c) => (dsf === 2) === ((c.scene.device ?? "phone") === "pad"));
  if (!cases.length) continue;
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: dsf });
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  await hideDevOverlay(page);
  await page.goto(`${base}${prefix}/presentation${query}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  for (const c of cases) {
    const [w, h] = SIZES[c.scene.device ?? "phone"];
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate((s) => window.__setPresentationScene(s), c.scene);
    try {
      await page.waitForFunction(
        (p) => {
          const glass = [...document.querySelectorAll(`.${p}-panel .glass-effect`)];
          return glass.length && glass.every((el) => el.dataset.ready === "true") && document.querySelector(`.${p}-layer`)?.dataset.phase === "open";
        },
        P,
        { timeout: 8000 },
      );
    } catch {
      console.log("not presented:", c.name);
    }
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          let quiet = 0;
          const check = () => {
            quiet = document.querySelector('[class*="__rehearsal"], [class*="rehearsal"]') ? 0 : quiet + 50;
            if (quiet >= 300) resolve();
            else setTimeout(check, 50);
          };
          check();
        }),
    );
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(out, `${c.name}.png`) });
    boxes[c.name] = await page.evaluate((p) => {
      const rects = [...document.querySelectorAll(`.${p}-panel`)].map((el) => el.getBoundingClientRect());
      const pad = 30;
      if (!rects.length) return [0, 0, innerWidth, innerHeight, innerWidth];
      return [Math.max(0, Math.min(...rects.map((r) => r.left)) - pad), Math.max(0, Math.min(...rects.map((r) => r.top)) - pad), Math.min(innerWidth, Math.max(...rects.map((r) => r.right)) + pad), Math.min(innerHeight, Math.max(...rects.map((r) => r.bottom)) + pad), innerWidth];
    }, P);
  }
  await page.close();
}
writeFileSync(join(out, "boxes.json"), JSON.stringify(boxes));
console.log(all.length, "shots", out, browser.version());
await browser.close();
