import { encodePng, thumbFilter, thumbGainImage, thumbShadeImage } from "../engine/thumbLens";
import { GAIN_SCALE, SLIDER_OPTICS } from "../slider/lens";
import { COLOR } from "./metrics";

const PAD = 4;
const BLEED = 2;
const DSF = 3;
const SHADE_MARGIN = 24;
export const LENS_MAP_SCALE = 34;
export const LENS_BOX = COLOR.lens + 2 * PAD;
export const SHADE_BOX = COLOR.lens + 2 * SHADE_MARGIN;

export type ColorLensMaps = { filter: string; shade: { light: string; dark: string } };

function rimField(): [ImageData, ImageData] {
  const size = LENS_BOX + 2 * BLEED;
  const pw = Math.round(size * DSF);
  const mapX = new ImageData(pw, pw);
  const mapY = new ImageData(pw, pw);
  const radius = COLOR.lens / 2;
  const { edge, reach } = COLOR.lensRim;
  for (let j = 0; j < pw; j++) {
    const y = (j + 0.5) / DSF - size / 2;
    for (let i = 0; i < pw; i++) {
      const x = (i + 0.5) / DSF - size / 2;
      const r = Math.hypot(x, y);
      const t = Math.min(1, Math.max(0, (radius - r) / reach));
      const inward = r > 0 ? (edge * (1 - t) ** 2 * (1 + 2 * t)) / r : 0;
      const o = 4 * (j * pw + i);
      const lx = Math.round(255 * (0.5 - (inward * x) / LENS_MAP_SCALE));
      const ly = Math.round(255 * (0.5 - (inward * y) / LENS_MAP_SCALE));
      mapX.data[o] = mapX.data[o + 1] = mapX.data[o + 2] = lx;
      mapY.data[o] = mapY.data[o + 1] = mapY.data[o + 2] = ly;
      mapX.data[o + 3] = mapY.data[o + 3] = 255;
    }
  }
  return [mapX, mapY];
}

let made: Promise<ColorLensMaps> | null = null;

export function colorLens(): Promise<ColorLensMaps> {
  made ??= (async () => {
    if (typeof OffscreenCanvas === "undefined") throw new Error("no OffscreenCanvas");
    const d = COLOR.lens;
    const [mapX, mapY] = rimField();
    const shade = (scheme: "light" | "dark") => thumbShadeImage(d, d, SHADE_MARGIN, SLIDER_OPTICS.shade[scheme], SLIDER_OPTICS.outline);
    const [x, y, gain, light, dark] = await Promise.all([mapX, mapY, thumbGainImage({ width: d, height: d, pad: PAD, bleed: BLEED }, SLIDER_OPTICS.gain, GAIN_SCALE), shade("light"), shade("dark")].map(encodePng));
    const filter = thumbFilter({ id: "glass-color-lens", defsClass: "color-lens__defs", width: LENS_BOX, height: LENS_BOX, bleed: BLEED, maps: { mapX: x, mapY: y, gain }, mapScale: LENS_MAP_SCALE, gainScale: GAIN_SCALE, soft: SLIDER_OPTICS.soft, mapInverse: true });
    return { filter, shade: { light, dark } };
  })();
  return made;
}
