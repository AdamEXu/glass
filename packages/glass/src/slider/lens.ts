import { encodePng, thumbGainImage, thumbShadeImage } from "../engine/thumbLens";
import field from "./lens-field.json";
import { SLIDER_SIZE } from "./physics";

/**
 * The Slider's lifted thumb: the same liquid lens as the Toggle's but with other optics, measured on the iOS 27.2 simulator with
 * its track hidden (tools/slider/stills.py, gain.py, fit_shade.py, swell_field.py), a pt of the lifted lens (57.35 x 37.2):
 * - the field (lens-field.json, the sim's own per pixel): nothing over the flat middle, a strong mirror around the rim: inward, -7 pt at
 *   the edge, tapering to nothing at ~6 pt in. Lines curl up around the rim instead of bulging across the lens as on the Toggle.
 * - while it grows and shrinks the field stays the rim alone (rel-pressfield, rel-field: nothing around the axis at any moment; an earlier second map, "outward over the body", split the bar).
 * - `gain`: per 0.5 pt of depth, as on the Toggle, with a stronger rim.
 * - `shade`: the same shadow as the Toggle's, a soft ring around a capsule below the lens.
 */
export const SLIDER_OPTICS = {
  gain: [76, 62, 36.5, 34.5, 32, 31, 29.5, 28.7, 27.8, 27.4, 26.8, 26.4, 26.3, 26, 25],
  soft: 0.16,
  shade: {
    light: { amount: 0.081, shift: 6.73, inset: 1.61, sigmaOut: 3.64, sigmaIn: 3.84 },
    dark: { amount: 0.203, shift: 7.53, inset: 2.06, sigmaOut: 3.5, sigmaIn: 3.39 },
  },
  outline: { from: -0.7, to: 0, alpha: 0.2 },
};
export type SliderOptics = typeof SLIDER_OPTICS;

export const SLIDER_LENS_PAD = 4;
export const SLIDER_FROST_PAD = 16;
export const SLIDER_SHADE_MARGIN = 24;
const BLEED = 2;
export const GAIN_SCALE = 80;
export const MAP_SCALE = field.scale;

export type SliderMaps = { mapX: string; mapY: string; gain: string; shade: { light: string; dark: string } };
export type SliderMapRequest = { optics: SliderOptics };

/** In the worker (lens.worker.ts). */
export async function encodeSliderMaps(optics: SliderOptics): Promise<SliderMaps> {
  const { liftedWidth: width, liftedHeight: height } = SLIDER_SIZE;
  const shade = (scheme: "light" | "dark") => thumbShadeImage(width, height, SLIDER_SHADE_MARGIN, optics.shade[scheme], optics.outline);
  const [gain, light, dark] = await Promise.all([thumbGainImage({ width, height, pad: SLIDER_LENS_PAD, bleed: BLEED }, optics.gain, GAIN_SCALE), shade("light"), shade("dark")].map(encodePng));
  return { mapX: field.mapX, mapY: field.mapY, gain, shade: { light, dark } };
}

const maps = new WeakMap<SliderOptics, Promise<SliderMaps>>();

/** The maps, drawn once for the page, in a worker. */
export function sliderMaps(optics: SliderOptics = SLIDER_OPTICS): Promise<SliderMaps> {
  const known = maps.get(optics);
  if (known) return known;
  const made = new Promise<SliderMaps>((resolve, reject) => {
    if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return reject(new Error("no worker"));
    const worker = new Worker(new URL("./lens.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<{ maps?: SliderMaps; error?: string }>) => {
      worker.terminate();
      if (event.data.maps) resolve(event.data.maps);
      else reject(new Error(event.data.error));
    };
    worker.onerror = () => reject(new Error("slider lens worker failed"));
    worker.postMessage({ optics } satisfies SliderMapRequest);
  });
  maps.set(optics, made);
  return made;
}

export const SLIDER_LENS_BOX = {
  width: SLIDER_SIZE.liftedWidth + 2 * SLIDER_LENS_PAD,
  height: SLIDER_SIZE.liftedHeight + 2 * SLIDER_LENS_PAD,
  bleed: BLEED,
};
export const SLIDER_FROST_BOX = {
  width: SLIDER_SIZE.liftedWidth + 2 * SLIDER_FROST_PAD,
  height: SLIDER_SIZE.liftedHeight + 2 * SLIDER_FROST_PAD,
};
export const SLIDER_SHADE_BOX = {
  width: SLIDER_SIZE.liftedWidth + 2 * SLIDER_SHADE_MARGIN,
  height: SLIDER_SIZE.liftedHeight + 2 * SLIDER_SHADE_MARGIN,
};
