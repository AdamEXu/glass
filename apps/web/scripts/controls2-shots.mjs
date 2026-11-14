// Stills of Stepper, ProgressView, Gauge and Link standing alone (the research controls fixture's `"container": "none"`,
// `"nav": 0` mode), in headed real Chrome on the display's own colour profile, phone (402x874 @3) and iPad (1032x1376 @2),
// light and dark. Spinners are frozen at fixed phases so both sides compare. The same run against the research fixture
// (/controls) and this lab (/lab/controls) gives two directories for static_diff.py; NAME.json holds the controls' rects.
//
// `--container list|form` puts each scene's rows in one section of a List or Form inside a navigation stack instead.
//
//   node scripts/controls2-shots.mjs OUT_DIR [--base http://127.0.0.1:3307] [--prefix /lab] [--only a,b] [--query ?force=fallback] [--reduced-motion] [--container list|form]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { hideDevOverlay } from "./virtual-clock.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const base = flag("--base", "http://127.0.0.1:3307");
const prefix = flag("--prefix", "/lab");
const only = flag("--only", null)?.split(",");
const query = flag("--query", "");
const container = flag("--container", "none");
const reduced = args.includes("--reduced-motion") ? (args.splice(args.indexOf("--reduced-motion"), 1), true) : false;
const [out] = args;
mkdirSync(out, { recursive: true });

const R = (kind, title = "", k = {}) => ({ kind, title, ...k });
const SIZES = ["mini", "small", "regular", "large", "extraLarge"];
const STYLES = ["linearCapacity", "accessoryLinear", "accessoryLinearCapacity", "accessoryCircular", "accessoryCircularCapacity"];
// tools/controls/survey.py's scenes, standalone.
export const SCENES = {
  steppers: [...SIZES.map((s) => R("stepper", `${s} %d`, { size: s, number: 3 })), R("stepper", "Tint %d", { number: 3, tint: "#FF2D55" }), R("stepper", "Hidden", { number: 3, hidden: 1 }), R("stepper", "Manual %d", { number: 3, manual: 1 }), R("stepper", "A long label that has to wrap because it is much too long for the row %d", { number: 3 }), R("stepper", "Disabled %d", { number: 3, disabled: 1 }), R("stepper", "Min %d", { number: 0 }), R("stepper", "Max %d", { number: 10 })],
  spinners: [...SIZES.map((s) => R("spinner", "", { size: s })), R("spinner", "", { tint: "#FF2D55" }), R("spinner", "Loading"), R("spinner", "Large", { size: "large" }), R("spinner", "Disabled", { disabled: 1 })],
  bars: [...[0, 0.01, 0.4, 1].map((v) => R("bar", "", { number: v })), ...["mini", "large", "extraLarge"].map((s) => R("bar", "", { number: 0.4, size: s })), R("bar", "", { number: 0.4, tint: "#FF2D55" }), R("bar", "Label", { number: 0.4 }), R("bar", "Label", { number: 0.4, current: "40%" }), R("bar", "Disabled", { number: 0.4, disabled: 1 })],
  bars2: [R("bar", "", { indeterminate: 1, style: "linear" }), R("bar", "", { number: 0.4, style: "circular" }), R("bar", "", { number: 0.4, style: "linear" }), R("bar", "", { indeterminate: 1 })],
  gauges: [R("gauge", "Battery", { number: 0.7 }), R("gauge", "Tint", { number: 0.7, tint: "#FF2D55" }), R("gauge", "Current", { number: 0.7, current: "70%" }), R("gauge", "Range", { number: 0.7, current: "70%", minLabel: "0", maxLabel: "1" }), R("gauge", "Grad", { number: 0.7, gradient: ["#FF2D55", "#34C759"] }), R("gauge", "Disabled", { number: 0.7, disabled: 1 })],
  gauges2: [...STYLES.map((st) => R("gauge", st, { number: 0.7, style: st })), ...["accessoryLinear", "accessoryCircular"].map((st) => R("gauge", `${st}R`, { number: 0.7, style: st, current: "70", minLabel: "0", maxLabel: "1" }))],
  gauges3: [R("gauge", "Empty", { number: 0, style: "accessoryCircularCapacity", current: "0" }), R("gauge", "Full", { number: 1, style: "accessoryCircularCapacity", current: "100%" }), R("gauge", "A wide current label", { number: 0.3, style: "accessoryCircularCapacity" }), R("gauge", "Ends", { number: 0, style: "accessoryLinear" }), R("gauge", "Ends", { number: 1, style: "accessoryCircular" }), R("gauge", "Grad3", { number: 0.25, gradient: ["#FF2D55", "#FFCC00", "#34C759"] })],
  links: [R("link", "Link", { id: "a" }), R("link", "Icon", { id: "b", icon: "star" }), R("link", "Tint", { id: "c", tint: "#FF2D55" }), R("link", "Disabled", { id: "d", disabled: 1 }), R("plain", "Plain", { id: "e" })],
  alone: [R("stepper", "Quantity: %d", { number: 3 }), R("spinner"), R("spinner", "Loading"), R("bar", "", { number: 0.4 }), R("bar", "Label", { number: 0.4, current: "40%" }), R("gauge", "Battery", { number: 0.7 }), R("link", "Link", { id: "a" }), R("plain", "Plain", { id: "e" })],
};
const DEVICES = { phone: { size: [402, 874], dsf: 3, device: "phone" }, pad: { size: [1032, 1376], dsf: 2, device: "padFull" } };
const PHASES = { spinners: [0, 375], alone: [0, 175], bars2: [0, 525] };
const RECTS = ".glass-stepper__capsule, .glass-spinner, .glass-progress__track, .glass-progress__fill, .glass-gauge__track, .glass-gauge-al__track, .glass-gauge-ring, .glass-link, .glass-stepper__label, .glass-progress__label, .glass-progress__value, .glass-gauge__label, .glass-gauge__value, .glass-progress__spinner-label";

const browser = await chromium.launch({ channel: "chrome", headless: false, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000", "--window-size=1100,1500"] });
let shots = 0;
for (const [deviceName, d] of Object.entries(DEVICES)) {
  const page = await browser.newPage({ viewport: { width: d.size[0], height: d.size[1] }, deviceScaleFactor: d.dsf });
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  await hideDevOverlay(page);
  if (reduced) await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${base}${prefix}/controls${query}`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => typeof window.__setControlsScene === "function");
  for (const [sceneName, rows] of Object.entries(SCENES)) {
    for (const scheme of ["light", "dark"]) {
      const name = `${deviceName}-${sceneName}-${scheme}`;
      if (only && !only.some((o) => name.includes(o))) continue;
      await page.evaluate((s) => window.__setControlsScene(s), { title: "Controls", container, nav: container === "none" ? 0 : 1, scheme, device: d.device, sections: container === "none" ? [{ rows }] : [{ header: "Section", rows }] });
      await page.waitForTimeout(500);
      await page.evaluate(() => document.fonts.ready);
      for (const phase of PHASES[sceneName] ?? [0]) {
        // The first pause of a running compositor animation can leave the screen on a stale frame: move it once before the
        // phase. A sprite remounted after the pause (a late render) would run free: re-pause until every one holds the phase.
        for (let tries = 0; tries < 10; tries++) {
          for (const t of [phase + 100, phase]) {
            await page.evaluate((t) => {
              for (const el of document.querySelectorAll(".glass-spinner__sprite"))
                for (const a of el.getAnimations()) {
                  a.pause();
                  a.currentTime = t;
                }
            }, t);
            await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          }
          await page.evaluate((t) => {
            for (const el of document.querySelectorAll(".glass-spinner__sprite"))
              for (const a of el.getAnimations()) {
                a.pause();
                a.currentTime = t;
              }
          }, phase);
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          const held = await page.evaluate((t) => [...document.querySelectorAll(".glass-spinner__sprite")].every((el) => el.getAnimations().length > 0 && el.getAnimations().every((a) => a.playState === "paused" && Math.abs(a.currentTime - t) < 1)), phase);
          if (held) break;
        }
        await page.waitForTimeout(120);
        const shot = PHASES[sceneName] ? `${name}-p${phase}` : name;
        await page.screenshot({ path: join(out, `${shot}.png`) });
        shots += 1;
      }
      const rects = await page.evaluate((sel) => [...document.querySelectorAll(sel)].map((el) => { const r = el.getBoundingClientRect(); return [el.className.baseVal ?? el.className.split(" ")[0], +r.x.toFixed(2), +r.y.toFixed(2), +r.width.toFixed(2), +r.height.toFixed(2)]; }), RECTS);
      writeFileSync(join(out, `${name}.json`), JSON.stringify(rects));
    }
  }
  await page.close();
}
console.log(shots, "shots", out, "real Chrome, display profile", browser.version());
await browser.close();
