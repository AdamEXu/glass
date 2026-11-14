/**
 * The Slider's thumb under a finger (a UISlider on iOS 27.2: `_UISliderGlassVisualElement`, its thumb a `_UILiquidLensView`),
 * fit to its layers' presentation values on the iPhone 18 Pro (GlassDemo `-fixture slider -trace`, GestureRunner;
 * web/scripts/slider-fit.mjs, which simulates this class). Lengths in pt, times in ms, springs as SwiftUI's response (s) /
 * damping fraction.
 *
 * What happens, measured:
 * - Only a touch on the thumb does anything (`SLIDER_HIT`): the track doesn't jump, not on a tap, a hold or a drag from it.
 * - A touch-down lifts the thumb (37 x 24 -> 57.35 x 37.2, overshooting to ~59.8 x 38.8) and it stays where it is: a touch off
 *   its center keeps that offset.
 * - The value doesn't move until the finger has gone `gate` pt in any direction (a pan's hysteresis); that travel is lost:
 *   translation counts from `gate` along the direction it left in. `onEditingChanged(true)` runs then, not on touch-down: a tap
 *   or a press changes and reports nothing.
 * - The value follows x alone, a pt of finger = 1 / track width of the range, so the thumb, with 37 pt less to travel, slips
 *   behind the finger. There is no cancel, y is ignored however far.
 * - Past the range's ends the value stops, and the thumb and the track's own far end rubber-band.
 * - A touch-up with the finger moving throws: the value (and `onEditingChanged(false)` when it stops) runs on along a spring, ~.1 s of the thumb's speed
 *   past where the finger left it, measured to 7800 pt/s with no limit. Into an end the thumb goes no further than a drag's rubber: ~11 pt at any speed, back in ~.5 s. iOS takes the finger's speed from its last moves: a finger still moving a little
 *   has no throw; the simulator's finger, with no moves at all while held, throws even seconds later (a real one always
 *   trembles, so `throwGap` here: moves older than that don't count).
 * - With a step the value snaps to the nearest and the thumb springs between steps.
 * - Set from code with no animation it jumps, thumb and fill together; `withAnimation` springs, no lift (like `Toggle`).
 */
export const SLIDER_PHYSICS = {
  /** A touch takes effect this long after it was received. */
  latency: 17.2791,
  gate: 10,
  /** The drawn thumb follows the value, a little late and with a little swing. */
  followResponse: 0.0214,
  followDamping: 1.0505,
  /** The finger's speed: over this window (ms) before its last move. */
  speedWindow: 90,
  /** The throw, in pt of the thumb's travel: `throwGain` x (speed / 1000 pt/s) ^ `throwPower`, nothing under `throwFloor` pt/s. */
  throwGain: 132.3943,
  throwPower: 0.862,
  throwFloor: 81.881,
  /** How long after its last move a finger counts as still (the simulator has no such limit: fits run with Infinity). */
  throwGap: 80,
  /** All a flick's speed comes from two moves: UIKit believes this share of it (fl-mid, fl-wide: a run of .034 s of speed against ~.1, at 390 to 5500 pt/s). */
  twoMoves: 0.36,
  /** Moves closer than this (ms) count as one. */
  moveMerge: 4,
  /** The fastest the thumb sets off on a throw into an end (pt/s): however hard the fling, it goes no further past it (fl-ends, to 9000 pt/s of finger). */
  throwCap: 4000,
  releaseResponse: 0.3799,
  releaseDamping: 1.045,
  /** The same spring's response past an end: the far end stays out ~20 ms longer (fl-ends: thickness 4.02 at 266 ms against 4.39 with one spring). */
  pastResponse: 0.41,
  /** Between steps. */
  stepResponse: 0.0253,
  stepDamping: 1.3486,
  rubberLength: 13.6,
  rubberStiffness: 0.69,
  /** How much the track's far end stretches and its near end shifts, against the thumb's own run past the end. */
  trackStretch: 0.625,
  trackShift: 0.35,
  /** The lift's size, pressed and released; the glass's strength (fill = 1 - glass) rises with the size and falls on its own. */
  liftResponse: 0.2164,
  liftDamping: 0.565,
  sizeResponse: 0.4972,
  sizeDamping: 0.6774,
  glassResponse: 0.4845,
  glassDamping: 0.8874,
  /** A short touch stays lifted this long. */
  minHold: 229.8023,
  frostRadius: 6,
  frostResponse: 0.46,
  frostDamping: 0.85,
  frostSigma: 1,
  /** The stretch along the motion: wider and flatter by this fraction with speed (pt/s), rebounding when it stops. */
  stretchMax: 0.1486,
  stretchSpeed: 1100.2896,
  stretchResponse: 0.4987,
  /** The droplet leans with its stretch: its center moves back along the motion by this much of the width gained (its leading edge holds). */
  stretchShift: 0.2072,
  stretchDamping: 0.13,
  /**
   * iPad only: once the pan's recognized, the value waits this long (ms) and takes up from where the finger is by then, so a fast drag
   * loses more than the gate (-6 pt at 300 pt/s, -14 at 500), a slow one nothing. 0: none (iPhone and Duo).
   */
  slipHold: 0,
  /** Letting go, the thumb sets off this much later than the touch-up. */
  releaseDelay: 19.35,
};

export type SliderParams = typeof SLIDER_PHYSICS;

/** The iPad: the same but for the pan's hold (iPadOS 27.2 simulator; web/scripts/slider-fit.mjs --data pad.json). */
export const PAD_SLIDER_PHYSICS: SliderParams = { ...SLIDER_PHYSICS, slipHold: 25 };

/** In the browser: its own input and compositing latency is already more than iOS's (`latency`, for replays of the trace). */
export const SLIDER_LIVE: SliderParams = { ...SLIDER_PHYSICS, latency: 0 };
export const PAD_SLIDER_LIVE: SliderParams = { ...PAD_SLIDER_PHYSICS, latency: 0 };

/** UISlider's sizes (pt): whatever the control size or device. */
export const SLIDER_SIZE = {
  height: 31,
  trackHeight: 6,
  /** The track's top in the frame, the thumb's center at rest and lifted: at rest it hangs half a pt lower. */
  trackTop: 12.5,
  restY: 16,
  liftY: 15.5,
  thumbWidth: 37,
  thumbHeight: 24,
  liftedWidth: 57.35,
  liftedHeight: 37.2,
  tick: 3,
  tickY: 23,
};

/** Where a touch takes: around the thumb's center (22 yes, 26 no; 14 yes, 18 no, the frame's half height is 15.5). */
export const SLIDER_HIT = { x: 24, y: 15.5 };

/** The drag's rebase and everything the thumb does past the range are per slider. */
export type SliderShape = {
  /** The track's width (pt). */
  width: number;
  /** enabledBounds as fractions of the range. */
  low: number;
  high: number;
  /** The step as a fraction of the range, 0: none. */
  step: number;
  /** `ticks:` as fractions: the value stops only at them (sl-ticks: a value of .5 between .33 and .9 stands at .33). */
  stops?: number[];
  /** `.sliderThumbVisibility(.hidden)`: the track is the control. */
  bare?: boolean;
};

/** The nearest of the stops. */
export const nearestStop = (v: number, stops: number[]) => stops.reduce((best, s) => (Math.abs(s - v) < Math.abs(best - v) ? s : best), stops[0]);

export type SliderFrame = {
  /** The value now (fraction of the range), as `onChange` gets it. */
  value: number;
  /** The lens's center x in the track's frame, and its size. */
  x: number;
  width: number;
  height: number;
  /** The fill's end, in the track's frame: where the value is (not the lens's late, swinging x). */
  fillEnd: number;
  /** How far past the track's own ends the rubber has it (pt of the lens): < 0 left, > 0 right. */
  over: number;
  /** How lifted: 0 at rest, 1 under a finger (a bare track's growth). */
  lift: number;
  glass: number;
  frost: number;
  strength: number;
  lifted: boolean;
  /** Under a finger or held by a short touch's minimum: the lens stands half a pt higher and off the whole-pt grid. */
  held: boolean;
};

type Phase = "began" | "moved" | "ended" | "cancelled";
type Spring = { x: number; v: number };

const STEP = 2;

/** The field against the settled lens's: past the lifted size the rim is ~1.25 x. Growing and shrinking it stays the rim alone (rel-pressfield, rel-field). */
export const fieldStrength = (lift: number) => (lift >= 1 ? 1 + Math.min(1, (lift - 1) / 0.1) * 0.25 : 1);

function step(s: Spring, target: number, response: number, damping: number, dt: number) {
  const k = ((2 * Math.PI) / response) ** 2;
  const c = (4 * Math.PI * damping) / response;
  s.v += (k * (target - s.x) - c * s.v) * dt;
  s.x += s.v * dt;
}

/** The thumb's x in the track's frame at a fraction. */
export const thumbAt = (fraction: number, width: number) => SLIDER_SIZE.thumbWidth / 2 + (width - SLIDER_SIZE.thumbWidth) * fraction;

/** The fill's end at a fraction: the thumb's center, but over the last 2% at each end straight to the track's end (sl-ramp, sl-r150, sl-r380). */
export function fillAt(fraction: number, width: number): number {
  if (fraction < 0.02) return (thumbAt(0.02, width) * fraction) / 0.02;
  if (fraction > 0.98) return width - ((width - thumbAt(0.98, width)) * (1 - fraction)) / 0.02;
  return thumbAt(fraction, width);
}

export class SliderPhysics {
  private P: SliderParams;
  private S: SliderShape;
  private queue: { time: number; x: number; y: number; phase: Phase }[] = [];
  private time: number;
  /** The value, a fraction of the range; `raw` keeps running past its ends. */
  private value: number;
  private raw: number;
  /** The value's own motion, when thrown or stepping. */
  private thrown: Spring = { x: 0, v: 0 };
  private throwTarget = 0;
  private throwing = false;
  private steppedThrow = false;
  private lens: Spring;
  private size: Spring = { x: 0, v: 0 };
  private glass: Spring = { x: 0, v: 0 };
  private stretch: Spring = { x: 0, v: 0 };
  private heading = 1;
  private frost: Spring = { x: 1, v: 0 };
  private pressed = false;
  private downAt = -Infinity;
  private letGoAt = -Infinity;
  private releasedAt = -Infinity;
  private x0 = 0;
  private y0 = 0;
  private finger = 0;
  private recognized = false;
  private slipUntil = 0;
  private grab = 0;
  private origin = 0;
  /** A recent history of the finger's moves, for its speed. */
  private moves: { t: number; x: number }[] = [];
  private editing = false;
  private editChanges: boolean[] = [];
  /** A set from code: springs there, no lift. */
  private animating = false;

  constructor(value: number, now: number, shape: SliderShape, params: SliderParams = SLIDER_PHYSICS) {
    this.P = params;
    this.S = shape;
    this.value = value;
    this.raw = value;
    this.time = now;
    this.lens = { x: thumbAt(value, shape.width), v: 0 };
    this.thrown = { x: thumbAt(value, shape.width), v: 0 };
  }

  input(time: number, x: number, y: number, phase: Phase) {
    this.queue.push({ time: time + this.P.latency, x, y, phase });
  }

  /** `onEditingChanged` calls since the last read. */
  takeEditing(): boolean[] {
    const out = this.editChanges;
    this.editChanges = [];
    return out;
  }

  /** The value from outside (a controlled prop, the keyboard): with `animated` it springs there, otherwise it jumps. */
  setValue(value: number, animated: boolean) {
    if (this.pressed) return;
    this.value = value;
    this.raw = value;
    const x = thumbAt(value, this.S.width);
    this.throwing = false;
    if (animated) {
      this.animating = true;
      this.throwTarget = x;
    } else {
      this.animating = false;
      this.lens = { x, v: 0 };
      this.thrown = { x, v: 0 };
    }
  }

  get settled() {
    const x = thumbAt(this.value, this.S.width);
    return (
      !this.pressed &&
      this.queue.length === 0 &&
      this.time >= this.letGoAt &&
      !this.throwing &&
      !this.animating &&
      Math.abs(this.lens.x - x) < 0.01 &&
      Math.abs(this.lens.v) < 1 &&
      [this.size, this.glass, this.stretch].every((s) => Math.abs(s.x) < 0.004 && Math.abs(s.v) < 0.1)
    );
  }

  advance(now: number): SliderFrame {
    while (this.time + STEP <= now) {
      this.apply(this.time);
      this.integrate(STEP / 1000);
      this.time += STEP;
    }
    return this.frame();
  }

  private snap(v: number) {
    const { low, high, step: st, stops } = this.S;
    const clamped = Math.min(high, Math.max(low, v));
    if (stops?.length) return nearestStop(clamped, stops);
    return st > 0 ? Math.min(high, Math.max(low, Math.round(clamped / st) * st)) : clamped;
  }

  private setEditing(on: boolean) {
    if (on === this.editing) return;
    this.editing = on;
    this.editChanges.push(on);
  }

  private speed(gapOk: boolean) {
    const m = this.moves;
    if (m.length < 2 || !gapOk) return 0;
    const last = m[m.length - 1];
    let first = last;
    let count = 1;
    for (let i = m.length - 2; i >= 0 && last.t - m[i].t <= this.P.speedWindow; i--, count++) first = m[i];
    const dt = last.t - first.t;
    return dt > 0 ? (((last.x - first.x) / dt) * 1000 * (count === 2 ? this.P.twoMoves : 1)) : 0;
  }

  private apply(t: number) {
    const P = this.P;
    const { width } = this.S;
    while (this.queue.length && this.queue[0].time <= t) {
      const { time, x, y, phase } = this.queue.shift()!;
      this.finger = x;
      if (phase === "began") {
        this.pressed = true;
        this.downAt = t;
        this.letGoAt = Infinity;
        this.releasedAt = -Infinity;
        this.x0 = x;
        this.y0 = y;
        this.recognized = false;
        this.moves = [];
        this.throwing = false;
        this.animating = false;
        this.grab = this.value;
        continue;
      }
      if (phase === "moved" || phase === "ended") {
        const last = this.moves[this.moves.length - 1];
        // Moves all but on top of each other (a mouse's, coalesced or in a burst) are one sample: over their tiny gap the speed is nonsense.
        if (phase === "moved" && last && time - last.t < P.moveMerge) {
          last.x = x;
          last.t = time;
        } else if (phase === "moved" && (!last || last.x !== x)) this.moves.push({ t: time, x });
        if (this.moves.length > 24) this.moves.shift();
        if (!this.recognized) {
          const dx = x - this.x0;
          const dy = y - this.y0;
          const d = Math.hypot(dx, dy);
          if (d >= P.gate) {
            this.recognized = true;
            // Translation counts from the hysteresis's edge, along the way the finger left.
            this.origin = this.x0 + (dx / d) * P.gate;
            this.slipUntil = t + P.slipHold;
          }
        }
        // The iPad's hold: the thumb waits, then catches up. (Dropping that travel left it far behind a quick drag.)
        if (this.recognized && t >= this.slipUntil) {
          this.raw = this.grab + (x - this.origin) / width;
          const next = this.snap(this.raw);
          // It tells on the first change: pushing against an end from there reports nothing.
          if (next !== this.value) this.setEditing(true);
          this.value = next;
        }
      }
      if (phase === "ended" || phase === "cancelled") {
        // Pulled past an end, the throw's spring starts from the finger's own run past it, which the rubber shows as where the thumb is.
        const here = this.recognized && this.raw > this.S.high ? thumbAt(this.S.high, width) + (this.raw - this.S.high) * width : this.recognized && this.raw < this.S.low ? thumbAt(this.S.low, width) - (this.S.low - this.raw) * width : this.target();
        this.pressed = false;
        this.releasedAt = t;
        this.letGoAt = Math.max(t, this.downAt + P.minHold);
        const last = this.moves[this.moves.length - 1];
        const fresh = !!last && time - last.t <= P.throwGap;
        const speed = this.recognized && phase === "ended" ? this.speed(fresh) : 0;
        // The thumb's pt per second.
        const rate = speed * ((width - SLIDER_SIZE.thumbWidth) / width);
        const a = Math.abs(rate);
        const kick = a > P.throwFloor ? Math.sign(rate) * P.throwGain * ((a - P.throwFloor) / 1000) ** P.throwPower : 0;
        if (this.recognized) {
          // With a step, a throw takes one step at most (a flick that ended short of .75 of the way landed on the next: sl-step). `ticks:` have no such limit:
          // the run-on from where the finger left it picks the stop (fl-ticks).
          const thrown = kick / (width - SLIDER_SIZE.thumbWidth);
          const stops = !!this.S.stops?.length;
          const target = stops ? this.snap(this.raw + thrown) : this.snap(this.value + (this.S.step > 0 ? Math.sign(thrown) * Math.min(Math.abs(thrown), this.S.step) : thrown));
          this.value = target;
          this.raw = target;
          // Into an end a stepped slider throws like a plain one, `ticks:` everywhere (fl-step, fl-ticks): only between steps does it spring from step to step.
          this.steppedThrow = this.S.step > 0 && !stops && target > this.S.low && target < this.S.high;
          this.thrown = { x: here, v: this.steppedThrow ? 0 : target === this.S.low || target === this.S.high ? Math.max(-P.throwCap, Math.min(P.throwCap, rate)) : rate };
          this.throwTarget = thumbAt(target, width);
          this.throwing = true;
        }
      }
    }
  }

  private get discrete() {
    return this.S.step > 0 || !!this.S.stops?.length;
  }

  private rubber(d: number) {
    const { rubberLength: L, rubberStiffness: s } = this.P;
    return L * (1 - 1 / (1 + (s * d) / L));
  }

  /** A throw's spring runs on past the range's ends unseen: what shows of it is the same rubber as a drag's. */
  private pastEnds(x: number): number {
    const { width, low, high } = this.S;
    const hi = thumbAt(high, width);
    const lo = thumbAt(low, width);
    if (x > hi) return hi + this.rubber(x - hi);
    if (x < lo) return lo - this.rubber(lo - x);
    return x;
  }

  /** Where the value's thumb is now, rubber included. */
  private target(): number {
    const { width, low, high } = this.S;
    if (this.animating) return this.thrown.x;
    if (this.throwing) return this.pastEnds(this.thrown.x);
    const at = thumbAt(this.value, width);
    if (!this.pressed || !this.recognized) return at;
    if (this.raw > high) return thumbAt(high, width) + this.rubber((this.raw - high) * width);
    if (this.raw < low) return thumbAt(low, width) - this.rubber((low - this.raw) * width);
    return at;
  }

  private integrate(dt: number) {
    const P = this.P;
    const t = this.time;
    if (this.animating) {
      step(this.thrown, this.throwTarget, P.releaseResponse, P.releaseDamping, dt);
      if (Math.abs(this.thrown.x - this.throwTarget) < 0.01 && Math.abs(this.thrown.v) < 1) this.animating = false;
    } else if (this.throwing && t >= this.releasedAt + P.releaseDelay) {
      const past = this.thrown.x !== this.pastEnds(this.thrown.x);
      const r = this.steppedThrow ? P.stepResponse : past ? P.pastResponse : P.releaseResponse;
      const d = this.steppedThrow ? P.stepDamping : P.releaseDamping;
      step(this.thrown, this.throwTarget, r, d, dt);
      if (Math.abs(this.thrown.x - this.throwTarget) < 0.02 && Math.abs(this.thrown.v) < 1) {
        this.throwing = false;
        this.setEditing(false);
      }
    }
    if (!this.pressed && !this.throwing && this.recognized) {
      this.setEditing(false);
      this.recognized = false;
    }
    const stepping = this.discrete && this.pressed;
    step(this.lens, this.target(), stepping ? P.stepResponse : P.followResponse, stepping ? P.stepDamping : P.followDamping, dt);
    const lifted = this.pressed || (t >= this.downAt && t < this.letGoAt);
    if (lifted) {
      step(this.size, 1, P.liftResponse, P.liftDamping, dt);
      step(this.glass, 1, P.liftResponse, P.liftDamping, dt);
      this.frost.x = Math.max(0, 1 - this.size.x);
      this.frost.v = 0;
    } else {
      step(this.frost, 1, P.frostResponse, P.frostDamping, dt);
      step(this.size, 0, P.sizeResponse, P.sizeDamping, dt);
      step(this.glass, 0, P.glassResponse, P.glassDamping, dt);
    }
    if (Math.abs(this.lens.v) > 20) this.heading = Math.sign(this.lens.v);
    step(this.stretch, P.stretchMax * Math.tanh(Math.abs(this.lens.v) / P.stretchSpeed), P.stretchResponse, P.stretchDamping, dt);
  }

  private frame(): SliderFrame {
    const S = SLIDER_SIZE;
    const k = 1 + this.stretch.x;
    const { width, high, low } = this.S;
    const end = this.target();
    const shown = this.throwing || this.animating ? (end - S.thumbWidth / 2) / (width - S.thumbWidth) : this.value;
    const hi = thumbAt(1, width);
    const lo = thumbAt(0, width);
    const over = end > hi ? end - hi : end < lo ? end - lo : 0;
    const held = this.pressed || (this.time >= this.downAt && this.time < this.letGoAt);
    return {
      value: this.animating ? shown : Math.min(high, Math.max(low, shown)),
      x: this.lens.x - this.heading * this.P.stretchShift * this.stretch.x * (S.thumbWidth + (S.liftedWidth - S.thumbWidth) * this.size.x),
      width: (S.thumbWidth + (S.liftedWidth - S.thumbWidth) * this.size.x) * k,
      height: (S.thumbHeight + (S.liftedHeight - S.thumbHeight) * this.size.x) * (2 - k),
      fillEnd: (this.S.bare ? Math.min(1, Math.max(0, shown)) * width : fillAt(Math.min(1, Math.max(0, shown)), width)) + Math.max(0, over),
      over,
      lift: this.size.x,
      glass: Math.abs(this.glass.x) < 0.002 ? 0 : this.glass.x,
      frost: P_frost(this.P, this.frost.x),
      strength: fieldStrength(this.size.x),
      lifted: this.size.x > 0.004 || this.glass.x > 0.004 || this.pressed,
      held,
    };
  }
}

const P_frost = (P: SliderParams, x: number) => P.frostRadius * x;
