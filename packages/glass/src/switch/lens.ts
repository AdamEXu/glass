import { runJob } from "../engine/pool";
import { encodePng, thumbGainImage, thumbShadeImage } from "../engine/thumbLens";
import field from "./lens-field.json";
import { SWITCH_SIZE } from "./physics";

/**
 * The lifted thumb's optics, measured on iOS, in pt of the lifted lens. No dispersion and no frost: every channel samples
 * the same place through one static filter. The field (lens-field.json) has three maps by lift: the lifted lens's, `over`
 * past the lifted size and `small` below it.
 * - `gain`: per 0.5 pt of depth, light added in inverse proportion to what is under it, out = in + gain (1 - luma), in levels.
 * - `shade`: black multiplied over everything, a soft ring around a capsule below the lens: `amount` x gauss(distance / sigma).
 * - `outline`: a dark line just outside the lens, multiplied.
 */
export const SWITCH_OPTICS = {
  gain: [60, 66, 43, 32, 30, 29.5, 29, 28, 27, 26.5, 26, 25.5, 25, 25],
  /** pt of blur: iOS's magnified edges are smooth, Chrome's displacement takes the nearest pixel. */
  soft: 0.16,
  shade: {
    light: { amount: 0.081, shift: 6.82, inset: 1.57, sigmaOut: 3.64, sigmaIn: 3.83 },
    dark: { amount: 0.203, shift: 7.62, inset: 2, sigmaOut: 3.49, sigmaIn: 3.39 },
  },
  outline: { from: -0.7, to: 0, alpha: 0.2 },
};
export type SwitchOptics = typeof SWITCH_OPTICS;

export const SWITCH_LENS_PAD = 4;
export const SWITCH_FROST_PAD = 16;
export const SWITCH_SHADE_MARGIN = 24;
const BLEED = 2;
/** Gain images hold gain / GAIN_SCALE; displacement images 0.5 + offset / MAP_SCALE. */
export const GAIN_SCALE = 80;
export const MAP_SCALE = field.scale;

export type SwitchMaps = { mapX: string; mapY: string; overX: string; overY: string; smallX: string; smallY: string; gain: string; shade: { light: string; dark: string } };
export type SwitchMapRequest = { optics: SwitchOptics };

export async function encodeSwitchMaps(optics: SwitchOptics): Promise<SwitchMaps> {
  const { liftedWidth: width, liftedHeight: height } = SWITCH_SIZE;
  const shade = (scheme: "light" | "dark") => thumbShadeImage(width, height, SWITCH_SHADE_MARGIN, optics.shade[scheme], optics.outline);
  const [gain, light, dark] = await Promise.all([thumbGainImage({ width, height, pad: SWITCH_LENS_PAD, bleed: BLEED }, optics.gain, GAIN_SCALE), shade("light"), shade("dark")].map(encodePng));
  return { mapX: field.mapX, mapY: field.mapY, overX: field.overX, overY: field.overY, smallX: field.smallX, smallY: field.smallY, gain, shade: { light, dark } };
}

let maps: Promise<SwitchMaps> | null = null;

export function switchMaps(optics: SwitchOptics = SWITCH_OPTICS): Promise<SwitchMaps> {
  maps ??= runJob("switchLens", { optics }, { urgent: true }).result;
  return maps;
}

export const SWITCH_LENS_BOX = {
  width: SWITCH_SIZE.liftedWidth + 2 * SWITCH_LENS_PAD,
  height: SWITCH_SIZE.liftedHeight + 2 * SWITCH_LENS_PAD,
  bleed: BLEED,
};
/** The frost's box: Chrome's backdrop blur reads no farther than its own box. */
export const SWITCH_FROST_BOX = {
  width: SWITCH_SIZE.liftedWidth + 2 * SWITCH_FROST_PAD,
  height: SWITCH_SIZE.liftedHeight + 2 * SWITCH_FROST_PAD,
};
export const SWITCH_SHADE_BOX = {
  width: SWITCH_SIZE.liftedWidth + 2 * SWITCH_SHADE_MARGIN,
  height: SWITCH_SIZE.liftedHeight + 2 * SWITCH_SHADE_MARGIN,
};
