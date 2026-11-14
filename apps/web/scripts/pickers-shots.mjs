// Stills of the pickers fixture at rest in headed real Chrome on the display's own colour profile, for the research fixture
// and this lab alike, to compare with static_diff.py. Scenes are research's tools/pickers/scenes.py ones (plus a calendar on
// today); opened cases click the same element on both sides (a pill, the well, a tab) and wait for the presentation to rest.
//
//   node scripts/pickers-shots.mjs OUT_DIR [--base http://127.0.0.1:3343] [--prefix /lab] [--research] [--filter S] [--css RULES]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { clickAt, OPENED, SCENES, selectors, settled } from "./pickers-cases.mjs";
import { hideDevOverlay } from "./virtual-clock.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const research = args.includes("--research") ? (args.splice(args.indexOf("--research"), 1), true) : false;
const base = flag("--base", "http://127.0.0.1:3343");
const prefix = flag("--prefix", research ? "" : "/lab");
const query = research ? "?nowarm=1" : "";
const filter = flag("--filter", "");
const css = flag("--css", "");
const [out] = args;
mkdirSync(out, { recursive: true });

const SEL = selectors(research);
const SIZES = { phone: [402, 874], padFull: [1032, 1376] };
const cases = [];
for (const device of ["phone", "padFull"])
  for (const scheme of ["light", "dark"]) {
    const tag = `${device === "phone" ? "phone" : "pad"}-`;
    for (const [name, scene] of Object.entries(SCENES)) cases.push({ name: `${tag}${name}-${scheme}`, scene: { ...scene, device, scheme } });
    for (const [name, [scene, taps]] of Object.entries(OPENED)) cases.push({ name: `${tag}${name}-${scheme}`, scene: { ...SCENES[scene], device, scheme }, taps });
  }

const browser = await chromium.launch({ channel: "chrome", headless: false, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000", "--window-size=600,1000"] });
const boxes = {};
for (const dsf of [3, 2]) {
  const list = cases.filter((c) => c.name.includes(filter) && (dsf === 2) === (c.scene.device === "padFull"));
  if (!list.length) continue;
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: dsf });
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  await hideDevOverlay(page);
  await page.goto(`${base}${prefix}/pickers${query}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  if (css) await page.addStyleTag({ content: css });
  for (const c of list) {
    const [w, h] = SIZES[c.scene.device];
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate((s) => window.__setPickersScene(s), c.scene);
    await page.waitForTimeout(700);
    await settled(page, SEL.layer);
    try {
      for (const tap of c.taps ?? []) {
        await clickAt(page, SEL, tap);
        await page.waitForTimeout(900);
        await settled(page, SEL.layer);
      }
    } catch (e) {
      console.log(c.name, e.message);
    }
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(out, `${c.name}.png`) });
    boxes[c.name] = [0, 0, w, h, w];
  }
  await page.close();
}
writeFileSync(join(out, "boxes.json"), JSON.stringify(boxes));
console.log(Object.keys(boxes).length, "shots", out, browser.version());
await browser.close();
