// Stills of the sheet fixture at rest in headed real Chrome on the display's own colour profile, for the research fixture
// and this lab alike (the research tools/sheet survey and pad cases, with plain text content), to compare with static_diff.py.
//
//   node scripts/sheet-shots.mjs OUT_DIR [--base http://127.0.0.1:3271] [--prefix /lab] [--research] [--query ?nowarm=1] [--filter S] [--content text|clear]
import { mkdirSync, writeFileSync } from "node:fs";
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
const content = flag("--content", "text");
const [out] = args;
mkdirSync(out, { recursive: true });

const PHONE = { medium: { detents: ["medium", "large"] }, large: { detents: ["medium", "large"], selected: 1 }, "only-large": {}, f03: { detents: ["f0.3", "large"] }, f06: { detents: ["f0.6", "large"] }, f075: { detents: ["f0.75", "large"] }, f09: { detents: ["f0.9", "large"] }, h300: { detents: ["h300", "large"] }, h100: { detents: ["h100"] } };
const PAD = { default: {}, medium: { detents: ["medium", "large"] }, large: { detents: ["medium", "large"], selected: 1 }, f03: { detents: ["f0.3", "large"] }, h300: { detents: ["h300"] }, form: { sizing: "form" }, page: { sizing: "page" }, fitted: { sizing: "fitted" } };
const cases = [];
for (const scheme of ["light", "dark"]) for (const [name, spec] of Object.entries(PHONE)) cases.push({ name: `${name}-${scheme}`, scene: { backdrop: "aurora", scheme, content, ...spec } });
for (const scheme of ["light", "dark"]) for (const [name, spec] of Object.entries(PAD)) cases.push({ name: `pad-${name}-${scheme}`, scene: { backdrop: "aurora", scheme, device: "pad", content, ...spec } });
const SIZES = { phone: [402, 874], pad: [1032, 1376] };
const P = research ? "" : "glass-";
const browser = await chromium.launch({ channel: "chrome", headless: false, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000", "--window-size=600,1000"] });
const boxes = {};
for (const dsf of [3, 2]) {
  const list = cases.filter((c) => c.name.includes(filter) && (dsf === 2) === (c.scene.device === "pad"));
  if (!list.length) continue;
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: dsf });
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  await hideDevOverlay(page);
  await page.goto(`${base}${prefix}/sheet${query}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  for (const c of list) {
    const [w, h] = SIZES[c.scene.device ?? "phone"];
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate((s) => window.__setSheetScene({ ...s, open: 1 }), c.scene);
    try {
      await page.waitForFunction((p) => document.querySelector(`.${p}pres-layer[data-kind=sheet]`)?.dataset.phase === "open", P, { timeout: 8000 });
    } catch {
      console.log("not presented:", c.name);
    }
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(out, `${c.name}.png`) });
    boxes[c.name] = await page.evaluate((p) => {
      const el = document.querySelector(`.${p}sheet`);
      const r = el ? el.getBoundingClientRect() : { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
      return [Math.max(0, r.left - 30), Math.max(0, r.top - 30), Math.min(innerWidth, r.right + 30), Math.min(innerHeight, r.bottom + 30), innerWidth];
    }, P);
  }
  await page.close();
}
writeFileSync(join(out, "boxes.json"), JSON.stringify(boxes));
console.log(Object.keys(boxes).length, "shots", out, browser.version());
await browser.close();
