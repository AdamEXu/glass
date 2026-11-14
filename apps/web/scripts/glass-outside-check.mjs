// Real-Chrome (headed, GPU) check that glass leaves the backdrop untouched
// outside its shape: compares each case with the same page at variant=identity
// and reports the largest channel difference more than PAD pt outside the shape.
//
//   node scripts/glass-outside-check.mjs [--profile system|srgb] [--base URL] [--prefix /lab/glass]
import { chromium } from "playwright";

const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const profile = arg("--profile", "system");
const base = arg("--base", "http://127.0.0.1:3210");
const prefix = arg("--prefix", "/lab/glass");
const PAD = 12; // outline + shadow reach (pt)
const cases = [
  "shape=circle&x=161&y=400&w=80&h=80",
  "shape=circle&x=161&y=400&w=80&h=80&backdrop=%23000000",
  "x=51&y=500&w=300&h=52",
  "x=51&y=500&w=300&h=52&scheme=dark",
  "x=51&y=500&w=300&h=52&variant=clear",
  "shape=rect&radius=24&x=60&y=300&w=200&h=120&tint=%230088ff",
];
const browser = await chromium.launch({
  channel: "chrome",
  headless: false,
  ignoreDefaultArgs: profile === "system" ? ["--force-color-profile=srgb"] : [],
  args: ["--window-position=-3000,-3000"],
});
const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 2 });
const grab = async (query) => {
  await page.goto(`${base}${prefix}?${query}`, { waitUntil: "networkidle" });
  // The glass's own shadow (a soft CSS layer, as iOS draws one) is meant to change what's outside; this checks the filters.
  await page.addStyleTag({ content: ".glass-effect { box-shadow: none !important; }" });
  await page.waitForFunction(() => document.querySelector(".glass-effect")?.dataset.ready === "true");
  await page.waitForTimeout(500);
  return page.evaluate(async (png) => png, (await page.screenshot()).toString("base64"));
};
let worst = 0;
for (const query of cases) {
  const glass = await grab(query);
  const bare = await grab(`${query}&variant=identity`);
  const p = new URLSearchParams(query);
  const box = { x: +(p.get("x") ?? 51), y: +(p.get("y") ?? 798), w: +(p.get("w") ?? 300), h: +(p.get("h") ?? 52) };
  const result = await page.evaluate(
    async ([a, b, box, pad]) => {
      const load = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = `data:image/png;base64,${s}`; });
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      const c = new OffscreenCanvas(ia.width, ia.height).getContext("2d", { colorSpace: "srgb" });
      c.drawImage(ia, 0, 0); const da = c.getImageData(0, 0, ia.width, ia.height).data;
      c.drawImage(ib, 0, 0); const db = c.getImageData(0, 0, ia.width, ia.height).data;
      const s = ia.width / 402;
      let max = 0, count = 0;
      for (let y = Math.floor((box.y - 40) * s); y < (box.y + box.h + 40) * s; y++)
        for (let x = Math.max(0, Math.floor((box.x - 40) * s)); x < Math.min(ia.width, (box.x + box.w + 40) * s); x++) {
          const inside = x >= (box.x - pad) * s && x < (box.x + box.w + pad) * s && y >= (box.y - pad) * s && y < (box.y + box.h + pad) * s;
          if (inside) continue;
          const i = (y * ia.width + x) * 4;
          const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
          if (d > 0) count++;
          max = Math.max(max, d);
        }
      return { max, count };
    },
    [glass, bare, box, PAD],
  );
  worst = Math.max(worst, result.max);
  console.log(`${query}: max diff outside ${result.max}, ${result.count} px differ`);
}
console.log(`${await browser.version()} profile=${profile}: worst ${worst}`);
await browser.close();
process.exit(worst > 1 ? 1 : 0);
