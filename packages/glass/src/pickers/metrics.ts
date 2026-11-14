/** iOS 27.2's DatePicker, wheels and ColorPicker, measured on the simulator. Layout points. */

export const PILL = { height: 34.667, inset: 12, gap: 4, radius: 17.333, font: 17, line: 20.667 };

/** Rows of a Form around each style (the row adds 15 + 15). */
export const ROW = { graphicalTop: 22, graphicalBottom: 21.667, wheelLabelGap: 4, timeRow: 84.667 };

/** A cylinder seen from 900 pt, three clips (above, band, below) with the same rows at two font sizes. */
export const WHEEL = {
  height: 216,
  center: 107.833,
  row: 32,
  /** A row's angle = its distance along the surface / angleRadius; it sits on a circle of `radius`. */
  angleRadius: 96.76,
  radius: 97.26,
  perspective: 900,
  font: { side: 21, band: 23.5 },
  bandInset: 9,
  /** speed *= e^(-rate t), and a run stops `stop` pt short of where that would go. */
  decay: { rate: 0.002, stop: 5 },
  gate: 10,
  /** A lift's speed: the finger's over its last 150 ms, times this (fit to the simulator's flicks). */
  liftScale: 0.87,
  /** An animated offset: 300 ms ease-in-out, begun this long after the lift. */
  tap: { after: 57, duration: 300 },
  rubber: 0.55,
  rubberRange: 400,
  bounce: 12.5,
  /** The fastest it runs on over an end (pt/s); a mouse goes well over that. */
  bounceSpeed: 8700,
  /** A trackpad's scroll rests on the nearest row this long after its last step (ms). */
  trackpadRest: 120,
};

/** Row pitch depends on the month's rows: 4 or 5, or 6. */
export const CALENDAR = {
  headerTop: 16,
  headerHeight: 37.667,
  weekdayTop: 69.667,
  weekdayHeight: 16,
  gridTop: 85.667,
  grid: {
    inline: { width: 330, height: 331.333, column: 47, row: 47, sixRow: 39, circle: 44, circleTop: 2.5, left: 0.667, title: 12, prev: 37.333, next: -6 },
    popup: { width: 320, height: 332.333, column: 42.667, row: 45.667, sixRow: 38, circle: 42.667, circleTop: 2.5, left: 10.667, title: 20, prev: 45.333, next: 2 },
    regular: { width: 391, height: 375.5, column: 55.5, row: 55.5, sixRow: 46.25, circle: 44, circleTop: 6.75, left: 0, title: 12, prev: 37.5, next: -6 },
  },
  gate: 12,
  page: {
    /** A release past this speed (pt/s) goes to the next page that way; slower, the nearest page. */
    flick: 215,
    after: 30,
    omega: 19,
    /** However hard the flick, the next page's edge runs this far past at most. */
    past: 24,
    arrow: { after: 53, duration: 300 },
  },
};

/** The pop-up of a compact pill: glass r 28, its top center under the pill. */
export const POPUP = {
  radius: 28,
  gap: 8.667,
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

/** cubic-bezier(0.42, 0, 0.58, 1). */
export const easeInOut = (u: number) => {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  let lo = 0;
  let hi = 1;
  let t = u;
  for (let i = 0; i < 12; i++) {
    const x = 3 * 0.42 * t * (1 - t) ** 2 + 3 * 0.58 * t * t * (1 - t) + t ** 3;
    if (x < u) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  return 3 * t * t * (1 - t) + t ** 3;
};

/** The colour sheet, in its content's layout points before the sheet's scale (.96 on a phone). */
export const COLOR = {
  detent: 622.25,
  boxRadius: 16,
  thumb: 34,
  field: 76,
  hexField: 100,
  check: 12,
  /** Only the thumb takes a touch: this far from its center. */
  thumbReach: 24,
  gate: 10,
  phone: { inner: 370, trackWidth: 278 },
  popover: { width: 387, height: 646, inner: 355, trackWidth: 263, minTop: 32 },
};
