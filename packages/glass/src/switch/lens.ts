import { encodePng, thumbGainImage, thumbShadeImage } from "../engine/thumbLens";
import field from "./lens-field.json";
import { SWITCH_SIZE } from "./physics";

/**
 * The lifted thumb's optics, measured on the iOS 27.2 simulator with its track hidden (tools/switch/field.py, tone.py,
 * fit_shade.py), a pt of the lifted lens (58 x 38.33). There is no chromatic dispersion and no frost here (unlike the tab
 * bar's lens): every channel samples the same place, through one static filter, with a textured layer for the shade.
 * - the field is the sim's own, per pixel (lens-field.json, tools/switch/build_field.py, corrected for what Chrome does with
 *   it): outward along a normal between the capsule's and an ellipse's (gradientOvalization 0.5), inward over the outer
 *   ~1.5 pt (-4.5 pt at the rim, a thin mirrored strip), the most at ~5.5 pt in (3.9 pt), tapering to nothing on the spine;
 *   past the lifted size it's another (`over`: a stronger mirror, a third of the body), and under ~.7 of the lift another again (`small`: no mirror,
 *   a ramp to ~6 pt at 9 pt in), each a table by depth (build_field.py, from lens_field.py --fit: swl-field-*);
 * - `gain`: at every depth (every 0.5 pt) a light is added in inverse proportion to what is under it:
 *   out = in + gain (1 - luma), in levels and encoded luma: black gets it all, white none. 25 levels over the
 *   middle, 66 on the rim's bright line;
 * - `shade`: a layer of black at an alpha, multiplying everything, inside and out: the lens's shadow, a soft ring around a capsule below it, seen
 *   through the lens at the top and past it at the bottom: `amount` x gauss(distance from the ring / sigma);
 * - `outline`: a dark line just outside the lens, multiplied.
 */
export const SWITCH_OPTICS = {
  gain: [60, 66, 43, 32, 30, 29.5, 29, 28, 27, 26.5, 26, 25.5, 25, 25],
  /** A pixel's worth of softness (pt): iOS's magnified edges are smooth, Chrome's displacement takes the nearest pixel. */
  soft: 0.16,
  shade: {
    light: { amount: 0.081, shift: 6.82, inset: 1.57, sigmaOut: 3.64, sigmaIn: 3.83 },
    dark: { amount: 0.203, shift: 7.62, inset: 2, sigmaOut: 3.49, sigmaIn: 3.39 },
  },
  outline: { from: -0.7, to: 0, alpha: 0.2 },
};
export type SwitchOptics = typeof SWITCH_OPTICS;

/** The filter's box reaches this far (pt) past the lifted lens; it is clipped to the capsule. */
export const SWITCH_LENS_PAD = 4;
export const SWITCH_FROST_PAD = 16;
/** The shade's image reaches this far (pt) past the lifted lens: the shadow goes no farther. */
export const SWITCH_SHADE_MARGIN = 24;
const BLEED = 2;
/** Gain images hold gain / GAIN_SCALE; displacement images 0.5 + offset / MAP_SCALE. */
export const GAIN_SCALE = 80;
export const MAP_SCALE = field.scale;

export type SwitchMaps = { mapX: string; mapY: string; overX: string; overY: string; smallX: string; smallY: string; gain: string; shade: { light: string; dark: string } };
export type SwitchMapRequest = { optics: SwitchOptics };

/** In the worker (lens.worker.ts). */
export async function encodeSwitchMaps(optics: SwitchOptics): Promise<SwitchMaps> {
  const { liftedWidth: width, liftedHeight: height } = SWITCH_SIZE;
  const shade = (scheme: "light" | "dark") => thumbShadeImage(width, height, SWITCH_SHADE_MARGIN, optics.shade[scheme], optics.outline);
  const [gain, light, dark] = await Promise.all([thumbGainImage({ width, height, pad: SWITCH_LENS_PAD, bleed: BLEED }, optics.gain, GAIN_SCALE), shade("light"), shade("dark")].map(encodePng));
  return { mapX: field.mapX, mapY: field.mapY, overX: field.overX, overY: field.overY, smallX: field.smallX, smallY: field.smallY, gain, shade: { light, dark } };
}

const maps = new WeakMap<SwitchOptics, Promise<SwitchMaps>>();

/** The maps, drawn once for the page, in a worker. */
export function switchMaps(optics: SwitchOptics = SWITCH_OPTICS): Promise<SwitchMaps> {
  const known = maps.get(optics);
  if (known) return known;
  const made = new Promise<SwitchMaps>((resolve, reject) => {
    if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return reject(new Error("no worker"));
    const worker = new Worker(new URL("./lens.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<{ maps?: SwitchMaps; error?: string }>) => {
      worker.terminate();
      if (event.data.maps) resolve(event.data.maps);
      else reject(new Error(event.data.error));
    };
    worker.onerror = () => reject(new Error("switch lens worker failed"));
    worker.postMessage({ optics } satisfies SwitchMapRequest);
  });
  maps.set(optics, made);
  return made;
}

/** The filter's box and the shade's (pt). */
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
