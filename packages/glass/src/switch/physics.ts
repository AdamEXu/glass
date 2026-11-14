/**
 * The Toggle's thumb under a finger (UISwitch on iOS 27.2: its thumb is a `_UILiquidLensView`), fit to its layers'
 * presentation values on the iPhone 18 Pro (GlassDemo `-fixture switch -trace`, GestureRunner; web/scripts/switch-fit.mjs,
 * which simulates this class). Lengths in pt, times in ms, springs as SwiftUI's response (s) / damping fraction.
 *
 * What happens, measured:
 * - A touch-down lifts the thumb (37 x 24 -> 58 x 38.33, overshooting to ~60.6 x 40) wherever on the switch it lands.
 *   The white fill fades as the glass comes in. A touch-up lets go, but not before `minHold` after touch-down.
 * - The thumb follows the finger 1:1 between its two ends (22 pt apart), rubber-banded past them; a finger that leaves
 *   the switch vertically changes nothing, however far (240 pt tested): x alone counts, and there is no cancel.
 * - The track flips while the finger is down: once the finger has travelled `flipTravel` pt toward the other side
 *   from where it came down, and back when it returns to within `flipBack` of its touch-down (`releaseBack` on release).
 * - Set from code (and from the keyboard, an action with no finger) it just slides: no lift, no glass.
 * - On touch-up the state becomes what the track shows if the drag ever flipped it; otherwise it toggles, wherever
 *   the thumb is (across and back, or dragged away from the other side, still toggles).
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
  /** The lift's size, pressed and released; the glass's strength (fill = 1 - glass) rises with the size and falls on its own. */
  liftResponse: 0.2404,
  liftDamping: 0.5487,
  sizeResponse: 0.4625,
  sizeDamping: 0.7072,
  glassResponse: 0.4507,
  glassDamping: 0.9265,
  minHold: 245.5162,
  /**
   * The frost (iOS's `gaussianBlur` on the lens's backdrop, read per frame): radius 6 (1 - lift) while it rises, nothing
   * lifted; on letting go it springs back to 6, on its own spring. Drawn as a Gaussian of `frostSigma` x radius.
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
  /** The track's colour following what it shows, from the touch-up or the flip. */
  trackResponse: 0.4777,
  trackDamping: 1.3428,
  /** Fading off it's quicker than coming on. */
  trackOffResponse: 0.252,
  trackOffDamping: 1.4641,
  /** How long after a touch-up the thumb and the track set off (the value changes first). */
  releaseDelay: 21.6138,
  trackDelay: 21.3542,
  flipTravel: 25.5,
  /** A finger creeping up with the thumb still gets this far first. */
  flipTravelSlow: 30,
  flipBack: 1.5,
  /** A release within this much of the touch-down's place, after a flip, takes the flip back too. */
  releaseBack: 3,
  /**
   * iPad only: a pan's gate. The thumb follows the finger until the pan takes over, past `slipGate` pt of travel (a shorter drag never gets there), and then
   * it falls back: travel stops counting, for the thumb and the flip: what the finger covers in `slipTime` ms at its speed so far, at most `slipDrop` pt, or if
   * more, what it had reached `slipHold` ms after `slipTravel` pt. So a 22 pt drag moves it 11 from 44 pt/s up, a creep less, a quick one loses more
   * (tools/switch/pad_drags.py, pad-drags, pad-slow: iOS's thumb too is left behind a quick drag).
   * 0: none (iPhone and Duo).
   */
  slipTravel: 0,
  slipHold: 0,
  slipGate: 0,
  slipDrop: 0,
  slipTime: 0,
};

export type SwitchParams = typeof SWITCH_PHYSICS;

/** The iPad: the same but for the pan's gate (iPadOS 27.2 simulator; web/scripts/switch-fit.mjs --device pad). */
export const PAD_SWITCH_PHYSICS: SwitchParams = { ...SWITCH_PHYSICS, slipTravel: 6.69, slipHold: 26, slipGate: 13, slipDrop: 11, slipTime: 460 };

/** UISwitch's sizes (pt): the layout's 61 wide, the drawn track 63, whatever the control size or device. */
export const SWITCH_SIZE = { layoutWidth: 61, width: 63, height: 28, thumbWidth: 37, thumbHeight: 24, inset: 2, liftedWidth: 58, liftedHeight: 38.33 };
/** How far the thumb's center travels between off and on. */
export const SWITCH_TRAVEL = SWITCH_SIZE.width - SWITCH_SIZE.thumbWidth - 2 * SWITCH_SIZE.inset;

/**
 * The field's shape by how lifted the lens is (swl-field-*, lens_field.py --fit, as it rises, settles, drags and shrinks, on and off): in screen pt it keeps
 * its strength, but past the lifted size it blends to a second map (`overshoot`, all of it at 1.12, 60.5 wide) and below it to a third (`small`, all of it
 * from ~.68, 51 wide). The old strength table (2.6 x at rest size) came from shots whose changing fill and frost faked a stronger field.
 */
export const fieldOvershoot = (lift: number) => Math.min(1, Math.max(0, (lift - 1) / 0.12));
export const fieldSmall = (lift: number) => Math.min(1, Math.max(0, (0.97 - lift) / 0.29));

export type SwitchFrame = {
  /** The thumb's center x from its off position, and its size. */
  x: number;
  width: number;
  height: number;
  /** The lens's strength (0 at rest; up to ~1.12 in its overshoot). The white fill's alpha is 1 - this, clamped. */
  glass: number;
  /** The frost's blur radius, iOS's units (0 lifted, about 6 at the ends of a swell). */
  frost: number;
  /** 0: the lifted lens's field, 1: the overshoot's. */
  overshoot: number;
  /** 0: the lifted lens's field, 1: the small lens's. */
  small: number;
  /** The track's on colour (0 off, 1 on: UISwitch's sliding image, 1 = at its on stop). */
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
  /** How frosted (1 at rest) while letting go. */
  private frost: Spring = { x: 1, v: 0 };
  private track: Spring;
  private pressed = false;
  private x0 = 0;
  private finger = 0;
  private grab = 0;
  private downAt = -Infinity;
  /** The pan's gate: 0 waiting, a time while it holds, -1 past (or none). */
  private slipFrom = -1;
  /** What the finger had reached by the end of the hold. */
  private slipAt = 0;
  private slipHeld = false;
  /** When the finger first moved. */
  private movedAt = 0;
  private taken = 0;
  /** Letting go, from this time (a touch-up after `minHold`, or `minHold` after a shorter touch's down). */
  private letGoAt = -Infinity;
  private releasedAt = -Infinity;
  private state: boolean;
  private startState: boolean;
  private flipped = false;
  private wasFlipped = false;
  private trackFrom = -Infinity;
  private trackGoal: boolean;
  private everFlipped = false;
  /** Set by a touch-up: the state it chose, until read. */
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

  /** A touch, in px along the switch's x (any origin), received at `time`. */
  input(time: number, x: number, phase: Phase) {
    this.queue.push({ time: time + this.params.latency, x, phase });
  }

  /** The state chosen by the last touch-up, once (null if none since the last call). */
  takeChoice(): boolean | null {
    const value = this.chosen;
    this.chosen = null;
    return value;
  }

  /** The value the thumb is heading for. */
  get value() {
    return this.state;
  }

  /** The value changed from outside (a controlled prop, the keyboard) at `now`: it slides there, with no lift. */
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
        // A touch lands anywhere on the switch; the thumb stays and takes up the finger's travel from where it is.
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

  /** The pan's gate: `taken` is the finger's travel that doesn't count. */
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

  /** The finger's travel that counts. */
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
