/**
 * The Toggle's thumb under a finger, fit to iOS: the values are measured, not tuned. Lengths in pt, times in ms, springs as
 * SwiftUI's response (s) / damping fraction.
 * - A touch-down anywhere on the switch lifts the thumb; a touch-up lets go, but not before `minHold` after touch-down.
 * - The thumb follows x alone, rubber-banded past its ends; a finger leaving the switch vertically never cancels.
 * - The track flips once the finger has gone `flipTravel` toward the other side, and back within `flipBack` of its touch-down.
 * - On touch-up the state becomes what the track shows if the drag ever flipped it; otherwise it toggles, wherever the thumb is.
 * - Set from code or the keyboard it slides, with no lift.
 */
export const SWITCH_PHYSICS = {
  /** A touch takes effect this long after it was received. */
  latency: 38.6894,
  followResponse: 0.3235,
  followDamping: 1.0376,
  releaseResponse: 0.2214,
  releaseDamping: 1.2463,
  rubberLength: 12.0685,
  rubberStiffness: 0.5771,
  /** The size springs on `lift` pressed and `size` released; the glass (fill = 1 - glass) rises with the lift and falls on its own. */
  liftResponse: 0.2404,
  liftDamping: 0.5487,
  sizeResponse: 0.4625,
  sizeDamping: 0.7072,
  glassResponse: 0.4507,
  glassDamping: 0.9265,
  minHold: 245.5162,
  /**
   * The frost's blur radius is `frostRadius` (1 - lift) while it rises, nothing lifted; letting go it springs back on its
   * own spring. Drawn as a Gaussian of `frostSigma` x radius.
   */
  frostRadius: 6,
  frostResponse: 0.46,
  frostDamping: 0.85,
  frostSigma: 1,
  /** The stretch along the motion: wider and flatter by this fraction with speed (pt/s), rebounding when it stops. */
  stretchMax: 0.0407,
  stretchSpeed: 285.3953,
  stretchResponse: 0.522,
  stretchDamping: 0.1538,
  trackResponse: 0.4777,
  trackDamping: 1.3428,
  trackOffResponse: 0.252,
  trackOffDamping: 1.4641,
  /** How long after a touch-up the thumb and the track set off; the value changes first. */
  releaseDelay: 21.6138,
  trackDelay: 21.3542,
  flipTravel: 25.5,
  /** Needed instead while the thumb is slow, as under a creeping finger. */
  flipTravelSlow: 30,
  flipBack: 1.5,
  /** A release within this much of the touch-down's place, after a flip, takes the flip back too. */
  releaseBack: 3,
  /**
   * iPad only, 0 elsewhere: the pan's gate. Past `slipGate` pt of travel the thumb falls back, and for the thumb and the flip
   * travel stops counting by what the finger covers in `slipTime` ms at its speed so far, at most `slipDrop` pt, or if more,
   * what it had reached `slipHold` ms after `slipTravel` pt.
   */
  slipTravel: 0,
  slipHold: 0,
  slipGate: 0,
  slipDrop: 0,
  slipTime: 0,
};

export type SwitchParams = typeof SWITCH_PHYSICS;

export const PAD_SWITCH_PHYSICS: SwitchParams = { ...SWITCH_PHYSICS, slipTravel: 6.69, slipHold: 26, slipGate: 13, slipDrop: 11, slipTime: 460 };

/** pt, the same at every control size and device: the layout is 61 wide, the drawn track 63. */
export const SWITCH_SIZE = { layoutWidth: 61, width: 63, height: 28, thumbWidth: 37, thumbHeight: 24, inset: 2, liftedWidth: 58, liftedHeight: 38.33 };
export const SWITCH_TRAVEL = SWITCH_SIZE.width - SWITCH_SIZE.thumbWidth - 2 * SWITCH_SIZE.inset;

/**
 * Blend weights for the field's other maps by lift: `over` fully at 1.12, `small` fully from ~0.68. In screen pt the field
 * keeps its strength at every size.
 */
export const fieldOvershoot = (lift: number) => Math.min(1, Math.max(0, (lift - 1) / 0.12));
export const fieldSmall = (lift: number) => Math.min(1, Math.max(0, (0.97 - lift) / 0.29));

export type SwitchFrame = {
  /** The thumb's center from its off position. */
  x: number;
  width: number;
  height: number;
  /** 0 at rest, up to ~1.12 in its overshoot. The white fill's alpha is 1 - this, clamped. */
  glass: number;
  /** Blur radius in iOS's units. */
  frost: number;
  overshoot: number;
  small: number;
  track: number;
};

type Phase = "began" | "moved" | "ended" | "cancelled";
type Spring = { x: number; v: number };

const STEP = 2;

function step(s: Spring, target: number, response: number, damping: number, dt: number) {
  const k = ((2 * Math.PI) / response) ** 2;
  const c = (4 * Math.PI * damping) / response;
  s.v += (k * (target - s.x) - c * s.v) * dt;
  s.x += s.v * dt;
}

function rubber(x: number, hi: number, params: SwitchParams) {
  const band = (d: number) => params.rubberLength * (1 - 1 / (1 + (params.rubberStiffness * d) / params.rubberLength));
  if (x > hi) return hi + band(x - hi);
  if (x < 0) return -band(-x);
  return x;
}

export class SwitchPhysics {
  private params: SwitchParams;
  private queue: { time: number; x: number; phase: Phase }[] = [];
  private time: number;
  private thumb: Spring;
  private size: Spring = { x: 0, v: 0 };
  private glass: Spring = { x: 0, v: 0 };
  private stretch: Spring = { x: 0, v: 0 };
  private frost: Spring = { x: 1, v: 0 };
  private track: Spring;
  private pressed = false;
  private x0 = 0;
  private finger = 0;
  private grab = 0;
  private downAt = -Infinity;
  /** 0 waiting, a time while it holds, -1 past or none. */
  private slipFrom = -1;
  private slipAt = 0;
  private slipHeld = false;
  private movedAt = 0;
  private taken = 0;
  private letGoAt = -Infinity;
  private releasedAt = -Infinity;
  private state: boolean;
  private startState: boolean;
  private flipped = false;
  private wasFlipped = false;
  private trackFrom = -Infinity;
  private trackGoal: boolean;
  private everFlipped = false;
  private chosen: boolean | null = null;

  constructor(state: boolean, now: number, params: SwitchParams = SWITCH_PHYSICS) {
    this.params = params;
    this.state = state;
    this.startState = state;
    this.time = now;
    this.thumb = { x: state ? SWITCH_TRAVEL : 0, v: 0 };
    this.track = { x: state ? 1 : 0, v: 0 };
    this.trackGoal = state;
  }

  /** `x` along the switch, from any origin. */
  input(time: number, x: number, phase: Phase) {
    this.queue.push({ time: time + this.params.latency, x, phase });
  }

  takeChoice(): boolean | null {
    const value = this.chosen;
    this.chosen = null;
    return value;
  }

  get value() {
    return this.state;
  }

  setState(state: boolean, now: number) {
    if (state === this.state && !this.pressed) return;
    this.state = state;
    if (this.pressed) return;
    this.startState = state;
    this.flipped = false;
    this.releasedAt = now;
    this.letGoAt = now;
  }

  get touching() {
    return this.pressed || this.queue.length > 0;
  }

  get settled() {
    const end = this.state ? SWITCH_TRAVEL : 0;
    return (
      !this.touching &&
      this.time >= this.letGoAt &&
      Math.abs(this.thumb.x - end) < 0.01 &&
      Math.abs(this.thumb.v) < 1 &&
      Math.abs(this.track.x - (this.state ? 1 : 0)) < 0.002 &&
      [this.size, this.glass, this.stretch].every((s) => Math.abs(s.x) < 0.004 && Math.abs(s.v) < 0.1)
    );
  }

  advance(now: number): SwitchFrame {
    while (this.time + STEP <= now) {
      this.apply(this.time);
      this.integrate(STEP / 1000);
      this.time += STEP;
    }
    return this.frame();
  }

  private apply(t: number) {
    const P = this.params;
    while (this.queue.length && this.queue[0].time <= t) {
      const { x, phase } = this.queue.shift()!;
      this.finger = x;
      if (phase === "moved" || phase === "ended") this.slip(t, x);
      if (phase === "began") {
        this.pressed = true;
        this.downAt = t;
        this.letGoAt = Infinity;
        this.releasedAt = -Infinity;
        this.x0 = x;
        // The thumb doesn't jump to the finger: it takes up the finger's travel from where it is.
        this.grab = this.state ? SWITCH_TRAVEL : 0;
        this.startState = this.state;
        this.flipped = false;
        this.everFlipped = false;
        this.slipFrom = P.slipTravel > 0 ? 0 : -1;
        this.taken = 0;
        this.slipAt = 0;
        this.slipHeld = false;
        this.movedAt = 0;
      } else if (phase === "moved") {
        this.updateFlip(x);
      } else if (phase === "ended") {
        this.updateFlip(x);
        if (this.flipped && this.travel(x) * (this.startState ? -1 : 1) <= P.releaseBack) this.flipped = false;
        this.pressed = false;
        this.state = this.everFlipped ? this.flipped !== this.startState : !this.startState;
        this.chosen = this.state;
        this.flipped = false;
        this.startState = this.state;
        this.releasedAt = t;
        this.letGoAt = Math.max(t, this.downAt + P.minHold);
      } else {
        this.pressed = false;
        this.flipped = false;
        this.state = this.startState;
        this.releasedAt = t;
        this.letGoAt = Math.max(t, this.downAt + P.minHold);
      }
    }
  }

  /** `taken` is the finger's travel that doesn't count. */
  private slip(t: number, x: number) {
    const P = this.params;
    const moved = x - this.x0;
    if (!this.movedAt && moved !== 0) this.movedAt = t;
    if (this.slipFrom === 0 && Math.abs(moved) >= P.slipTravel) this.slipFrom = t;
    if (this.slipFrom > 0 && t < this.slipFrom + P.slipHold) this.slipAt = Math.abs(moved);
    if (this.slipFrom > 0 && t >= this.slipFrom + P.slipHold && !this.slipHeld) {
      this.slipHeld = true;
      this.slipAt = Math.abs(moved);
    }
    if (this.slipHeld && Math.abs(moved) >= P.slipGate) {
      const speed = Math.abs(moved) / Math.max(1, t - this.movedAt);
      this.taken = Math.sign(moved) * Math.max(Math.min(P.slipDrop, speed * P.slipTime), this.slipAt);
      this.slipFrom = -1;
      this.slipHeld = false;
    }
  }

  private travel(x: number) {
    return x - this.x0 - this.taken;
  }

  private updateFlip(x: number) {
    const P = this.params;
    const toward = this.travel(x) * (this.startState ? -1 : 1);
    const needed = Math.abs(this.thumb.v) > 20 ? P.flipTravel : P.flipTravelSlow;
    if (!this.flipped && toward >= needed) {
      this.flipped = true;
      this.everFlipped = true;
    } else if (this.flipped && toward <= P.flipBack) {
      this.flipped = false;
    }
  }

  private integrate(dt: number) {
    const P = this.params;
    const t = this.time;
    const going = t >= this.releasedAt + P.releaseDelay;
    if (this.pressed) {
      if (this.slipFrom > 0) this.slip(t, this.finger);
      step(this.thumb, rubber(this.grab + this.travel(this.finger), SWITCH_TRAVEL, P), P.followResponse, P.followDamping, dt);
    } else if (going) {
      step(this.thumb, this.state ? SWITCH_TRAVEL : 0, P.releaseResponse, P.releaseDamping, dt);
    }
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
    step(this.stretch, P.stretchMax * Math.tanh(Math.abs(this.thumb.v) / P.stretchSpeed), P.stretchResponse, P.stretchDamping, dt);
    if (this.flipped !== this.wasFlipped) {
      this.wasFlipped = this.flipped;
      this.trackFrom = t;
    }
    const delayed = t < this.releasedAt + P.trackDelay || t < this.trackFrom + P.trackDelay;
    if (!delayed) this.trackGoal = this.flipped ? !this.startState : this.pressed ? this.startState : this.state;
    const showing = this.trackGoal;
    if (showing) step(this.track, 1, P.trackResponse, P.trackDamping, dt);
    else step(this.track, 0, P.trackOffResponse, P.trackOffDamping, dt);
  }

  private frame(): SwitchFrame {
    const S = SWITCH_SIZE;
    const k = 1 + this.stretch.x;
    return {
      x: this.thumb.x,
      width: (S.thumbWidth + (S.liftedWidth - S.thumbWidth) * this.size.x) * k,
      height: (S.thumbHeight + (S.liftedHeight - S.thumbHeight) * this.size.x) * (2 - k),
      glass: Math.abs(this.glass.x) < 0.002 ? 0 : this.glass.x,
      frost: this.params.frostRadius * this.frost.x,
      overshoot: fieldOvershoot(this.size.x),
      small: fieldSmall(this.size.x),
      track: this.track.x,
    };
  }
}
