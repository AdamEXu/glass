import { runJob } from "../engine/pool";
import { encodePng, thumbGainImage, thumbShadeImage } from "../engine/thumbLens";
import field from "./lens-field.json";
import { SLIDER_SIZE } from "./physics";

/**
 * The Slider's lifted thumb, measured on iOS, in pt of the lifted lens. Unlike the Toggle's, its field is the rim alone: a
 * mirror inward, -7 pt at the edge, gone ~6 pt in, nothing over the middle, and it stays that way while the lens grows and
 * shrinks. `gain` and `shade` work as on the Toggle.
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

export async function encodeSliderMaps(optics: SliderOptics): Promise<SliderMaps> {
  const { liftedWidth: width, liftedHeight: height } = SLIDER_SIZE;
  const shade = (scheme: "light" | "dark") => thumbShadeImage(width, height, SLIDER_SHADE_MARGIN, optics.shade[scheme], optics.outline);
  const [gain, light, dark] = await Promise.all([thumbGainImage({ width, height, pad: SLIDER_LENS_PAD, bleed: BLEED }, optics.gain, GAIN_SCALE), shade("light"), shade("dark")].map(encodePng));
  return { mapX: field.mapX, mapY: field.mapY, gain, shade: { light, dark } };
}

let maps: Promise<SliderMaps> | null = null;

export function sliderMaps(optics: SliderOptics = SLIDER_OPTICS): Promise<SliderMaps> {
  maps ??= runJob("sliderLens", { optics }, { urgent: true }).result;
  return maps;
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
