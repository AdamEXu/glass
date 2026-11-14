import { edgeDistance } from "../engine/shape";
import lift from "./lens-lift.json";

/**
 * The tab bar's liquid lens (UIKit `_UILiquidLensView`): clear glass over the
 * bar that refracts everything under it, the bar's own glass, its rims, the
 * bare backdrop past them, and the glyphs, with no frost, and a copy of the
 * tab buttons magnified in it. How strong it is follows one "lift" (0 at rest,
 * 1 lifted), measured on iOS 27.2 as the magnified copy's scale (1 → 1.16):
 * rising over ~330 ms from touch-down, falling over ~250 ms from lift-off; a
 * tap rises the same way and starts falling ~305 ms after touch-down
 * (tools/tabfix/lift_curves.py over the audit's traces).
 */
export const LENS_MAGNIFY = 0.16;

const read = (values: number[], at: number) => {
  const x = Math.max(0, at) / lift.step;
  const i = Math.min(Math.floor(x), values.length - 1);
  const next = Math.min(i + 1, values.length - 1);
  return values[i] + (values[next] - values[i]) * Math.min(1, x - i);
};

/** When a tap's lift peaks (ms after touch-down): it falls from there. */
export const TAP_LIFT_PEAK = lift.tap.indexOf(Math.max(...lift.tap)) * lift.step;

/**
 * How much of the lens's glass shows (its refraction, rim and shadow), at
 * `lift`, `rising` or falling: iOS's glass comes up behind the lift (frame
 * by frame, tools/lensfix/swell_strip.py: still the gray pill at 66 ms, faint
 * at 99, all of it by 132: lift 0.35 → 0.7) and is gone before it falls:
 * a tap's within ~100 ms of its peak (lift 0.87 → 0.72), a press's ~120 ms
 * after lift-off (lift 0.65 → 0.35; still up 87 ms after a 50 ms touch's
 * lift-off, gone at 120), the gray fill showing while the copy is still
 * magnified.
 */
export function lensGlass(value: number, rising: boolean, tap = false): number {
  const u = rising ? (value - 0.35) / 0.35 : tap ? (value - 0.72) / 0.15 : (value - 0.35) / 0.3;
  const v = Math.min(1, Math.max(0, u));
  return v * v * (3 - 2 * v);
}

/** A tap's lift, `elapsed` ms after its touch-down. */
export const tapLift = (elapsed: number) => read(lift.tap, elapsed);
/** A press's lift `elapsed` ms after touch-down. */
export const pressLift = (elapsed: number) => read(lift.press, elapsed);
/** After lift-off at `from`, `elapsed` ms on. */
export const releaseLift = (from: number, elapsed: number) => from * read(lift.release, elapsed);
/** When a tap's lift has fallen to nothing (ms after touch-down). */
export const TAP_LIFT_DURATION = lift.tap.length * lift.step;
export const RELEASE_LIFT_DURATION = lift.release.length * lift.step;

/**
 * The refraction, measured on the iOS 27.2 simulator by phase shifting
 * (tools/lensfix: bulge_specs.py, field.py, profile.py; frames/progress/lens-bulge-*.png):
 * sinusoids of 40 pt in x and in y, four phases a quarter apart, behind a
 * still lifted lens and at rest; the phase at every pixel says where it
 * samples from, the rest field (the platter's own refraction) taken off.
 * - `profile` (along the axes) and `profileDiagonal` (the 45° corners, weaker and
 *   without the fold; between them by sin²2θ of the rim's direction): how far outward the lens samples (pt), along the normal from
 *   the capsule's spine, every `profileStep` pt of depth in from the rim (of a
 *   lens `profileHeight` pt tall; scaled with it). In the outer ~1.7 pt it
 *   samples inward (−3.2 pt at 0.5 pt in: a thin mirrored strip, which turns
 *   the page past the platter into near-vertical rainbow smears; band_profile.py,
 *   six shots), then a steep rise (a thin strip 1-3 pt in is magnified many
 *   times: what crosses the rim curls around it), the most ~6 pt in (3.9 pt), then a long taper to
 *   nothing at the middle: the ends of the lens shrink what they show ~14%,
 *   the middle shows it 1:1. Fit so Chrome's result matches iOS's (it comes out
 *   short of the map near the rim): mean error 0.05 pt, worst 0.2 (refit.py);
 * - the glyph copy has a field of its own (it is drawn over the glass, not
 *   refracted by it): `copySource`, the depth it shows `profileStep` · i pt in from
 *   the rim: a strip ~8.9 pt in across the outer ~7 pt, magnified hard toward
 *   the rim, easing into 1:1 by ~13 pt. Fit to where iOS's copy glyphs land
 *   (copy_spline.py, four runs: the radio icon's dot dragged out to the rim, the
 *   book strokes merged into a blob);
 * - the colours part along (n_y, n_x), the normal with its components swapped
 *   (per-channel phase, dispersion_field.py): red samples `dispersionAlong` · n_y
 *   in x and `dispersionAcross` · n_x in y from green, blue the opposite, each by
 *   depth (every 1 pt from 0.5 pt in; nothing past 14). Along the rim at the top
 *   and bottom (edges in the band split sideways into a rainbow, and over
 *   black the band stays black) and at the ends, but along the normal on the 45°
 *   corners: the separate green, red and blue arcs there, even over plain backdrops;
 * - a thin rim line, `outlineWidth` pt inside the edge: iOS's is no overlay but |under − `outlineGray`| (black 0 → 53; gray 122 → 59;
 *   white 254 → 191; pink 254,143,171 → 186,78,101: it lights black and darkens the rest), a difference blend; and inside
 *   it a thin-film ring (`film`: colours at an alpha by depth, pt): over white
 *   iOS's rim goes magenta (G −19) just inside the outline, then yellow
 *   (B −24) by ~1.7 pt, gone by ~2.7; over gray it lightens in those colours;
 * - two shades, measured as ratios against the web's own: darker by `topShade` down from the top edge (over white and gray alike, none at the
 *   bottom), and by `sideShade` in from the ends (black over the refraction, in the film's image);
 * - the whole lens blurred by `softness` pt (across, down): iOS samples the
 *   magnified rim smoothly and its spectrum is continuous, Chrome's
 *   displacement takes the nearest pixel of three samples; the copy's band by
 *   `copySoftness` out to `softWidth`, fading by `softFade`.
 * In pt of the lifted lens.
 */
export const LENS_OPTICS = {
  profile: [
    -5.43, -5.07, -2.6, 0.16, 2.02, 2.31, 2.83, 3.35, 3.8, 4.04, 4.19, 4.31, 4.36, 4.25, 4.05, 3.83, 3.66, 3.54,
    3.39, 3.19, 2.96, 2.68, 2.42, 2.31, 2.35, 2.38, 2.33, 2.2, 2.12, 2.03, 1.92, 1.82, 1.77, 1.69, 1.58, 1.46, 1.4,
    1.39, 1.3, 1.2, 1.09, 1.02, 1, 0.95, 0.89, 0.84, 0.81, 0.79, 0.77, 0.73, 0.65, 0.54, 0.41, 0.35, 0.35, 0.34,
    0.34, 0.33, 0.28, 0.18, 0.12, 0.2, 0.19, 0.16, 0.13, 0.12, 0.1, 0.07, 0.04, 0.02, 0.01, 0.01, 0,
  ],
  profileDiagonal: [
    -4.88, -3.67, -1.1, 0.89, 1.98, 1.79, 2.02, 2.45, 2.97, 3.18, 2.99, 2.89, 3.38, 4.02, 4.23, 4.03, 3.63, 3.74,
    4.84, 5.9, 6, 5.45, 4.89, 4.42, 4, 3.65, 3.39, 3.1, 2.84, 2.61, 2.43, 2.25, 2.13, 2, 1.86, 1.7, 1.57, 1.5, 1.44,
    1.38, 1.26, 1.17, 1.09, 0.98, 0.89, 0.84, 0.84, 0.85, 0.82, 0.77, 0.67, 0.53, 0.47, 0.49, 0.55, 0.58, 0.59,
    0.52, 0.43, 0.32, 0.2, 0.2, 0.19, 0.16, 0.13, 0.12, 0.1, 0.07, 0.04, 0.02, 0.01, 0.01, 0,
  ],
  profileStep: 0.5,
  profileHeight: 72.75,
  copySource: [
    8.87, 8.89, 8.91, 8.91, 8.91, 8.91, 8.91, 8.92, 8.92, 8.94, 8.95, 8.99, 9.05, 9.13, 9.21, 9.3, 9.42, 9.56, 9.72,
    9.96, 10.27, 10.64, 11.02, 11.46, 11.95, 12.47, 12.98, 13.48, 13.99, 14.49, 15, 15.5, 16, 16.5, 17, 17.5, 17.99,
    18.49, 18.98, 19.48, 19.98, 20.47, 20.97, 21.47, 21.97, 22.48, 22.98, 23.48, 23.98, 24.49, 24.99, 25.49, 26,
  ],
  dispersionAlong: [5.6, 4.7, 4.28, 3.9, 3.5, 3.1, 2.78, 2.35, 2.2, 1.66, 1.32, 0.98, 0.66, 0.36, 0],
  dispersionAcross: [1.5, 1.26, 1.13, 1.18, 1.18, 1.13, 1.03, 0.92, 0.79, 0.66, 0.51, 0.38, 0.27, 0.11, 0],
  outlineGray: 58,
  outlineGrayFlat: 46,
  outlineWidth: 0.85,
  sideShade: [0.06, 0.06, 0.05, 0.05, 0.04, 0.035, 0.025, 0.02, 0.015, 0.01, 0.008, 0.005, 0],
  topShade: [0.015, 0.022, 0.03, 0.047, 0.055, 0.063, 0.055, 0.04, 0.03, 0.02, 0.012, 0.008, 0.005, 0.003, 0],
  topShadeStep: 2,
  topShadeHeight: 79,
  film: [
    { at: 0.7, color: [255, 40, 255], alpha: 0.08 },
    { at: 1.2, color: [255, 120, 200], alpha: 0.08 },
    { at: 1.8, color: [255, 190, 60], alpha: 0.1 },
    { at: 2.4, color: [255, 255, 40], alpha: 0.08 },
    { at: 3.2, color: [120, 255, 255], alpha: 0 },
  ],
  softness: [1.6, 0.3],
  copySoftness: 0.7,
  /** The copy's map and band, pixels per point at most: its rim magnifies hard. */
  copyDensity: 1,
  /** Pt the flat top and bottom sample less far than the table says, out to this depth. */
  flatEase: [0, 0],
  softWidth: 9,
  softFade: 12,
};
export type LensOptics = typeof LENS_OPTICS;

/**
 * The iPad's lens, fit at its real size (tools/lensfix/pad_specs.py, LENS_PAD=1 field.py, profile.py, refit.py --pad). iOS's field doesn't scale with
 * the lens's height, so the phone's table scaled down fell short by a third (4.5 pt most against 3.0) with too deep an inward dip at the rim.
 */
export const PAD_LENS_OPTICS: LensOptics = {
  ...LENS_OPTICS,
  profileHeight: 54,
  topShadeHeight: 54,
  // Measured over white here: it peaks and ends sooner than the phone's.
  topShade: [0.015, 0.035, 0.043, 0.055, 0.063, 0.063, 0.047, 0.028, 0.012, 0.004, 0],
  copyDensity: 1.5,
  // Not the phone's strip: here the rim shows only ~3 pt in, 8 by 6 pt in (tools/scratch/copy_fit.py; its table laid one column of a title across the outer 6 pt, a black blob).
  copySource: [2.97, 3.31, 3.65, 4.06, 4.47, 5.12, 5.77, 6.31, 6.86, 7.30, 7.75, 7.96, 8.18, 8.20, 8.21, 8.55, 8.89, 9.20, 9.50, 9.80, 10.11, 10.53, 10.95, 11.36, 11.78, 12.33, 12.89, 13.45, 14.00, 14.50, 15.01, 15.51, 16.01, 16.52, 17.02, 17.52, 18.03, 18.53, 19.04, 19.54, 20.04, 20.55, 21.05, 21.50, 21.94, 22.39, 22.83, 23.28, 23.72, 24.16, 24.61, 25.05, 25.50],
  flatEase: [0.7, 6],
  profile: [
    -3.81, -2.77, 0.14, 2.55, 3.3, 3.79, 4.22, 4.68, 5.03, 5.16, 5.09, 4.89, 4.61, 4.31, 3.99, 3.66, 3.35, 3.15,
    3.11, 3.07, 2.89, 2.62, 2.44, 2.34, 2.19, 1.93, 1.75, 1.72, 1.72, 1.68, 1.66, 1.67, 1.61, 1.46, 1.36, 1.35,
    1.34, 1.28, 1.16, 1.02, 0.9, 0.82, 0.77, 0.74, 0.74, 0.78, 0.86, 0.93, 0.95, 0.91, 0.83, 0.73, 0.64, 0.58, 0.55,
    0.54, 0.53, 0.51, 0.46, 0.39, 0.31, 0.24, 0.19, 0.16, 0.14, 0.12, 0.1, 0.07, 0.04, 0.02, 0.01, 0.01, 0,
  ],
  profileDiagonal: [
    -1.94, -0.25, 1.93, 2.8, 2.84, 2.83, 2.9, 3.07, 3.24, 3.3, 3.34, 3.49, 3.67, 3.71, 3.4, 2.74, 2.26, 2.76, 4.24,
    5.75, 6.33, 5.86, 4.92, 4.02, 3.34, 2.85, 2.53, 2.38, 2.31, 2.24, 2.18, 2.11, 1.99, 1.82, 1.63, 1.48, 1.4, 1.37,
    1.3, 1.23, 1.16, 1.06, 0.97, 0.94, 0.99, 1.01, 0.93, 0.82, 0.78, 0.79, 0.8, 0.77, 0.75, 0.77, 0.8, 0.83, 0.82,
    0.77, 0.68, 0.57, 0.42, 0.28, 0.2, 0.16, 0.14, 0.12, 0.1, 0.07, 0.04, 0.02, 0.01, 0.01, 0,
  ],
};

/** How much black the lens lays over what it shows at the ends `depth` pt in from the rim (`sideShade`, every 1 pt from 1 pt). */
function lensSideShade(depth: number, optics: LensOptics, height: number) {
  const x = (depth * optics.topShadeHeight) / height - 1;
  const table = optics.sideShade;
  if (x <= 0) return table[0];
  const i = Math.floor(x);
  if (i >= table.length - 1) return 0;
  return table[i] + (table[i + 1] - table[i]) * (x - i);
}

/** How much black the lens lays over what it shows `y` pt below its top edge (`topShade`, every `topShadeStep` pt from 1 pt, ×0.94 at its most). */
function lensTopShade(y: number, optics: LensOptics, height: number) {
  const x = ((y * optics.topShadeHeight) / height - 1) / optics.topShadeStep;
  if (x <= 0) return optics.topShade[0];
  const i = Math.floor(x);
  const table = optics.topShade;
  if (i >= table.length - 1) return 0;
  return table[i] + (table[i + 1] - table[i]) * (x - i);
}

/** How far outward the lens samples (green) `t` pt in from its rim, for a lens `height` pt tall (pt). */
export function lensDisplacement(t: number, optics: LensOptics = LENS_OPTICS, height = optics.profileHeight, diagonal = 0): number {
  if (t <= 0) return 0;
  const k = height / optics.profileHeight;
  const x = t / k / optics.profileStep;
  const i = Math.floor(x);
  const a = optics.profile;
  const b = optics.profileDiagonal;
  if (i >= a.length - 1) return 0;
  const u = x - i;
  return k * (a[i] + (a[i + 1] - a[i]) * u + diagonal * (b[i] + (b[i + 1] - b[i]) * u - a[i] - (a[i + 1] - a[i]) * u));
}

/** How far outward the glyph copy samples `t` pt in from the rim, for a lens `height` pt tall (pt; negative: inward). */
export function lensCopyDisplacement(t: number, optics: LensOptics = LENS_OPTICS, height = optics.profileHeight): number {
  if (t <= 0) return 0;
  const k = height / optics.profileHeight;
  const x = t / k / optics.profileStep;
  const i = Math.floor(x);
  const table = optics.copySource;
  if (i >= table.length - 1) return 0;
  return k * (x * optics.profileStep - (table[i] + (table[i + 1] - table[i]) * (x - i)));
}

/** A dispersion table's value `t` pt in from the rim, for a lens `height` pt tall (pt). */
export function lensDispersion(t: number, table: number[], optics: LensOptics = LENS_OPTICS, height = optics.profileHeight): number {
  if (t <= 0) return 0;
  const k = height / optics.profileHeight;
  const x = t / k - 0.5;
  if (x <= 0) return k * table[0];
  const i = Math.floor(x);
  if (i >= table.length - 1) return 0;
  return k * (table[i] + (table[i + 1] - table[i]) * (x - i));
}

/** The thin-film ring's colour and alpha `t` pt in from the rim. */
function filmAt(t: number, optics: LensOptics): [number, number, number, number] {
  const stops = optics.film;
  if (t <= stops[0].at || t >= stops[stops.length - 1].at) return [0, 0, 0, 0];
  let n = 0;
  while (stops[n + 1].at < t) n++;
  const a = stops[n];
  const b = stops[n + 1];
  const u = (t - a.at) / (b.at - a.at);
  const lerp = (x: number, y: number) => x + (y - x) * u;
  return [lerp(a.color[0], b.color[0]), lerp(a.color[1], b.color[1]), lerp(a.color[2], b.color[2]), lerp(a.alpha, b.alpha)];
}

/**
 * How far from 0.5 a map's level goes at the field's reach. The P3 display's inverse (TabBar.tsx) clips a level pair past about
 * this, on a diagonal: 0.316 and 0.684 just stay in gamut. At lens sizes a level is about 0.12 pt.
 */
const MAP_SPAN = 0.26;

/** The lens's box reaches this far (pt) past its shape: nothing it shows comes from farther out. */
export const LENS_MARGIN = 8;
/** The maps reach this far (pt) past the lens's box: its edge pixels are the maps' own, not blended with transparent. */
export const LENS_BLEED = 2;

/** Red's map (x, y) and blue's (green is the mean of the two), the rim's images, and the glyph copy's map (± copyScale / 2 pt). */
export type LensMaps = {
  redX: string;
  redY: string;
  blueX: string;
  blueY: string;
  outline: string;
  band: string;
  ring: string;
  copyX: string;
  copyY: string;
  greenX: string;
  greenY: string;
  width: number;
  height: number;
  scale: number;
  copyScale: number;
};

const cache = new Map<string, Promise<LensMaps>>();

/**
 * The maps of a lens `width` × `height` (pt) at `dsf` (lensImages), drawn in
 * a worker (a few tens of ms of pixels and PNG encoding: on the main thread a
 * resize to a new button size dropped the frame the platter's new glass
 * arrives in); here if workers can't run.
 */
export function lensMaps(width: number, height: number, dsf: number, optics: LensOptics = LENS_OPTICS): Promise<LensMaps> {
  const key = JSON.stringify([width, height, dsf, optics]);
  let maps = cache.get(key);
  if (!maps) {
    maps = buildInWorker({ width, height, dsf, optics }).catch(() => encodeHere(lensImages(width, height, dsf, optics)));
    cache.set(key, maps);
  }
  return maps;
}

export type LensRequest = { width: number; height: number; dsf: number; optics: LensOptics };
export type LensImages = { images: ImageData[]; width: number; height: number; scale: number; copyScale: number };

let worker: Worker | null | undefined;
let nextJob = 1;
const pending = new Map<number, { resolve: (maps: LensMaps) => void; reject: (error: Error) => void }>();

function buildInWorker(request: LensRequest): Promise<LensMaps> {
  if (worker === undefined) {
    try {
      worker = typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" ? null : new Worker(new URL("./lens.worker.ts", import.meta.url), { type: "module" });
    } catch {
      worker = null;
    }
    if (worker) {
      worker.onmessage = (event: MessageEvent<{ id: number; maps?: LensMaps; error?: string }>) => {
        const job = pending.get(event.data.id);
        pending.delete(event.data.id);
        if (event.data.maps) job?.resolve(event.data.maps);
        else job?.reject(new Error(event.data.error));
      };
      worker.onerror = () => {
        worker = null;
        for (const job of pending.values()) job.reject(new Error("lens worker failed"));
        pending.clear();
      };
    }
  }
  if (!worker) return Promise.reject(new Error("no worker"));
  const id = nextJob++;
  const reply = new Promise<LensMaps>((resolve, reject) => pending.set(id, { resolve, reject }));
  worker.postMessage({ id, request });
  return reply;
}

/**
 * The maps' pixels per point, at most. A backdrop filter's images are serialized, pixels and all, into every compositor frame
 * (renderer's compositor thread), whether the filter changed or not: at the device's 3x they doubled 29-54 of a drag's frames
 * (tools/scratch/copy_variant.py; these: 2-9, as few as without the copy). The fields are smooth; the rim line keeps every pixel.
 */
const LENS_MAP_DENSITY = 1.5;

const MAP_NAMES = ["redX", "redY", "blueX", "blueY", "outline", "band", "copyX", "copyY", "greenX", "greenY", "ring"] as const;

/** The images as data URLs, on the main thread. */
function encodeHere({ images, width, height, scale, copyScale }: LensImages): LensMaps {
  const urls = images.map((image) => {
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d")!.putImageData(image, 0, 0);
    return canvas.toDataURL("image/png");
  });
  return { ...(Object.fromEntries(MAP_NAMES.map((name, k) => [name, urls[k]])) as Record<(typeof MAP_NAMES)[number], string>), width, height, scale, copyScale };
}

/** The same, in a worker (lens.worker.ts). */
export async function encodeInWorker({ images, width, height, scale, copyScale }: LensImages): Promise<LensMaps> {
  const urls = await Promise.all(
    images.map(async (image) => {
      const canvas = new OffscreenCanvas(image.width, image.height);
      canvas.getContext("2d")!.putImageData(image, 0, 0);
      const blob = await canvas.convertToBlob({ type: "image/png" });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return `data:image/png;base64,${btoa(binary)}`;
    }),
  );
  return { ...(Object.fromEntries(MAP_NAMES.map((name, k) => [name, urls[k]])) as Record<(typeof MAP_NAMES)[number], string>), width, height, scale, copyScale };
}

/** `image` `by` times smaller, each pixel the mean of what it covers (feImage stretches it back to its box). */
function shrunk(image: ImageData, by: number) {
  if (by === 1) return image;
  const width = Math.round(image.width / by);
  const height = Math.round(image.height / by);
  const out = new ImageData(width, height);
  for (let y = 0; y < height; y++) {
    const j0 = Math.floor((y * image.height) / height);
    const j1 = Math.floor(((y + 1) * image.height) / height);
    for (let x = 0; x < width; x++) {
      const i0 = Math.floor((x * image.width) / width);
      const i1 = Math.floor(((x + 1) * image.width) / width);
      const o = 4 * (y * width + x);
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) sum += image.data[4 * (j * image.width + i) + c];
        out.data[o + c] = Math.round(sum / ((j1 - j0) * (i1 - i0)));
      }
    }
  }
  return out;
}

/**
 * The displacement maps of a capsule `width` × `height` (pt) at `dsf`, LENS_MARGIN
 * past it (the lens's box; and LENS_BLEED more), red's and blue's: gray
 * images (Chrome leaves gray untouched by color management), x in one and y
 * in another, 0.5 = none, ± scale/2 pt; the outline's and its thin-film
 * ring's (colours at an alpha); and the band to soften (white, its alpha).
 */
export function lensImages(width: number, height: number, dsf: number, optics: LensOptics = LENS_OPTICS): LensImages {
  const W = width + 2 * LENS_MARGIN;
  const H = height + 2 * LENS_MARGIN;
  const pw = Math.round((W + 2 * LENS_BLEED) * dsf);
  const ph = Math.round((H + 2 * LENS_BLEED) * dsf);
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const distanceTo = edgeDistance({ halfWidth, halfHeight, radius: Math.min(halfWidth, halfHeight), continuous: false });
  const reach = (Math.hypot(Math.max(...optics.profile.map(Math.abs), ...optics.profileDiagonal.map(Math.abs)), Math.max(...optics.dispersionAlong)) * height) / optics.profileHeight;
  const scale = Math.ceil(reach / MAP_SPAN);
  const copyScale = Math.ceil(((optics.copySource[0] * height) / optics.profileHeight) / MAP_SPAN);
  const data = MAP_NAMES.map(() => new ImageData(pw, ph));
  const half = 0.5 / dsf;
  for (let j = 0; j < ph; j++) {
    const y = (j + 0.5) / dsf - LENS_BLEED - LENS_MARGIN - halfHeight;
    for (let i = 0; i < pw; i++) {
      const x = (i + 0.5) / dsf - LENS_BLEED - LENS_MARGIN - halfWidth;
      const { distance, nx, ny } = distanceTo(x, y);
      const depth = -distance;
      // Outward along the normal (nx, ny point out of the shape).
      // sin²(2θ) of the rim's direction: 0 along the axes, 1 on the 45° diagonals.
      // The flat top and bottom sample less far than the ends (0.6 pt; on iPad, where it decides what a band past the platter shows).
      const d = lensDisplacement(depth, optics, height, (2 * nx * ny) ** 2) - (depth < optics.flatEase[1] ? ny ** 4 * optics.flatEase[0] * Math.min(1, depth) : 0);
      const along = lensDispersion(depth, optics.dispersionAlong, optics, height);
      const across = lensDispersion(depth, optics.dispersionAcross, optics, height);
      const o = 4 * (j * pw + i);
      // The rim line: a band `outlineWidth` in from the edge, its coverage of this pixel (antialiased both sides); opaque, as the
      // difference blend wants it.
      const cover = Math.max(0, Math.min(depth + half, optics.outlineWidth) - Math.max(depth - half, 0)) * dsf;
      const ring = Math.round((optics.outlineGray + (optics.outlineGrayFlat - optics.outlineGray) * ny * ny) * Math.min(1, cover));
      data[10].data[o] = data[10].data[o + 1] = data[10].data[o + 2] = ring;
      data[10].data[o + 3] = 255;
      // Red's offset from green: (n_y, n_x), scaled.
      const tx = along * ny;
      const ty = across * nx;
      const levels = [d * nx + tx, d * ny + ty, d * nx - tx, d * ny - ty].map((v) => Math.round(255 * (0.5 + v / scale)));
      for (let k = 0; k < 4; k++) {
        data[k].data[o] = data[k].data[o + 1] = data[k].data[o + 2] = levels[k];
        data[k].data[o + 3] = 255;
      }
      // The film ring over the top shade (black), straight alpha out.
      const [fr, fg, fb, fa] = filmAt(depth, optics);
      const shade = depth > 0 ? 1 - (1 - lensTopShade(y + halfHeight, optics, height)) * (1 - nx * nx * lensSideShade(depth, optics, height)) : 0;
      const a = fa + shade * (1 - fa);
      const mix = (film: number) => (a > 0 ? Math.round((film * fa) / a) : 0);
      data[4].data[o] = mix(fr);
      data[4].data[o + 1] = mix(fg);
      data[4].data[o + 2] = mix(fb);
      data[4].data[o + 3] = Math.round(255 * a);
      // The band to soften (white, its alpha how much).
      const band = depth <= 0 ? 0 : depth <= optics.softWidth ? 1 : depth >= optics.softFade ? 0 : 1 - (depth - optics.softWidth) / (optics.softFade - optics.softWidth);
      data[5].data[o] = data[5].data[o + 1] = data[5].data[o + 2] = 255;
      data[5].data[o + 3] = Math.round(255 * band);
      // The glyph copy's own field.
      const c = lensCopyDisplacement(depth, optics, height);
      const copy = [c * nx, c * ny].map((v) => Math.round(255 * (0.5 + v / copyScale)));
      for (let k = 0; k < 2; k++) {
        data[6 + k].data[o] = data[6 + k].data[o + 1] = data[6 + k].data[o + 2] = copy[k];
        data[6 + k].data[o + 3] = 255;
      }
      const green = [d * nx, d * ny].map((v) => Math.round(255 * (0.5 + v / scale)));
      for (let k = 0; k < 2; k++) {
        data[8 + k].data[o] = data[8 + k].data[o + 1] = data[8 + k].data[o + 2] = green[k];
        data[8 + k].data[o + 3] = 255;
      }
    }
  }
  const scales = MAP_NAMES.map((name) => (name === "ring" ? 1 : name === "band" || name.startsWith("copy") ? Math.max(1, Math.round(dsf / optics.copyDensity)) : Math.max(1, Math.round(dsf / LENS_MAP_DENSITY))));
  return { images: data.map((image, k) => shrunk(image, scales[k])), width: W, height: H, scale, copyScale };
}
