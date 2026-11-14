// Stills of the input fixture in headed real Chrome on the display's own colour profile, for the research fixture and this
// lab alike, so two output directories compare with static_diff.py. Scenes are the research's survey scenes
// (frames/input/scenes) laid out as `"container":"none","nav":0`; focused states follow frames/input/states.json (a real
// click to focus, then the same selection), with the caret held solid.
//
//   node scripts/input-shots.mjs OUT_DIR [--research] [--base URL] [--only a,b] [--containers]
//
// --containers keeps each scene's own container: Form or List rows on a NavigationStack page.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const bool = (name) => (args.includes(name) ? (args.splice(args.indexOf(name), 1), true) : false);
const research = bool("--research");
const containers = bool("--containers");
const base = flag("--base", research ? "http://localhost:3000" : "http://127.0.0.1:3341");
const url = research ? `${base}/input?nowarm=1` : `${base}/lab/input`;
const only = flag("--only", null)?.split(",");
const [out] = args;
mkdirSync(out, { recursive: true });
const FRAMES = "/Users/adam/.t3/projects/glass/frames/input";
const SIZES = { phone: [402, 874], pad: [1032, 1376] };
const DEVICE = { phone: "phone", pad: "padFull" };

const sceneOf = (file, device) => {
  const scene = JSON.parse(readFileSync(`${FRAMES}/scenes/${file}.json`, "utf8"));
  scene.device = DEVICE[device];
  if (!containers) Object.assign(scene, { container: "none", nav: 0 });
  return scene;
};

const jobs = [];
for (const device of ["phone", "pad"]) {
  for (const scheme of ["light", "dark"]) {
    for (const name of ["fields", "multis", "editors", "editors2", "alone", "filled", ...(containers ? ["list"] : [])]) {
      const file = `${device}-${name}-${scheme}`;
      let scene;
      try {
        scene = sceneOf(file, device);
      } catch {
        scene = sceneOf(`phone-${name}-${scheme}`, device);
      }
      jobs.push({ name: file, device, scene });
    }
  }
}
const states = JSON.parse(readFileSync(`${FRAMES}/states.json`, "utf8"));
for (const [name, st] of Object.entries(states)) {
  const device = name.split("-")[0];
  if (!SIZES[device]) continue;
  jobs.push({ name, device, scene: sceneOf(name, device), state: st });
  if (st.verb === "select" && name.includes("select8") || name.includes("multisel")) jobs.push({ name: name.replace("state-", "state-touched-"), device, scene: sceneOf(name, device), state: { ...st, touched: true } });
}
for (const device of ["phone", "pad"]) {
  for (const scheme of ["light", "dark"]) {
    jobs.push({ name: `${device}-state-reveal-${scheme}`, device, scene: sceneOf(`${device}-state-secure-${scheme}`, device), state: { row: 2, verb: "type", text: "abc" } });
    jobs.push({ name: `${device}-state-revealfirst-${scheme}`, device, scene: sceneOf(`${device}-state-secure-${scheme}`, device), state: { row: 2, verb: "type", text: "a" } });
  }
}
const all = jobs.filter((j) => !only || only.some((o) => j.name.includes(o)));

const browser = await chromium.launch({ channel: "chrome", headless: false, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000", "--window-size=600,1000"] });
const pages = {};
async function pageFor(dsf) {
  if (pages[dsf]) return pages[dsf];
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: dsf });
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.waitForFunction(() => typeof window.__setInputScene === "function");
  pages[dsf] = page;
  return page;
}

for (const job of all) {
  const page = await pageFor(job.device === "pad" ? 2 : 3);
  const [w, h] = SIZES[job.device];
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(() => document.activeElement?.blur());
  await page.mouse.move(2, 2);
  await page.evaluate((s) => window.__setInputScene(s), job.scene);
  await page.waitForTimeout(700);
  await page.evaluate(() => document.fonts.ready);
  const st = job.state;
  if (st) {
    const box = await page.evaluate((i) => {
      const r = document.querySelectorAll(".glass-input__field")[i].getBoundingClientRect();
      return [r.x, r.y, r.width, r.height];
    }, st.row);
    await page.mouse.click(box[0] + 30, box[1] + Math.min(10, box[3] / 2));
    await page.waitForTimeout(250);
    if (st.verb === "type") {
      await page.keyboard.type(st.text, { delay: 60 });
      await page.waitForTimeout(100);
    } else {
      await page.evaluate(({ i, verb, n, touched }) => {
        const f = document.querySelectorAll(".glass-input__field")[i];
        f.setSelectionRange(verb === "caret" ? n : 0, n);
        f.closest(".glass-input").toggleAttribute("data-touched", !!touched);
      }, { i: st.row, verb: st.verb, n: st.n, touched: st.touched });
      await page.waitForTimeout(120);
    }
    await page.evaluate(() => {
      for (const c of document.querySelectorAll(".glass-input__caret")) {
        const a = c.getAnimations()[0];
        if (a) {
          a.pause();
          a.currentTime = 0;
        }
      }
    });
    await page.waitForTimeout(60);
  } else {
    await page.waitForTimeout(150);
  }
  await page.screenshot({ path: join(out, `${job.name}.png`) });
  if (st) await page.evaluate(() => document.activeElement?.blur());
}
writeFileSync(join(out, "jobs.json"), JSON.stringify(all.map((j) => j.name)));
console.log(all.length, "shots", out, browser.version());
await browser.close();
