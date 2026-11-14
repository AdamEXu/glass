import type { LeanLaw } from "../engine/lean";
import { springProgress } from "../engine/spring";
import { menuRoom } from "../internal/safe-area";
import type { Frame, Idiom, Scheme } from "../presentation/metrics";

/** Menus as iOS 27.2 lays them out and moves them, measured: layout from view dumps, motion from traces and films. */
export type Layout = {
  width: number;
  submenuExtra: number;
  radius: number;
  pad: number;
  rowHeight: number;
  font: number;
  textX: number;
  iconX: number;
  iconLabelX: number;
  checkShift: number;
  checkX: number;
  trailing: number;
  rowTextTop: number;
  subtitleGap: number;
  separatorInset: number;
  separatorGap: number;
  headerFont: number;
  headerLine: number;
  headerRows: number;
  headerTextTop: number;
  groupInset: number;
  groupHeight: { small: number; medium: number };
  groupIconTop: { small: number; medium: number };
  groupLabelTop: number;
  groupFont: number;
  groupLine: number;
  highlightInset: number;
  chevronRight: number;
};

const PHONE_LAYOUT: Layout = {
  width: 250,
  submenuExtra: 0,
  radius: 34,
  pad: 10,
  rowHeight: 42,
  font: 17,
  textX: 28,
  iconX: 30,
  iconLabelX: 64,
  /** A menu with any checkable row keeps a column for it on every row. */
  checkShift: 15,
  checkX: 21,
  trailing: 28,
  rowTextTop: 10.67,
  subtitleGap: 2,
  separatorInset: 24,
  separatorGap: 10,
  headerFont: 13,
  headerLine: 16,
  headerRows: 38.67,
  headerTextTop: 12,
  groupInset: 8,
  groupHeight: { small: 51.67, medium: 77 },
  groupIconTop: { small: 16, medium: 18 },
  groupLabelTop: 44.33,
  groupFont: 12,
  groupLine: 14.67,
  highlightInset: 10,
  chevronRight: 26.33,
};
const PAD_LAYOUT: Layout = {
  width: 224,
  submenuExtra: 12,
  radius: 26,
  pad: 8,
  rowHeight: 38,
  font: 15,
  textX: 20,
  iconX: 23,
  iconLabelX: 55,
  checkShift: 12,
  checkX: 16,
  trailing: 20,
  rowTextTop: 9.5,
  subtitleGap: 2.5,
  separatorInset: 20,
  separatorGap: 8,
  headerFont: 12,
  headerLine: 15,
  headerRows: 34.5,
  headerTextTop: 14,
  groupInset: 5,
  groupHeight: { small: 51.5, medium: 68 },
  groupIconTop: { small: 16, medium: 14.5 },
  groupLabelTop: 38.5,
  groupFont: 11,
  groupLine: 13.5,
  highlightInset: 8,
  chevronRight: 20,
};

export const layoutOf = (idiom: Idiom): Layout => (idiom === "pad" ? PAD_LAYOUT : PHONE_LAYOUT);

export const safeOf = (idiom: Idiom) => menuRoom(idiom);

export const maxHeightOf = (idiom: Idiom, height: number) => {
  const s = safeOf(idiom);
  return Math.min(520, height - s.top - s.bottom);
};

export const panelWidth = (L: Layout, submenu: boolean) => L.width + (submenu ? L.submenuExtra : 0);

export const INK: Record<Scheme, { primary: string; separator: string }> = {
  light: { primary: "rgba(0, 0, 0, 0.96)", separator: "rgba(0, 0, 0, 0.08)" },
  dark: { primary: "rgba(255, 255, 255, 0.96)", separator: "rgba(255, 255, 255, 0.1)" },
};

export type Placement = { x: number; y: number; width: number; height: number; /** Grows down from the source (1) or up (-1). */ dir: 1 | -1; /** Grown up, its rows keep their order instead of nearest the source first. */ keepOrder?: boolean };

/** Top-aligned with the source and centered on it; near an edge, its side aligned with the source's; no room below, bottom-aligned, or against the safe area. `barTop`: a tab bar's top, which a menu opens up from instead of covering. */
export function placeMenu(idiom: Idiom, win: { width: number; height: number }, source: Frame, height: number, pressed = 0, align: "center" | "trailing" = "center", width = layoutOf(idiom).width, barTop?: number): Placement {
  const W = width;
  const safe = safeOf(idiom);
  const bottom = win.height - safe.bottom;
  const top = safe.top;
  const margin = 8;
  const cx = source.x + source.width / 2;
  let x = align === "trailing" ? source.x + source.width - W : cx - W / 2;
  if (x < margin) x = source.x;
  if (x + W > win.width - margin) x = source.x + source.width - W;
  // Laid out while pressed, it lies off by what the press grew the source: up and out on the side it isn't aligned to.
  const shift = idiom === "pad" ? 6.5 : 7.5;
  x += x === source.x + source.width - W ? pressed * shift : -pressed * shift;
  let y = source.y - pressed * shift;
  let dir: 1 | -1 = 1;
  if (barTop !== undefined && y + height > barTop && y + height <= bottom && source.y + source.height - height >= top) return { x, y: source.y + source.height - height, width: W, height, dir: -1, keepOrder: true };
  if (y + height > bottom) {
    const up = source.y + source.height - height;
    if (up >= top && source.y + source.height <= bottom) {
      y = up;
      dir = -1;
    } else y = Math.max(top, bottom - height);
  }
  return { x, y, width: W, height, dir };
}

const table = (points: number[][]) => (t: number) => {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i += 1) {
    if (t <= points[i][0]) {
      const [a, va] = points[i - 1];
      const [b, vb] = points[i];
      return va + ((vb - va) * (t - a)) / (b - a);
    }
  }
  return points[points.length - 1][1];
};

/**
 * The open, fitted to the panel's rim on film. Up and down are one motion: `t` from the label going, ~20 ms after set-off.
 * Width a share of the panel's; height a share plus an inflate that is most of it at first (a short panel overshoots, a tall
 * one lags); the center a share of the way from the source, past its place by a few points; the radius a capsule until the
 * panel outgrows it, then tightening to rest by ~280 ms.
 */
const widthIn = table([[-20, 0.2], [0, 0.28], [20, 0.39], [40, 0.53], [60, 0.7], [80, 0.79], [100, 0.865], [120, 0.935], [140, 0.98], [160, 1.003], [180, 1.018], [200, 1.023], [240, 1.02], [280, 1.012], [320, 1.006], [360, 1]]);
const heightIn = table([[-20, 0.1], [0, 0.15], [20, 0.21], [40, 0.29], [60, 0.517], [75, 0.626], [95, 0.745], [115, 0.898], [135, 0.946], [155, 1.015], [175, 1.044], [195, 1.053], [215, 1.054], [255, 1.045], [295, 1.03], [335, 1.012], [400, 1]]);
const inflateIn = table([[-20, 25], [0, 37], [20, 54], [40, 62], [60, 52.5], [75, 41], [95, 30], [115, 10], [135, 6], [155, -2.7], [175, -6.5], [195, -7.4], [215, -7], [255, -6], [295, -4], [335, -1.6], [400, 0]]);
const radiusIn = table([[-20, 40], [0, 44], [20, 52], [40, 60], [60, 68], [80, 71], [100, 71.5], [120, 67], [140, 63], [160, 56], [180, 49.5], [200, 44.5], [220, 40], [240, 36.5], [260, 34.8], [280, 34]]);
const centerIn = table([[-20, 1], [0, 0.72], [20, 0.52], [40, 0.42], [60, 0.26], [80, 0.17], [100, 0.11], [120, 0.04], [140, 0.005], [160, -0.01], [180, -0.022], [200, -0.027], [240, -0.022], [280, -0.012], [320, -0.008], [360, -0.003], [400, 0]]);
/** Past its place along the way it's going, in points, whatever the panel's size. */
const bumpIn = table([[-20, 0], [20, 12], [40, 23], [60, 23], [80, 21], [100, 18], [120, 14.5], [140, 10], [160, 8], [180, 6], [200, 4.2], [220, 3], [240, 2], [260, 1], [300, 0]]);
const heightSpan = (height: number) => Math.min(1, Math.max(0, (height - 146) / 334));
const contentIn = table([[0, 0.25], [20, 0.3], [40, 0.5], [60, 0.66], [80, 0.99], [100, 1.03], [120, 1.1], [140, 1.1], [160, 1.066], [180, 1.04], [220, 1.03], [240, 1.025], [260, 1.01], [300, 1]]);
const blurIn = table([[0, 1], [40, 3], [80, 3], [110, 1.5], [140, 0.5], [170, 0]]);
const alphaIn = table([[0, 0], [30, 0], [60, 0.45], [80, 0.8], [100, 1]]);
export const OPEN_END = 400;
export type MorphFrame = { round?: boolean; width: number; height: number; cx: number; cy: number; /** On screen; none: the panel's own. */ radius?: number; content: number; alpha: number; blur: number; labelAlpha: number; labelBlur: number; glassAlpha?: number; /** The contents' center off the shape's, y. */ contentY?: number };

/** Radii of the panel-sized stacks a morph goes through, capsule down to rest, each about one frame of the open apart. The shape's scale carries the rest. */
const RADIUS_STEP = 1.12;
export function morphRadii(width: number, height: number, rest: number): number[] {
  const out: number[] = [];
  for (let r = Math.min(width, height) / 2; r > rest * 1.04; r /= RADIUS_STEP) out.push(r);
  return out;
}

export function stackFor(radius: number, sx: number, sy: number, radii: number[]): number {
  const want = radius / Math.sqrt(Math.max(0.01, sx * sy));
  let best = 0;
  let gap = Infinity;
  radii.forEach((r, i) => {
    const d = Math.abs(Math.log(r / want));
    if (d < gap) {
      gap = d;
      best = i;
    }
  });
  return best;
}

export function openFrame(ms: number, from: { cx: number; cy: number; width: number; height: number }, to: Placement, rest: number): MorphFrame {
  const t = ms - 20;
  const u = Math.min(1, Math.max(0, ms / 25));
  const w = to.width * widthIn(t);
  const h = to.height * heightIn(t) + inflateIn(t);
  const toCx = to.x + to.width / 2;
  const toCy = to.y + to.height / 2;
  const way = Math.sign(toCy - from.cy) || to.dir;
  const bump = way * bumpIn(t);
  const cy = toCy + (from.cy - toCy) * Math.max(0, centerIn(t)) + bump;
  return {
    // An ellipse at first: a capsule's ends draw squarish that small.
    round: t < 50,
    width: from.width + (w - from.width) * u,
    height: from.height + (h - from.height) * u,
    cx: toCx + (from.cx - toCx) * centerIn(t),
    cy,
    radius: (radiusIn(to.dir > 0 ? t - 12 : t) * rest * (1 + 0.27 * heightSpan(to.height) * Math.min(1, Math.max(0, (140 - t) / 60)))) / 34,
    content: contentIn(t),
    alpha: alphaIn(t),
    blur: blurIn(t),
    labelAlpha: Math.max(0, 1 - ms / 65),
    labelBlur: Math.min(4, ms / 10),
    contentY: to.dir > 0 ? -0.55 * bump : 0,
  };
}

/** The close: contents on one spring into a point just past the source's center; the glass rounder than they are, then the source's own shape, grown, 5 pt high. */
const SPRING_OUT = { response: 0.284, damping: 0.86 };
const widthOut = table([[0, 250], [22, 243], [39, 229], [54, 190], [87, 168.6], [104, 147], [120, 126.6], [137, 108.6], [154, 92], [170, 77], [187, 64], [202, 54]]);
const heightOut = table([[0, 146], [22, 142.7], [39, 137], [54, 127], [87, 119], [104, 110], [120, 100], [137, 90], [154, 80], [170, 71], [187, 62], [202, 54]]);
const sourceOut = table([[202, 0], [284, 1]]);
export const CLOSE_END = 284;
const radiusOut = table([[0, 34], [20, 41], [40, 46], [60, 56], [90, 90], [120, 200]]);
const glassOut = table([[0, 1], [40, 0.8], [60, 0.4], [90, 0.2], [140, 0.12], [200, 0.06], [284, 0]]);
const upContentOut = table([[0, 1], [25, 0.85], [50, 0.6], [75, 0.45]]);
const upAlphaOut = table([[0, 1], [25, 0.9], [45, 0.6], [60, 0.2], [75, 0]]);
const upBlurOut = table([[0, 0], [25, 4], [50, 6]]);
const upCenterOut = table([[0, 0], [25, 0.35], [50, 0.65], [75, 0.8], [120, 1]]);

export function closeFrame(t: number, to: { cx: number; cy: number; width: number; height: number }, from: Placement, rest: number): MorphFrame {
  const p = Math.min(1.006, springProgress(t, SPRING_OUT.response, SPRING_OUT.damping));
  const fromCx = from.x + from.width / 2;
  const fromCy = from.y + from.height / 2;
  // The tables are a 250 x 146 panel's: as fractions of the way from the end shape's 54.
  const fw = (widthOut(t) - 54) / (250 - 54);
  const fh = (heightOut(t) - 54) / (146 - 54);
  const w = 54 + (from.width - 54) * fw;
  const h = 54 + (from.height - 54) * fh;
  const u = sourceOut(t);
  const endCy = to.cy + from.dir * ((from.height * 0.2) / 2 - 3.47);
  const cy = fromCy + (endCy - fromCy) * p;
  const shapeCy = cy + from.dir * 14 * Math.min(1, t / 40) * (1 - Math.min(1, t / 170));
  const up = from.dir < 0;
  return {
    round: t > 90 && t < 215,
    width: w + (to.width - w) * u,
    height: h + (to.height - h) * u,
    cx: fromCx + (to.cx - fromCx) * (up ? upCenterOut(t) : p),
    cy: shapeCy + (to.cy - 4.4 - shapeCy) * Math.min(1, Math.max(0, (t - 170) / 60)),
    radius: (radiusOut(t) * rest) / 34,
    content: up ? upContentOut(t) : 1 - 0.8 * p,
    alpha: up ? upAlphaOut(t) : Math.max(0, 1 - p),
    blur: up ? upBlurOut(t) : 6 * Math.min(1, t / 100),
    labelAlpha: Math.min(1, Math.max(0, (t - 100) / 130)),
    labelBlur: 4 * Math.max(0, 1 - Math.max(0, t - 100) / 130),
    glassAlpha: glassOut(t),
  };
}

/** A text-edit menu's panel goes where it is: .97 and faded. */
export const FADE_END = 110;
export function fadeFrame(t: number, from: Placement): MorphFrame {
  const p = Math.min(1, t / FADE_END);
  const k = 1 - 0.03 * p;
  return { width: from.width * k, height: from.height * k, cx: from.x + from.width / 2, cy: from.y + from.height / 2, content: k, alpha: 1 - p, blur: 0, labelAlpha: 0, labelBlur: 0, glassAlpha: 1 - p };
}

export const TIMING = {
  /** Touch-down to set-off; held still, a little later. */
  openAfter: 270,
  openHeld: 290,
  earlier: { phone: 0, pad: 150 } as Record<Idiom, number>,
  cancelMove: 44,
  sourceToRound: 50,
  closeOutside: 30,
  closeRow: 3,
  highlightAfter: 183,
  highlightFade: 60,
  highlightIn: 180,
  dwell: 500,
};

export const HIGHLIGHT = { omega: 48 };

export const LIFT = {
  creep: 1.09,
  creepMs: 700,
  full: 1.15,
  spring: { response: 0.3, damping: 0.8 },
  back: { response: 0.24, damping: 0.9 },
  gap: 16,
  dim: { light: 0.2, dark: 0.48 } as Record<Scheme, number>,
  moveCancel: 10,
};

export function liftFrame(ms: number, to: Placement, closing: boolean): MorphFrame {
  const s = closing ? 1 - springProgress(ms, 0.24, 0.9) : springProgress(ms, LIFT.spring.response, LIFT.spring.damping);
  const k = 0.2 + 0.8 * s;
  const top = to.dir > 0 ? to.y : to.y + to.height;
  return {
    width: to.width * k,
    height: to.height * k,
    cx: to.x + to.width / 2,
    cy: top + (to.dir * (to.height * k)) / 2,
    content: k,
    alpha: Math.min(1, Math.max(0, s * 1.2)),
    blur: 0,
    labelAlpha: 1,
    labelBlur: 0,
    glassAlpha: Math.min(1, Math.max(0, s * 1.2)),
  };
}

export const SUB = { spring: { response: 0.36, damping: 0.88 }, after: 0, parentScale: 0.97, parentAlpha: 0.5, headerHeight: 72, top: -10, padParentScale: 0.99, padOverlap: 11, padTop: -8 };

/** How an open menu leans after a finger: taller ones give less per pt. */
export const menuLean = (height: number, idiom: Idiom = "phone"): LeanLaw => {
  const tall = 150 / Math.max(height, 150);
  return idiom === "pad"
    ? { sideInner: 0.011, sideOuter: 0.036, endInner: 0.009 * tall ** 0.44, endOuter: 0.037 * tall ** 0.25 }
    : { sideInner: 0.0055, sideOuter: 0.042, endInner: 0.015 * tall ** 0.44, endOuter: 0.0425 * tall ** 0.25 };
};
