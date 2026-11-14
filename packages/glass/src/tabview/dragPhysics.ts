import type { Rect } from "./tapAnimation";

/**
 * The tab bar under a finger, fit to iOS 27.2 (GlassDemo `-fixture tabbar
 * -trace`, 23 scripted press / drag / hold / swing gestures replayed by
 * GlassDemoUITests/GestureRunner.m on the iPhone 18 Pro; tools/fit_tab_drag.py,
 * which simulates this same model step for step). Lengths in pt, times in ms,
 * springs as SwiftUI's response (s) / damping fraction. Measured on the
 * 4-tab stacked bar: 95 × 54 buttons in a 360 × 62 platter.
 */
export const DRAG = {
  /** iOS shows a touch's effect this long after UIWindow receives it. */
  latency: 30.41,

  /** The lens center follows finger + grab offset on this spring (overdamped: ~55 ms behind a steady finger, after the latency). */
  followResponse: 0.1138,
  followDamping: 1.535,
  /**
   * A touch that lands off the lens: the lens seeks the finger on this
   * slower spring (the same path a tap takes), blending into the follow
   * spring as the finger travels `seekDistance` pt (held still, it keeps
   * seeking and overshoots a little, as on iOS), or over `seekBlend` ms if
   * `seekDistance` is 0.
   */
  seekResponse: 0.3652,
  seekDamping: 0.8845,
  seekBlend: 301.4,
  seekDistance: 0.473,
  /** After lift-off the lens springs to the tab nearest its target. */
  releaseResponse: 0.306,
  releaseDamping: 1.13,
  /**
   * Past the first or last tab center the lens's own travel is rubber-banded
   * to at most `rubberLength` (most of the ~16 pt overdrag you see is the
   * platter stretching and shifting with the finger).
   */
  rubberLength: 5.02,
  rubberStiffness: 4.57,

  /** Pressed, the lens lifts from the button size to this (pt, for a 95 × 54 button). */
  liftWidth: 114.63,
  liftHeight: 72.63,
  /** iPad: the lift also grows with the cell (of its width), and the lens takes a new cell's width on this spring. */
  liftWidthScale: 0,
  widthResponse: 0.2608,
  widthDamping: 1.0104,
  liftResponse: 0.2909,
  liftDamping: 0.8446,
  /**
   * Moving, it stretches: up to `deformMax` wider (and `deformSquash` times
   * that shorter), saturating with speed (pt/s), through an underdamped spring
   * that rebounds (taller, narrower) when it stops.
   */
  deformMax: 1.44,
  deformSpeed: 341.9,
  deformSquash: 0.972,
  deformResponse: 0.659,
  deformDamping: 0.2115,
  /**
   * And it pulses with changes of speed: wider as the lens speeds up,
   * narrower and taller as it slows (fast swings: wide passing the middle,
   * narrow at the turns). The lens's speed `pulseDelay` ms ago, saturating
   * at `pulseSpeed` pt/s, less its running mean over `pulseMean` ms, times
   * `pulseMax`, through a spring; squashed like the stretch. (Fit to the
   * 2-3 Hz swings: width error 6.3 -> 2.7 pt.)
   */
  pulseMax: 135.1,
  pulseSpeed: 876.9,
  pulseDelay: 80,
  pulseMean: 40.73,
  pulseResponse: 0.6147,
  pulseDamping: 0.771,

  /**
   * The gray selection fill fades out while pressed (critically damped) and
   * back in after lift-off, but not before `fadeMin` ms after touch-down.
   */
  fadeOutResponse: 0.25,
  fadeInResponse: 0.403,
  fadeMin: 245.4,

  /**
   * Pressed, the platter swells by growW × growH, and is pulled by the
   * finger's displacement (dx, dy) from touch-down: wider and shifted with
   * |dx|, narrower and taller with |dy|. The lens is drawn in the platter's
   * frame, so it scales and shifts with it.
   */
  platterResponse: 0.331,
  platterDamping: 0.698,
  platterGrowW: 14.38,
  platterGrowH: 2.47,
  platterWidenX: 0.0102,
  platterNarrowY: 0.0344,
  platterFlattenX: 0.00207,
  platterTallerY: 0.00592,
  // Was 0.0175: 1.6x too far (+4.6 vs iOS +2.8 pt while dragging, the audit's traces).
  platterShiftX: 0.0107,
  platterShiftY: 0.00629,
};

export type DragParams = typeof DRAG & {
  /** The platter by where the finger is, not how far it's come: rates per pt past the pressed bar's sides, and of its travel inside. Replaces the linear rates. */
  platterPast?: { shiftX: number; shiftY: number; widen: number; narrow: number; travelShift: number };
};

/**
 * The iPad top bar (tools/fit_pad_drag.py: 12 scripted drags and swings on
 * a 13" iPad, iPadOS 27.2; lens x within 2.5 pt rms, width 4.9, height 2.2; its motion refit by
 * web/scripts/pad-fit.mjs on 3 filmed drags, replaying the touches iOS really got: all 4.7 -> 2.9 pt rms).
 * Its lens takes the width of the cell under it, lifts by `liftWidth` ×
 * `liftHeight` pt (absolute, not scaled from the iPhone's button), and a
 * touch that lands off it sends it to the touched cell (see `DragGeometry.widths`).
 */
export const PAD_DRAG: DragParams = {
  ...DRAG,
  latency: 33.838,
  followResponse: 0.1089,
  followDamping: 1.4558,
  seekResponse: 0.2692,
  seekDamping: 0.6835,
  seekBlend: 227.2853,
  seekDistance: 0,
  pulseMax: 303.4677,
  rubberLength: 8,
  rubberStiffness: 0.0589,
  liftWidth: 14.862,
  liftWidthScale: 0.0706,
  widthResponse: 0.2608,
  widthDamping: 1.0104,
  liftHeight: 17.9688,
  liftResponse: 0.3607,
  liftDamping: 1.0562,
  deformMax: 0,
  deformSpeed: 22.7688,
  deformSquash: 0.6114,
  deformResponse: 0.4328,
  deformDamping: 0.0211,
  platterResponse: 0.3525,
  platterDamping: 0.7143,
  // A finger walked off in holds, tools/surfaces/walks/pad3.txt (the labels and the edge the lens isn't at, from 200 to 1350 pt off). The old linear fit had seen short drags only: 1/3 of the shift at the screen's edge, 3x the height.
  platterPast: { shiftX: 0.065, shiftY: 0.0093, widen: 0.95, narrow: 0.061, travelShift: 0.0155 },
  platterGrowW: 16,
  platterGrowH: 2.05,
  platterWidenX: 0.0234,
  platterNarrowY: 0.0793,
  platterFlattenX: 0.0023,
  platterTallerY: 0.0245,
  platterShiftX: 0.0158,
  platterShiftY: -0.0149,
  pulseSpeed: 901.7095,
  pulseResponse: 0.6843,
  pulseDamping: 0.6273,
  pulseMean: 20.2612,
  releaseResponse: 0.3425,
  releaseDamping: 1.0766,
};

/**
 * A quick tap on the iPad's top bar: the same lens with far less of the drags' pulse, which flattened it: web/scripts/pad-tap-fit.mjs, on the
 * lens's frame as traced (it has its transform in it: multiplied again, these targets ran 5-15% high). 4.1 pt rms, held out.
 */
export const PAD_TAP = {
  ...PAD_DRAG,
  // Its own fit (to the frame, a tap's bounds not separated): the drag's stretch as it was then.
  liftWidthScale: 0,
  deformMax: 0.2156,
  deformSpeed: 22.7688,
  deformResponse: 0.4328,
  deformDamping: 0.0211,
  pulseSpeed: 896.0058,
  pulseMean: 37.8438,
  liftResponse: 0.3221,
  liftDamping: 1.2352,
  liftHeight: 24.9544,
  liftWidth: 17.2318,
  pulseMax: 66.6626,
  pulseResponse: 0.5355,
  pulseDamping: 0.3919,
  deformSquash: 0.6783,
  seekBlend: 408.7899,
  seekResponse: 0.2599,
  seekDamping: 0.6573,
  tapBumpSize: 3,
  tapBumpGrow: 0.012,
  tapBumpAt: 60,
  tapBumpLate: 1.5,
  tapBumpWidth: 45,
  tapBumpNarrow: 0.5,
};

/**
 * A tap's rebound, past what the drag's springs do: once there the lens goes tall and narrow for a moment, later and more the farther it came.
 * iOS's peak: 47-61 pt, median 53, at ~180 ms for the next cell and up to ~450 ms across the bar; identical taps vary by ~8 pt, so this only
 * brings the typical peak (48 without it) up to it (fit unchanged). `tapBump*`, a bell on `t`, ms from touch-down.
 */
export function padTapBump(t: number, travel: number, p: { tapBumpSize: number; tapBumpGrow: number; tapBumpAt: number; tapBumpLate: number; tapBumpWidth: number; tapBumpNarrow: number }) {
  const u = (t - (p.tapBumpAt + p.tapBumpLate * travel)) / p.tapBumpWidth;
  const taller = (p.tapBumpSize + p.tapBumpGrow * travel) * Math.exp(-0.5 * u * u);
  return { taller, narrower: taller * p.tapBumpNarrow };
}

/**
 * The iPhone Duo's vertical strip: the same model with x and y swapped (a lens's "width" is its height on screen),
 * fit by web/scripts/duo-fit.mjs. It lifts far more across the strip than along it (44 x 58 -> ~89 x 85 pt).
 */
export const DUO_DRAG: DragParams = {
  ...PAD_DRAG,
  liftWidthScale: 0,
  pulseMean: 37.8438,
  latency: 32.0386,
  followResponse: 0.1456,
  followDamping: 2.0274,
  seekResponse: 0.3997,
  seekDamping: 0.8113,
  liftWidth: 27.1379,
  liftHeight: 28.9888,
  liftResponse: 0.2674,
  liftDamping: 1.0631,
  deformMax: 1.024,
  deformSpeed: 200.6203,
  deformSquash: 1.1712,
  deformResponse: 0.1283,
  deformDamping: 0.2013,
  pulseMax: 152.0477,
  pulseResponse: 0.6719,
  pulseDamping: 0.6843,
  // The strip's first swell, from touch-down (212 -> ~229 pt along itself, a little across); then it widens (STRIP_EXPAND).
  platterGrowW: 17.9886,
  platterGrowH: 4.7408,
  // tools/surfaces/walks/duo1.txt: icons along the strip for a finger 428 pt past its top (-6.8 center, +5% spread), and 340 pt off its side (-2.7 across).
  platterPast: { shiftX: 0.0234, shiftY: 0.0078, widen: 0.87, narrow: 0.018, travelShift: 0 },
  releaseResponse: 0.2814,
  releaseDamping: 1.9878,
  rubberLength: 3.0728,
  rubberStiffness: 0.2459,
  pulseSpeed: 920.4009,
  platterResponse: 0.3129,
  platterDamping: 0.8679,
  platterShiftX: 0.0001,
  seekBlend: 496,
};

/** Integration step (ms), as in the fit. */
const STEP = 2;
/** The button the lift sizes were measured on. */
const MEASURED = { width: 95, height: 54 };

export type DragGeometry = {
  /** Tab centers (x), left to right. */
  tabs: number[];
  /** Resting lens (button) size and center y. */
  button: { width: number; height: number; cy: number };
  platter: { cx: number; cy: number; width: number; height: number };
  /**
   * The iPad top bar: each cell's width. The lens's bounds take the width of the cell under the FINGER (by the cells' edges,
   * wherever the lens is), in steps of the same ~260 ms whatever the speed (tools/scratch/ls_steps.py); the lift and stretch are absolute, and a touch off the lens sends it to the touched cell,
   * keeping that cell's offset from the finger.
   */
  widths?: number[];
};

export type DragFrame = {
  lens: Rect;
  /** The lens's capsule before its stretch (with `widths`). */
  shape?: { width: number; height: number };
  pillAlpha: number;
  platter: { dw: number; dh: number; dx: number; dy: number };
};

type Phase = "began" | "moved" | "ended" | "cancelled";

/** A spring value and its velocity (per second). */
type Spring = { x: number; v: number };

function step(s: Spring, target: number, response: number, damping: number, dt: number) {
  const k = (2 * Math.PI / response) ** 2;
  const c = (4 * Math.PI * damping) / response;
  s.v += (k * (target - s.x) - c * s.v) * dt;
  s.x += s.v * dt;
}

function rubber(x: number, lo: number, hi: number, params: DragParams) {
  const { rubberLength: l, rubberStiffness: k } = params;
  if (x > hi) return hi + l * (1 - 1 / (1 + (k * (x - hi)) / l));
  if (x < lo) return lo - l * (1 - 1 / (1 + (k * (lo - x)) / l));
  return x;
}

/**
 * The lens, fill and platter driven by one touch at a time; `advance` to
 * each animation frame. Touches take effect `DRAG.latency` ms after their
 * timestamps, as on iOS.
 */
export class DragPhysics {
  private queue: { time: number; x: number; y: number; phase: Phase }[] = [];
  private time: number;
  private u: Spring;
  private lift: Spring = { x: 0, v: 0 };
  /** The cell's width the lens has taken (iPad). */
  private cellWidth: Spring = { x: 0, v: 0 };
  private deform: Spring = { x: 0, v: 0 };
  private pulse: Spring = { x: 0, v: 0 };
  /** The lens's speed every step (for the pulse's delay), and the pulse's running mean of its drive. */
  private speeds: number[] = [];
  private meanDrive = 0;
  private fade: Spring = { x: 0, v: 0 };
  private pw: Spring = { x: 0, v: 0 };
  private ph: Spring = { x: 0, v: 0 };
  private ox: Spring = { x: 0, v: 0 };
  private oy: Spring = { x: 0, v: 0 };
  private pressed = false;
  private fx = 0;
  private fy = 0;
  private x0 = 0;
  private y0 = 0;
  private offset = 0;
  private seekFrom = -Infinity;
  private downAt = -Infinity;
  private rest: number;
  private before: number;
  /** The tab the lens was sent to by the last lift-off, until read by `takeRelease`. */
  private released: number | null = null;

  constructor(
    private geometry: DragGeometry,
    /** Lens center x now, and the selected tab it rests on. */
    lensX: number,
    selected: number,
    now: number,
    private params: DragParams = DRAG,
  ) {
    this.u = { x: lensX, v: 0 };
    if (geometry.widths) this.cellWidth.x = interpolate(lensX, geometry.tabs, geometry.widths);
    this.rest = selected;
    this.before = selected;
    this.time = now;
  }

  /** From now on, these (the finger's lifted, and it was a tap). */
  use(params: DragParams) {
    this.params = params;
  }

  input(time: number, x: number, y: number, phase: Phase) {
    this.queue.push({ time: time + this.params.latency, x, y, phase });
  }

  /** The tab a lift-off at `x` will choose, ahead of the lift-off's input reaching the lens (latency, a short touch held up). */
  chosenBy(x: number): number {
    return this.nearest(this.queue.some((e) => e.phase === "began") ? x : x + this.offset);
  }

  /** The tab chosen by a lift-off, once (null if none since the last call). */
  takeRelease(): number | null {
    const index = this.released;
    this.released = null;
    return index;
  }

  get touching() {
    return this.pressed || this.queue.length > 0;
  }

  /** At rest on a tab, nothing pending: the bar can drop back to its static rendering. */
  get settled() {
    const g = this.geometry;
    return (
      !this.touching &&
      Math.abs(this.u.x - g.tabs[this.rest]) < 0.01 &&
      Math.abs(this.u.v) < 1 &&
      (!g.widths || Math.abs(this.cellWidth.x - g.widths[this.rest]) < 0.01) &&
      [this.lift, this.deform, this.pulse, this.fade, this.pw, this.ph, this.ox, this.oy].every((s) => Math.abs(s.x) < 0.005 && Math.abs(s.v) < 0.5)
    );
  }

  get restIndex() {
    return this.rest;
  }

  advance(now: number): DragFrame {
    while (this.time + STEP <= now) {
      this.apply(this.time);
      this.integrate(STEP / 1000);
      this.time += STEP;
    }
    return this.frame();
  }

  private nearest(x: number) {
    const tabs = this.geometry.tabs;
    let best = 0;
    for (let i = 1; i < tabs.length; i++) if (Math.abs(tabs[i] - x) < Math.abs(tabs[best] - x)) best = i;
    return best;
  }

  /** The cell the finger is on, by the cells' edges (past the ends, the end's). */
  private under(x: number) {
    const { tabs, widths } = this.geometry;
    for (let i = 0; i < tabs.length - 1; i++) if (x < tabs[i] + widths![i] / 2) return i;
    return tabs.length - 1;
  }

  private apply(t: number) {
    const g = this.geometry;
    while (this.queue.length && this.queue[0].time <= t) {
      const { x, y, phase } = this.queue.shift()!;
      this.fx = x;
      this.fy = y;
      if (phase === "began") {
        this.pressed = true;
        this.downAt = t;
        this.x0 = x;
        this.y0 = y;
        this.before = this.rest;
        // The lens keeps its offset from a finger that lands on it; one that lands elsewhere it seeks.
        const onLens = Math.abs(x - g.tabs[this.rest]) <= (g.widths ? g.widths[this.rest] : g.button.width) / 2;
        this.offset = onLens ? this.u.x - x : g.widths ? g.tabs[this.nearest(x)] - x : 0;
        this.seekFrom = onLens ? -Infinity : t;
      } else if (phase === "ended") {
        this.pressed = false;
        this.rest = this.nearest(x + this.offset);
        this.released = this.rest;
      } else if (phase === "cancelled") {
        this.pressed = false;
        this.rest = this.before;
      }
    }
  }

  private integrate(dt: number) {
    const D = this.params;
    const g = this.geometry;
    const t = this.time;
    if (this.pressed) {
      const target = rubber(this.fx + this.offset, g.tabs[0], g.tabs[g.tabs.length - 1], D);
      const blend =
        this.seekFrom === -Infinity
          ? 1
          : D.seekDistance > 0
            ? Math.min(1, Math.hypot(this.fx - this.x0, this.fy - this.y0) / D.seekDistance)
            : D.seekBlend > 0
              ? Math.min(1, (t - this.seekFrom) / D.seekBlend)
              : 1;
      const r = D.seekResponse + (D.followResponse - D.seekResponse) * blend;
      const z = D.seekDamping + (D.followDamping - D.seekDamping) * blend;
      step(this.u, target, r, z, dt);
    } else {
      step(this.u, g.tabs[this.rest], D.releaseResponse, D.releaseDamping, dt);
    }
    step(this.lift, this.pressed ? 1 : 0, D.liftResponse, D.liftDamping, dt);
    if (g.widths) step(this.cellWidth, g.widths[this.pressed ? this.under(this.fx) : this.rest], D.widthResponse, D.widthDamping, dt);
    step(this.deform, D.deformMax * Math.tanh(Math.abs(this.u.v) / D.deformSpeed), D.deformResponse, D.deformDamping, dt);
    if (D.pulseMax > 0) {
      this.speeds.push(Math.abs(this.u.v));
      const lag = Math.round(D.pulseDelay / STEP);
      if (this.speeds.length > lag + 1) this.speeds.shift();
      const drive = Math.tanh(this.speeds[0] / D.pulseSpeed);
      this.meanDrive += (drive - this.meanDrive) * Math.min(1, STEP / D.pulseMean);
      step(this.pulse, this.pressed ? D.pulseMax * (drive - this.meanDrive) : 0, D.pulseResponse, D.pulseDamping, dt);
    }
    const fading = this.pressed || t < this.downAt + D.fadeMin;
    step(this.fade, fading ? 1 : 0, fading ? D.fadeOutResponse : D.fadeInResponse, 1, dt);
    let tw = 0;
    let th = 0;
    let tx = 0;
    let ty = 0;
    if (this.pressed) {
      const dx = Math.abs(this.fx - this.x0);
      const dy = Math.abs(this.fy - this.y0);
      tw = D.platterGrowW + D.platterWidenX * dx - D.platterNarrowY * dy;
      th = D.platterGrowH - D.platterFlattenX * dx + D.platterTallerY * dy;
      tx = D.platterShiftX * (this.fx - this.x0);
      ty = D.platterShiftY * (this.fy - this.y0);
      const past = D.platterPast;
      if (past) {
        // By how far the finger is past the pressed bar's sides, plus a little for its travel to them.
        const { platter } = this.geometry;
        const halfW = (platter.width + D.platterGrowW) / 2;
        const halfH = (platter.height + D.platterGrowH) / 2;
        const off = this.fx - platter.cx;
        const edge = platter.cx + Math.sign(this.fx - this.x0) * halfW;
        const travel = Math.min(dx, Math.abs(edge - this.x0));
        const outX = Math.max(0, Math.abs(off) - halfW);
        const outY = Math.max(0, Math.abs(this.fy - platter.cy) - halfH);
        tx = Math.sign(this.fx - this.x0) * past.travelShift * travel + Math.sign(off) * past.shiftX * outX;
        ty = Math.sign(this.fy - platter.cy) * past.shiftY * outY;
        const grown = past.widen * Math.abs(tx) - past.narrow * outY;
        tw = D.platterGrowW + grown;
        th = D.platterGrowH - (grown * platter.height) / platter.width;
      }
    }
    step(this.pw, tw, D.platterResponse, D.platterDamping, dt);
    step(this.ph, th, D.platterResponse, D.platterDamping, dt);
    step(this.ox, tx, D.platterResponse, D.platterDamping, dt);
    step(this.oy, ty, D.platterResponse, D.platterDamping, dt);
  }

  private frame(): DragFrame {
    const D = this.params;
    const { button, platter, widths } = this.geometry;
    const scale = button.height / MEASURED.height;
    const sx = 1 + this.pw.x / platter.width;
    const sy = 1 + this.ph.x / platter.height;
    const stretch = this.deform.x + this.pulse.x;
    const width = widths
      ? this.cellWidth.x + this.lift.x * (D.liftWidth + D.liftWidthScale * this.cellWidth.x) + stretch
      : button.width + this.lift.x * (D.liftWidth - MEASURED.width) * scale + stretch * scale;
    const height = widths
      ? button.height + this.lift.x * D.liftHeight - D.deformSquash * stretch
      : button.height + this.lift.x * (D.liftHeight - MEASURED.height) * scale - D.deformSquash * stretch * scale;
    // The lens is drawn in the platter: scaled about its center and shifted with it.
    const cx = platter.cx + this.ox.x + (this.u.x - platter.cx) * sx;
    const cy = platter.cy + this.oy.x + (button.cy - platter.cy) * sy;
    return {
      lens: { x: cx - width / 2, y: cy - height / 2, width, height },
      // iOS's lens is a capsule of these bounds under a scale, which is the stretch: only that bends its caps.
      ...(widths ? { shape: { width: width - stretch, height: height + D.deformSquash * stretch } } : null),
      pillAlpha: 1 - this.fade.x,
      platter: { dw: this.pw.x, dh: this.ph.x, dx: this.ox.x, dy: this.oy.x },
    };
  }
}

/** Piecewise-linear `ys` over ascending `xs`, held flat past either end. */
function interpolate(x: number, xs: number[], ys: number[]) {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) {
    if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
  }
  return ys[ys.length - 1];
}
