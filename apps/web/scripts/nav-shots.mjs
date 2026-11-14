// Stills of the navigation, list or controls fixture at rest (scrolled as each case says) in headed real Chrome on the display's
// own colour profile, for the research fixture and this lab alike, so two output directories compare with static_diff.py.
// Cases come from the research repo's tools/{navigation,list}/cases.py, written as JSON by nav-cases.py.
//
//   node scripts/nav-shots.mjs navigation|list|controls CASES.json OUT_DIR [--base http://127.0.0.1:3311] [--prefix /lab] [--research] [--filter S]
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { hideDevOverlay } from "./virtual-clock.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const research = args.includes("--research") ? (args.splice(args.indexOf("--research"), 1), true) : false;
const base = flag("--base", "http://127.0.0.1:3311");
const prefix = flag("--prefix", research ? "" : "/lab");
const query = flag("--query", research ? "?nowarm=1" : "");
const filter = flag("--filter", "");
const [kind, casesFile, out] = args;
mkdirSync(out, { recursive: true });
const HOOKS = { navigation: ["__setNavigationScene", "__navigationScroll"], list: ["__setListScene", "__listScroll"], controls: ["__setControlsScene", "__controlsScroll"] };
const [setScene, scroll] = HOOKS[kind];
const SIZES = { phone: [402, 874], padFull: [1032, 1376] };
const cases = JSON.parse(readFileSync(casesFile, "utf8")).filter((c) => c.name.includes(filter) && SIZES[c.scene.device ?? "phone"]);
const browser = await chromium.launch({ channel: "chrome", headless: false, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000", "--window-size=600,1000"] });
for (const dsf of [3, 2]) {
  const group = cases.filter((c) => (c.dsf ?? ((c.scene.device ?? "phone") === "phone" ? 3 : 2)) === dsf);
  if (!group.length) continue;
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: dsf });
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  await hideDevOverlay(page);
  await page.goto(`${base}${prefix}/${kind}${query}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  let last = "";
  for (const c of group) {
    const [w, h] = c.size ?? SIZES[c.scene.device ?? "phone"];
    const key = JSON.stringify(c.scene) + w + h;
    if (key !== last) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate(([fn, s]) => window[fn](s), [setScene, c.scene]);
      last = key;
      await page.waitForTimeout(400);
    }
    await page.evaluate(([fn, y]) => window[fn](y), [scroll, c.webScroll ?? c.scroll ?? 0]);
    await page.waitForTimeout(700);
    try {
      await page.waitForFunction(() => [...document.querySelectorAll(".glass-effect:not(.glass-effect--member), .glass-container")].every((el) => el.dataset.ready !== "false"), null, { timeout: 20000 });
    } catch {
      console.log("not ready:", c.name);
    }
    await page.screenshot({ path: join(out, `${c.name}.png`) });
  }
  await page.close();
}
console.log(cases.length, "shots", out, browser.version());
await browser.close();
