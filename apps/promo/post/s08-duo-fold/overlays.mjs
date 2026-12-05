// Draws S08's caption and super as transparent 3840x2160 stills in Chromium, so their type matches the stage's.
//
//   node post/s08-duo-fold/overlays.mjs OUT_DIR
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] ?? join(here, "../../out/s08-duo-fold"));
mkdirSync(out, { recursive: true });
const font = (path) => `data:font/woff2;base64,${readFileSync(path).toString("base64")}`;
const mono = font(join(here, "JetBrainsMono-Medium.woff2"));
const inter = font(join(here, "../../../../packages/glass/fonts/Inter-SemiBold.woff2"));
const INK = "#4f4e4a";

const stills = {
  caption: `<text x="120" y="2052" font-family="Promo Mono" font-weight="500" font-size="44">&lt;TabView idiom="duo" /&gt;</text>`,
  super: `<text x="1920" y="2010" text-anchor="middle" font-family="Promo Inter" font-weight="600" font-size="56">Phone, tablet and foldable layouts.</text>`,
};

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 3840, height: 2160 }, deviceScaleFactor: 1 });
  for (const [name, text] of Object.entries(stills)) {
    await page.setContent(`<!doctype html><style>
@font-face { font-family: "Promo Mono"; font-weight: 500; src: url(${mono}) format("woff2"); }
@font-face { font-family: "Promo Inter"; font-weight: 600; src: url(${inter}) format("woff2"); }
html, body { margin: 0; background: transparent; }
svg { display: block; }
</style><svg width="3840" height="2160" viewBox="0 0 3840 2160" fill="${INK}" text-rendering="geometricPrecision">${text}</svg>`);
    await page.evaluate(async () => {
      await Promise.all([document.fonts.load('500 44px "Promo Mono"'), document.fonts.load('600 56px "Promo Inter"')]);
      await document.fonts.ready;
    });
    await page.screenshot({ path: join(out, `${name}.png`), omitBackground: true });
  }
} finally {
  await browser.close();
}
console.log(out);
