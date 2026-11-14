/**
 * SwiftUI's Stepper, ProgressView, Gauge and Link, measured on iOS 27.2 (GlassDemo -fixture controls; tools/controls; see the controls-facts note).
 * None of them is glass: a Stepper is flat, its press is at once, and a spinner is 16 images a discrete keyframe animation steps through.
 */

export type Scheme = "light" | "dark";
export type ControlSize = "mini" | "small" | "regular" | "large" | "extraLarge";

/** Every size of Stepper is this one (`controlSize` does nothing). The hosted frame is 94 wide; what's drawn starts 0.67 in. */
export const STEPPER = {
  width: 94,
  height: 32,
  capsuleX: 0.67,
  capsuleWidth: 93,
  /** Where the segments meet, and where a touch goes from one to the other, from the frame's left (a 1 pt divider starts 0.33 before it). */
  split: 47,
  minus: { x: 23.57, y: 16.18 },
  plus: { x: 70.37, y: 16.18 },
  /** Glyphs: end to end, line width. Pressed they're 1.06x. */
  glyph: 13.04,
  stroke: 1.75,
  pressedScale: 1.06,
};

export const STEPPER_COLORS = {
  light: { fill: "rgba(60, 60, 67, 0.086)", divider: "rgba(60, 60, 67, 0.298)", pressed: "rgba(0, 0, 0, 0.145)", hiddenFill: "rgba(0, 0, 0, 0.18)", hiddenDivider: "rgba(0, 0, 0, 0.25)", glyph: "#000" },
  dark: { fill: "rgba(235, 235, 245, 0.078)", divider: "rgba(235, 235, 245, 0.298)", pressed: "rgba(0, 0, 0, 0.145)", hiddenFill: "rgba(255, 255, 255, 0.18)", hiddenDivider: "rgba(255, 255, 255, 0.25)", glyph: "#fff" },
};

/** Auto-repeat, from touch-down: a first step, then this many steps at each interval, then the last one for good. */
export const REPEAT = {
  /** In a scroll view (a List's row) the touch gets to the control late. */
  firstInRow: 666,
  first: 506,
  /** Press shows this long after touch-down (the scroll view waits to see if it's a drag). */
  pressInRow: 190,
  phases: [
    { steps: 5, every: 501 },
    { steps: 14, every: 102 },
    { steps: Infinity, every: 52 },
  ],
};
/** The wait after `count` repeats so far have fired (the first one fired = 1). */
export const repeatInterval = (count: number) => {
  let left = count;
  for (const p of REPEAT.phases) {
    if (left <= p.steps) return p.every;
    left -= p.steps;
  }
  return 52;
};

/** The spinner: 8 blades, 16 frames in 0.8 s. A frame's blade `d` behind the head has alpha SPIN_ALPHAS[2d + frame % 2], at the floor past the table's end. */
export const SPIN = { frames: 16, duration: 800, blades: 8, firstHead: 6 };
export const SPIN_ALPHAS = [1, 0.9157, 0.8314, 0.7451, 0.6608, 0.5765, 0.4922, 0.4078, 0.3235];
/** By size: the frame, the blades' center, their inner and outer radius, their width. (37 draws 35 across, off center in its frame, as iOS's image does.) */
export const SPINNER_SIZE = {
  mini: { size: 14, c: 7, r0: 3, r1: 7, w: 2 },
  small: { size: 14, c: 7, r0: 3, r1: 7, w: 2 },
  regular: { size: 20, c: 10, r0: 3.33, r1: 10, w: 2.5 },
  large: { size: 37, c: 17.5, r0: 5, r1: 17.5, w: 5 },
  extraLarge: { size: 37, c: 17.5, r0: 5, r1: 17.5, w: 5 },
} as const;
/** A tint is drawn at this over the alphas; no tint is secondary label at 0.85 (`.tint` replaces the color). */
export const SPIN_TINT_ALPHA = 0.85;

export const CONTROL_COLORS = {
  light: {
    label: "#000",
    secondary: "rgba(60, 60, 67, 0.6)",
    accent: "rgb(0, 136, 255)",
    barTrack: "rgba(120, 120, 128, 0.207)",
    gaugeTrack: "rgba(120, 120, 128, 0.12)",
    linkDisabled: "rgba(0, 0, 0, 0.25)",
    capacityTrack: "rgba(0, 0, 0, 0.35)",
  },
  dark: {
    label: "#fff",
    secondary: "rgba(235, 235, 245, 0.6)",
    accent: "rgb(0, 145, 255)",
    barTrack: "rgba(120, 120, 128, 0.35)",
    gaugeTrack: "rgba(118, 118, 128, 0.24)",
    linkDisabled: "rgba(255, 255, 255, 0.25)",
    capacityTrack: "rgba(255, 255, 255, 0.35)",
  },
};

/** The bar: never narrower than this when it shows at all (0 hides it). */
export const BAR = { height: 4, minFill: 8, gap: 4 };
/** The gauge's bar; a label over it, a value under. */
export const GAUGE = { height: 16, labelGap: 10.67, valueGap: 6.33, sideGap: 8 };

/** `withAnimation` on a Gauge's value (fitted to the sim's frames): SwiftUI's default, critically damped. */
export const GAUGE_SPRING = { w: 12.9, delay: 0, end: 1000 };
export const springLeft = (t: number, w: number, delay = 0) => {
  const u = (Math.max(0, t - delay) / 1000) * w;
  return (1 + u) * Math.exp(-u);
};
