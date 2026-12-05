import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { PROMO, barsOf, beatsOf, fmtTime } from "./shots.mjs";

const fontUrl = (path) => `data:font/woff2;base64,${readFileSync(path).toString("base64")}`;
const INTER = join(PROMO, "../../packages/glass/fonts");
const FONTS = `
@font-face { font-family: "Promo Inter"; font-weight: 400; src: url(${fontUrl(join(INTER, "Inter-Regular.woff2"))}) format("woff2"); }
@font-face { font-family: "Promo Inter"; font-weight: 500; src: url(${fontUrl(join(INTER, "Inter-Medium.woff2"))}) format("woff2"); }
@font-face { font-family: "Promo Inter"; font-weight: 600; src: url(${fontUrl(join(INTER, "Inter-SemiBold.woff2"))}) format("woff2"); }
@font-face { font-family: "Promo Inter"; font-weight: 700; src: url(${fontUrl(join(INTER, "Inter-Bold.woff2"))}) format("woff2"); }
@font-face { font-family: "Promo Mono"; font-weight: 500; src: url(${fontUrl(join(PROMO, "post/s08-duo-fold/JetBrainsMono-Medium.woff2"))}) format("woff2"); }
html, body { margin: 0; }
body { font-family: "Promo Inter", system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
.mono { font-family: "Promo Mono", ui-monospace, monospace; font-weight: 500; }
`;

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function slateHtml(shot) {
  const n = shot.end - shot.start;
  return `<style>
body { width: 1920px; height: 1080px; background: #1c1c1b; color: #e9e8e3; position: relative; overflow: hidden; }
.k { position: absolute; left: 120px; top: 96px; font-size: 22px; font-weight: 600; letter-spacing: 0.14em; color: #85847e; }
.id { position: absolute; left: 112px; top: 300px; font-size: 300px; font-weight: 700; letter-spacing: -0.05em; line-height: 1; }
.name { position: absolute; left: 124px; top: 640px; font-size: 64px; font-weight: 600; letter-spacing: -0.02em; }
.tag { position: absolute; left: 124px; top: 740px; font-size: 36px; color: #b4b3ad; }
.range { position: absolute; left: 124px; bottom: 110px; font-size: 30px; font-weight: 500; color: #b4b3ad; font-variant-numeric: tabular-nums; }
.range b { color: #e9e8e3; font-weight: 600; }
</style>
<div class="k">ROUGH CUT SLATE: SHOT NOT BUILT</div>
<div class="id">${esc(shot.id)}</div>
<div class="name">${esc(shot.name)}</div>
${shot.tag ? `<div class="tag mono">${esc(shot.tag)}</div>` : ""}
<div class="range"><b>Frames ${shot.start}-${shot.end}</b> (${n} frames) &nbsp; ${fmtTime(shot.start)}-${fmtTime(shot.end)} s &nbsp; bars ${barsOf(shot)} &nbsp; beats ${beatsOf(shot)}</div>`;
}

// Layout 960x540 at 4x, as section 2 specifies for S11. Without a scene, the glass
// circle is drawn as a faint wash under the ink ring that section 4D draws on anyway.
function endCardHtml(step) {
  const discX = 230;
  const glassX = discX + 69;
  const show = (i) => (step >= i ? "visible" : "hidden");
  return `<style>
body { width: 960px; height: 540px; background: #f3f2ee; color: #121211; position: relative; overflow: hidden; }
svg.mark { position: absolute; left: 0; top: 0; }
.lock { position: absolute; left: ${glassX + 80 + 36}px; top: 270px; transform: translateY(-50%); }
.t1 { font-size: 52px; font-weight: 700; letter-spacing: -0.04em; line-height: 1.05; }
.t2 { font-size: 24px; font-weight: 500; color: #4f4e4a; margin-top: 8px; }
.t3 { display: flex; align-items: center; gap: 18px; margin-top: 22px; }
.btn { background: #ff5a1f; color: #fff; border-radius: 999px; padding: 10px 18px; font-size: 15px; }
.url { font-size: 20px; font-weight: 600; }
.fine { position: absolute; left: 0; right: 0; bottom: 20px; text-align: center; font-size: 10px; line-height: 1.45; color: #85847e; }
</style>
<svg class="mark" width="960" height="540" viewBox="0 0 960 540">
  <circle cx="${discX}" cy="270" r="80" fill="#ff5a1f" />
  <circle cx="${glassX}" cy="270" r="80" fill="rgba(255,255,255,0.18)" />
  <circle cx="${glassX}" cy="270" r="80" fill="none" stroke="#121211" stroke-width="23" />
</svg>
<div class="lock">
  <div class="t1" style="visibility:${show(1)}">@adamexu/glass</div>
  <div class="t2" style="visibility:${show(2)}">Liquid Glass for React.</div>
  <div class="t3" style="visibility:${show(3)}"><span class="btn mono">npm i @adamexu/glass</span><span class="url">glass.axu.dev</span></div>
</div>
<div class="fine" style="visibility:${show(4)}">Everything you just saw is the library, rendered in Chromium.<br>For Chromium browsers and Electron. MIT licensed. Not affiliated with Apple.</div>`;
}

const captionHtml = ({ text, color }) => `<style>html, body { background: transparent; }</style>
<svg width="3840" height="2160" viewBox="0 0 3840 2160" style="display:block" text-rendering="geometricPrecision">
<text x="120" y="2052" fill="${color}" font-family="Promo Mono" font-weight="500" font-size="44">${esc(text)}</text></svg>`;

export async function withBrowser(fn) {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    return await fn(browser);
  } finally {
    await browser.close();
  }
}

async function shoot(browser, { html, width, height, scale, path, transparent = false }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>${FONTS}</style>${html}`);
  await page.evaluate(async () => {
    await Promise.all(
      ["400", "500", "600", "700"].map((w) => document.fonts.load(`${w} 20px "Promo Inter"`)).concat(document.fonts.load('500 20px "Promo Mono"')),
    );
    await document.fonts.ready;
  });
  await page.screenshot({ path, omitBackground: transparent, fullPage: true });
  await page.close();
}

export const renderSlate = (browser, shot, path) => shoot(browser, { html: slateHtml(shot), width: 1920, height: 1080, scale: 2, path });
export const renderEndCard = (browser, step, path) => shoot(browser, { html: endCardHtml(step), width: 960, height: 540, scale: 4, path });
export const renderCaption = (browser, caption, path) =>
  shoot(browser, { html: captionHtml(caption), width: 3840, height: 2160, scale: 1, path, transparent: true });

export async function renderContactSheet(browser, cells, columns, path) {
  const html = `<style>
body { background: #121211; color: #e9e8e3; padding: 24px; width: ${columns * 400 + (columns - 1) * 12}px; display: inline-block; }
h1 { font-size: 20px; font-weight: 600; margin: 0 0 16px; }
.grid { display: grid; grid-template-columns: repeat(${columns}, 400px); gap: 16px 12px; }
img { width: 400px; height: 225px; display: block; }
.l { font-size: 13px; margin-top: 5px; font-variant-numeric: tabular-nums; display: flex; justify-content: space-between; }
.l span:last-child { color: #85847e; }
</style>
<h1>@adamexu/glass promo rough cut: one thumbnail per bar, bar start frame (2760 frames, 60 fps, 120 BPM)</h1>
<div class="grid">${cells
    .map(
      (c) => `<div><img src="data:image/png;base64,${readFileSync(c.image).toString("base64")}">
<div class="l"><span>${esc(c.label)}</span><span>${esc(c.note)}</span></div></div>`,
    )
    .join("")}</div>`;
  await shoot(browser, { html, width: columns * 400 + (columns - 1) * 12 + 48, height: 400, scale: 1, path });
}
