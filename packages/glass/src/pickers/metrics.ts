/** iOS 27.2's DatePicker, wheels and ColorPicker, measured on the sim (tools/pickers/*, frames/pickers). Layout points. */

export type Scheme = "light" | "dark";

export const COLORS: Record<Scheme, { accent: string; label: string; secondary: string; fill: string; wheelSide: string; todayFill: (accent: string) => string; pressed: number }> = {
  light: { accent: "rgb(0, 136, 255)", label: "#000", secondary: "rgba(60, 60, 67, 0.6)", fill: "rgba(118, 118, 128, 0.12)", wheelSide: "rgba(0, 0, 0, 0.447)", todayFill: (a) => a.replace("rgb(", "rgba(").replace(")", ", 0.12)"), pressed: 0.5 },
  dark: { accent: "rgb(0, 145, 255)", label: "#fff", secondary: "rgba(235, 235, 245, 0.6)", fill: "rgba(118, 118, 128, 0.24)", wheelSide: "rgba(255, 255, 255, 0.447)", todayFill: (a) => a.replace("rgb(", "rgba(").replace(")", ", 0.2)"), pressed: 0.5 },
};

/** The compact pills: 34.67 tall, text 12 in, 4 apart. */
export const PILL = { height: 34.667, inset: 12, gap: 4, radius: 17.333, font: 17, line: 20.667 };

/** Rows of a Form around each style (the row adds 15 + 15). */
export const ROW = { graphicalTop: 22, graphicalBottom: 21.667, duoExtra: 19, wheelLabelGap: 4, timeRow: 84.667 };

/** UIPickerView: a cylinder seen from 900 pt, three clips (above, band, below) with the same rows at two font sizes. */
export const WHEEL = {
  height: 216,
  /** Where the cylinder's axis is in the column. */
  center: 107.833,
  clipTop: 91,
  clipBand: 34,
  row: 32,
  /** A row's angle = its distance along the surface / angleRadius; it sits on a circle of `radius`. */
  angleRadius: 96.76,
  radius: 97.26,
  perspective: 900,
  font: { side: 21, band: 23.5 },
  bandInset: 9,
  /** A wheel fades out over this much at each end (ScrollEdgeEffectView's reach into the column). */
  fade: 20,
  /** UIScrollView's: speed *= e^(-rate t), and a run stops `stop` pt early of where that would go. */
  decay: { rate: 0.002, stop: 5 },
  gate: 10,
  /** A lift's speed: the finger's over its last 150 ms, times this (fit to the sim's flicks: where they ended less the finger's travel; UIKit's own estimate lags). */
  liftScale: 0.87,
  /** Setting the offset with animation: 300 ms ease-in-out, begun this long after the lift. */
  tap: { after: 57, duration: 300 },
  /** Past an end: a share of the finger's travel; back, critically damped. */
  rubber: 0.55,
  rubberRange: 400,
  bounce: 12.5,
  /** The fastest it runs on over an end (pt/s): the fastest measured, 256 pt past it, back in ~850 ms (tools/slider/audit_ios.py). A mouse goes well over that. */
  bounceSpeed: 8700,
};

/** The calendar. Row pitch depends on the month's rows: 47 for 4 or 5, 39 for 6. */
export const CALENDAR = {
  headerTop: 16,
  headerHeight: 37.667,
  arrow: { width: 43.333, glyph: [15.333, 21] as const, leadingOfRight: 43.333, end: 6.667 },
  title: { x: 12, chevron: 4, size: 17 },
  weekdayTop: 69.667,
  weekdayHeight: 16,
  gridTop: 85.667,
  /** In place (330 wide) and in the pop-up (320): columns, rows of 4 or 5 weeks and of 6, the circle, the grid's left. */
  grid: {
    inline: { width: 330, height: 331.333, column: 47, row: 47, sixRow: 39, circle: 44, circleTop: 2.5, left: 0.667, title: 12, prev: 37.333, next: -6 },
    popup: { width: 320, height: 332.333, column: 42.667, row: 45.667, sixRow: 38, circle: 42.667, circleTop: 2.5, left: 10.667, title: 20, prev: 45.333, next: 2 },
    /** The Duo's outer panel. */
    duo: { width: 322, height: 318, column: 46, row: 46, sixRow: 37.5, circle: 43, circleTop: 2.5, left: 0, title: 4, prev: 29.333, next: -14 },
    /** A regular window's in-place one: centered in its row. */
    regular: { width: 391, height: 375.5, column: 55.5, row: 55.5, sixRow: 46.25, circle: 44, circleTop: 6.75, left: 0, title: 12, prev: 37.5, next: -6 },
  },
  dayFont: 20,
  dayLine: 24.333,
  weekdayFont: 13,
  gate: 12,
  page: {
    /** A release past this speed goes to the next page that way; slower, the nearest page. */
    flick: 215,
    after: 30,
    omega: 19,
    /** However hard the flick, the next page's edge runs this far past at most (to 9000 pt/s: 24 pt; tools/slider/audit_ios.py). */
    past: 24,
    arrow: { after: 53, duration: 300 },
  },
  morph: { duration: 300, chevron: 90 },
};

/** The pop-up of a compact pill: glass r 28, its top center under the pill. */
export const POPUP = {
  radius: 28,
  gap: 8.667,
  /** Calendar's. Time's: 232 x 204. */
  date: { width: 320, height: 332.333 },
  time: { width: 232, height: 204 },
  margin: 16,
  overhang: 32,
  from: 0.2,
  fromHeight: 50,
  in: { response: 0.358, damping: 0.794, after: 63 },
  out: { response: 0.356, damping: 0.899, after: 35 },
  morph: { response: 0.358, damping: 0.9 },
};

export const easeInOut = (u: number) => {
  // CAMediaTimingFunction(0.42, 0, 0.58, 1).
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  let lo = 0, hi = 1, t = u;
  for (let i = 0; i < 12; i++) {
    const x = 3 * 0.42 * t * (1 - t) ** 2 + 3 * 0.58 * t * t * (1 - t) + t ** 3;
    if (x < u) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  return 3 * t * t * (1 - t) + t ** 3;
};

/** The color sheet, in the layout points its content has before the sheet's scale (.96 on a phone), read off the sim's pixels: the sheet is another process, no view tree. */
export const COLOR = {
  detent: 622.25,
  boxRadius: 16,
  thumb: 34,
  trackWidth: 278,
  field: 76,
  hexField: 100,
  check: 12,
  /** Held, the thumb is a round lens 1.78x the track (iOS Notes, 60 fps device recording: 176 px over a 99 px track). */
  lens: 60,
  /** Its field: inward along the rim, `edge` pt at the rim, easing to nothing `reach` pt in. */
  lensRim: { edge: 7.5, reach: 8 },
  lift: { grow: 0.07, shrink: 0.2 },
  ring: 3,
  phone: { inner: 370, trackWidth: 278 },
  /** On iPad a popover: not scaled, 387 x 646. */
  popover: { width: 387, height: 646, inner: 355, trackWidth: 263 },
  /** The Duo's outer panel: a sheet not scaled, its buttons in the side column. */
  duo: { detent: 569, inner: 342, trackWidth: 250 },
};
