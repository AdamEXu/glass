import type { LeanLaw } from "../engine/lean";
/**
 * Sheets, measured on iOS 27.2 (GlassDemo -fixture sheet; tools/sheet; see the sheet-facts note). The sheet is laid out at the window's
 * width and scaled: below `large` it floats (phone 8 pt in, scale 386/402) and is glass; at `large` it fills the width and is opaque.
 */
import type { Idiom, Scheme } from "../presentation/metrics";
import { safeInsets } from "../system/safeArea";

export type Detent = "medium" | "large" | { fraction: number } | { height: number };

export type Sizing = "automatic" | "form" | "page" | { fittedHeight: number };

/** Where a sheet can be, in a window. `width`/`height` are the window's. */
export type SheetDevice = {
  width: number;
  height: number;
  idiom: Idiom;
  /** The sheet's laid-out width and, when it isn't scaled, where it sits. */
  sheetWidth: number;
  left: number;
  /** A large sheet's top and how far its bottom is off the window's. */
  top: number;
  largeBottom: number;
  /** Below large: scaled to `floatInset` pt in from each side, and this far off the bottom. */
  floatInset: number;
  restBottom: number;
  /** What custom detents add. */
  safeBottom: number;
  corner: { top: number; bottom: number };
  /** Without detents on a regular window: a centered form. */
  form: { width: number; height: number } | null;
  page: { x: number; y: number; width: number; height: number } | null;
  /** Dragged up with a detent below large selected: how much of the float eases out, and how much the sides draw in, per pt. */
  glassLine: { ease: number; narrow: number };
  press: number;
  /** A finger on the glass, sideways (engine/lean.ts's shape, tools/surfaces). */
  lean: LeanLaw;
  /** Status bar at the side: a column of bar items instead of a row (Duo's outer screen). */
  bar: { top: number; side: number; item: number; bottom: number; column: boolean };
};

const PHONE_BAR = { top: 16, side: 16, item: 44, bottom: 70, column: false };

export function deviceFor(idiom: Idiom, win: { width: number; height: number }, fullWindow = true): SheetDevice {
  const { width, height } = win;
  const base = { width, height, idiom, form: null, page: null, press: PRESS.grow, lean: LEAN.phone };
  if (idiom === "duoOuter")
    return { ...base, sheetWidth: width - 16, left: 8, top: 8, largeBottom: 0, floatInset: 0, restBottom: 8, safeBottom: 34, corner: { top: 40, bottom: 32 }, glassLine: { ease: 0, narrow: 0 }, bar: { top: 16, side: 16, item: 48, bottom: 74, column: true } };
  if (idiom === "duoInner") {
    const sheetWidth = 653;
    return { ...base, sheetWidth, left: (width - sheetWidth) / 2, top: 8, largeBottom: 0, floatInset: 0, restBottom: 8, safeBottom: 34, corner: { top: 40, bottom: 32 }, glassLine: { ease: 0, narrow: 0 }, bar: { top: 16, side: 16, item: 48, bottom: 74, column: false } };
  }
  if (idiom === "pad" && width >= 668) {
    const top = fullWindow ? safeInsets("pad").top : 54;
    const largeBottom = fullWindow ? 20 : 10;
    const sheetWidth = 580;
    return {
      ...base,
      sheetWidth,
      left: (width - sheetWidth) / 2,
      top,
      largeBottom,
      floatInset: 0,
      restBottom: largeBottom,
      safeBottom: 0,
      corner: { top: 32, bottom: 32 },
      form: { width: sheetWidth, height: Math.min(660, Math.round(height * 0.64)) },
      page: { x: 52, y: top, width: width - 104, height: height - top - 32 },
      glassLine: { ease: 0, narrow: 0.0115 },
      press: 3,
      lean: LEAN.pad,
      bar: { top: 10, side: 10, item: 44, bottom: 64, column: false },
    };
  }
  if (idiom === "pad") return { ...base, sheetWidth: width, left: 0, top: 54, largeBottom: 0, floatInset: 8, restBottom: 8, safeBottom: 10, corner: { top: 38, bottom: 18 }, glassLine: { ease: 0.6375, narrow: 0 }, bar: PHONE_BAR };
  return { ...base, sheetWidth: width, left: 0, top: safeInsets("phone").top, largeBottom: 0, floatInset: 8, restBottom: 8, safeBottom: safeInsets("phone").bottom, corner: { top: 38, bottom: 54 }, glassLine: { ease: 0.6375, narrow: 0 }, bar: PHONE_BAR };
}

/** Medium's share of the height over the safe area. */
const MEDIUM = 0.56;
/** Below this height (given, pt) a sheet has no bottom safe area and sits 28 pt in (one case measured, h100). */
const COMPACT_BELOW = 120;
const COMPACT_INSET = 28;

export const GRABBER = { width: 60, height: 4, top: 6 };
/** The page dim under a sheet, at every detent. */
export const DIM = { light: 0.2, dark: 0.48 };
/** Under the window by this much when it's gone. */
export const GONE = 10.7;

export type Rest = { y: number; height: number; x: number; scale: number; bottom: number; /** Opaque, and no bigger detent above. */ large: boolean; left: number; width: number };

/** Where a detent rests. */
export function restOf(detent: Detent, d: SheetDevice): Rest {
  const largeHeight = d.height - d.top - d.largeBottom;
  const large = (): Rest => ({ y: d.top, height: largeHeight, x: 0, scale: 1, bottom: d.largeBottom, large: true, left: d.left, width: d.sheetWidth });
  if (detent === "large") return large();
  const over = largeHeight - d.safeBottom;
  const height = detent === "medium" ? MEDIUM * over + d.safeBottom : "fraction" in detent ? detent.fraction * over + d.safeBottom : detent.height + (detent.height < COMPACT_BELOW && d.floatInset ? 0 : d.safeBottom);
  if (height >= largeHeight) return large();
  const x = typeof detent === "object" && "height" in detent && detent.height < COMPACT_BELOW && d.floatInset ? COMPACT_INSET : d.floatInset;
  const scale = (d.sheetWidth - 2 * x) / d.sheetWidth;
  const bottom = x === COMPACT_INSET ? x : d.restBottom;
  return { y: d.height - bottom - height * scale, height, x, scale, bottom, large: false, left: d.left, width: d.sheetWidth };
}

/** `.sheet` with its sizing, no detents. */
export function sizedRest(sizing: Sizing, d: SheetDevice): Rest | null {
  if (typeof sizing === "object" && d.form) return { y: (d.height - sizing.fittedHeight) / 2, height: sizing.fittedHeight, x: 0, scale: 1, bottom: 0, large: true, left: d.left, width: d.sheetWidth };
  if (sizing === "page" && d.page) return { y: d.page.y, height: d.page.height, x: 0, scale: 1, bottom: 0, large: true, left: d.page.x, width: d.page.width };
  if (d.form) return { y: (d.height - d.form.height) / 2, height: d.form.height, x: 0, scale: 1, bottom: 0, large: true, left: d.left, width: d.form.width };
  return null;
}

/** Under a finger the look changes near the middle between the last glass detent and large. What follows is on a clock, not the height: the fill's spring, SPRING. */
export const FLIP = { up: 0.5, down: 0.52 };
/** Under a finger going down, a list's background and cards go this many ms after the fill starts. */
export const SOLID_AFTER = 33;
/** Dragged up this far between a detent and large, large is the selected one until it's let go. */
export const SELECT_LARGE_AT = 0.634;
/** A press on the glass, like any `.interactive()`: its long side grows this much in layout pt, about its center (iPad 3). */
const PRESS_GROW = 4;
export const PRESS = { grow: PRESS_GROW, press: { response: 0.336, damping: 0.67 }, release: { response: 0.35, damping: 0.62 } };
/**
 * While a finger's down on the glass it leans after it, sideways only (up and down, it's a drag), through a drag too; nothing while it's opaque at large (settled holds on GlassDemo's sheet, tools/surfaces: width +1.76 at 290 pt
 * off center on iPad, +6.97 at 500, both ways alike; phone +.89 at 197). Moves that way by what it grows, gives the area back in height, contents with it. Phone's past-edge rate can't be reached on a phone: iPad's.
 */
export const LEAN: Record<"phone" | "pad", LeanLaw> = {
  phone: { sideInner: 0.0045, sideOuter: 0.0248, endInner: 0, endOuter: 0 },
  pad: { sideInner: 0.006, sideOuter: 0.0248, endInner: 0, endOuter: 0 },
};
/**
 * And it lights up under the finger: white over the glass at k = floor + peak gauss(r / sigma), following it (film over gray 181: +4 levels out to ~70 pt, +2 at 110-165, +1 past 190). As a menu's: in ~100 ms; a lift holds ~80, then goes in ~330. Nothing at large.
 */
export const LIGHT = { floor: 0.01, peak: 0.045, sigma: 85, reach: 280, step: 6, in: 100, hold: 80, out: 330 };
/** With a smaller detent selected the side inset eases out slower than with large selected. */
export const WIDTH_LINE = { fromGlass: 0.6375 };
/** A drag's own gate, then 1:1. */
export const GATE = 5;
/** Released: where it would have got to at this many seconds of its speed picks the detent. */
export const PROJECTION = 0.125;
/** The move to a detent and the present and dismiss. */
export const SPRING = { response: 0.345, damping: 1 };
/** However hard the fling, a release runs this far past its detent at most (a lift at 11000 pt/s: 11.5 pt; tools/slider/audit_ios.py). */
export const PAST_DETENT = 11.5;
export const AFTER = { present: 130, dismiss: 40 };
/** A rubber band past the ends: `stretch` pt at most, the pull's first pts count `rate`. */
export const RUBBER = { up: { range: 135.5, rate: 0.467 }, down: { range: 216, rate: 0.515 } };
export const rubber = (pull: number, { range, rate }: { range: number; rate: number }) => (1 - 1 / ((pull * rate) / range + 1)) * range;
/** The stretch also draws the sides in, pt per pt of pull. */
export const NARROW = { up: 0.008, down: 0.0041 };

/** A sheet over a sheet: the one under, opaque, draws in to this many pt from the sides and stays at its top, under a 12% dim, with the page's dim off; the new one is 10 pt lower. Glass: the one under goes, and the new one takes its place. */
export const STACK = { inset: 16, lower: 10, dim: 0.12 };

export const SHEET_COLORS: Record<Scheme, { background: string; page: string; card: string; fill: number; grabber: [number, number, number] }> = {
  light: { background: "#fff", page: "rgb(242, 242, 247)", card: "#fff", fill: -0.06, grabber: [-0.2279, -0.2279, -0.2197] },
  dark: { background: "rgb(28, 28, 30)", page: "rgb(28, 28, 30)", card: "rgb(44, 44, 46)", fill: 0.06, grabber: [0.2747, 0.2747, 0.2864] },
};

export type { Idiom, Scheme };
