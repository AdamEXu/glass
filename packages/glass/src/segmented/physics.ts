/**
 * SwiftUI's segmented Picker (a UISegmentedControl) under a finger, iOS 27.2 on the simulator (GlassDemo `-fixture segmented -trace`, tools/segmented/*).
 * Lengths in pt, times in ms, springs as SwiftUI's response (s) / damping fraction. Fit by web/scripts/segmented-wide.mjs on the touches iOS really got, at widths 200..984 on
 * iPhone and iPad together: the two devices run the same physics, and what differs is the lens's width and how far it goes.
 *
 * - On the selection: the lens lifts (+24 x +16 pt, its fill fading out) and follows the finger in x only, anywhere on screen, to the
 *   segment nearest when it lets go. It never cancels. The value changes after the lift-off, never during a drag.
 * - On another segment: only its label dims; nothing moves. Sliding along moves the dimming to the segment under the finger; too far off, it
 *   comes back and the lift-off does nothing; returning brings it again. The lift-off selects: value, then the lens lifts for a moment and flies there.
 * - Stretch: `stretch` (sx - 1) springs towards the speed's measure, underdamped, so it rebounds narrow when the lens stops; sy = sx^-squash.
 */
export const SEGMENTED_PHYSICS = {
  /** A touch takes effect this long after it's received. */
  latency: 22.77,
  followResponse: 0.2982,
  followDamping: 0.5033,
  /** And as in a flight (below), a slower spring that overshoots where the finger stops, with a share of its own. */
  followSlowResponse: 0.8219,
  followSlowDamping: 0.4662,
  followShare: 0.323,
  followLimit: 28,
  /** Narrower lenses than this overshoot less over the same distance, in proportion (lifted width, finger and flight). */
  followFull: 129.8261,
  slowFull: 92.5949,
  /**
   * Going to a segment once the finger's gone (a drag's end, a tap's flight): a mix of a quick spring and a slower one that overshoots
   * (one spring can't both reach 80% in 220 ms and peak 3.5% past at 490).
   */
  moveResponse: 0.2563,
  moveDamping: 1.1,
  slowResponse: 0.7149,
  slowDamping: 0.5712,
  slowShare: 0.2907,
  /** How far past its target the lens can go, in pt: past ~300 pt of travel the overshoot stops growing (iOS 12.4..12.9 pt from 490 to 790). */
  slowLimit: 16.1621,
  moveDelay: 20,
  /** Past the first and last segment's center. */
  rubberLength: 12.82,
  rubberStiffness: 0.488,
  liftWidth: 24,
  liftHeight: 16,
  liftResponse: 0.3128,
  liftDamping: 0.9137,
  dropResponse: 0.2938,
  dropDamping: 0.8504,
  /** The lift lasts this long at least from touch-down (on the selection), or from a tap's lift-off. */
  minHold: 233.2,
  tapHold: 235.6,
  fillOutResponse: 0.2979,
  fillOutDamping: 0.9199,
  fillInResponse: 0.3145,
  fillInDamping: 1.164,
  fillInDelay: 16.59,
  /** How long past the fill's return the labels under the lens stay punched out, and how fast they come back. */
  destDelay: 200,
  destTau: 77,
  stretchMax: 0.2406,
  stretchSpeed: 1243.7655,
  /** Against the speed's own recent mean: it stands wide speeding up, narrow slowing down, nothing at a steady speed. */
  stretchMean: 276.4546,
  stretchResponse: 0.5045,
  stretchDamping: 0.304,
  /** A lifted lens wider than this stretches by as many pt as one this wide (it still squashes the same at any width). */
  stretchCap: 235.7602,
  squash: 1.3144,
  squashIn: 1.3035,
  dimTo: 0.2,
  dimResponse: 0.465,
  undimResponse: 0.462,
  /** A lift-off that selects brings the label back faster. */
  selectResponse: 0.1778,
  /** A title's weight going from regular to medium or back, from the lift-off (it's not at once: its frame's width runs over ~160 ms). */
  weightResponse: 0.22,
  /** How far past the control's edges a press on another segment still counts (64..73 pt measured above and below: UIKit's 70). */
  cancel: 70,
  /** A selection set from code slides: no lift, no stretch. */
  codeResponse: 0.33,
  codeDamping: 0.82,
};
export type SegmentedParams = typeof SEGMENTED_PHYSICS;

export type SegmentedGeometry = {
  /** Each segment's left edge from the control's, and the control's right edge last (whole pt, as UIKit lays them out). */
  edges: number[];
  height: number;
  /** Where the control is in the page (touches' coordinates). */
  left: number;
  top: number;
  /** The lens's inset at rest. */
  inset: number;
};

/**
 * Each segment's left edge and the last's right, from UIKit's layout (48 width x count cases): segments at a pitch of whole or half points, their
 * edges floored, so a control can end a point or two short of its width.
 */
export function segmentEdges(width: number, count: number) {
  if (count < 1) return [0];
  const pitch = Math.floor((2 * width) / count) / 2;
  return Array.from({ length: count + 1 }, (_, i) => (i < count ? Math.floor(i * pitch) : Math.min(width, Math.ceil(count * pitch + 0.5))));
}

export type SegmentedFrame = {
  /** The lens's center from the control's left, and size as drawn. */
  x: number;
  width: number;
  height: number;
  lift: number;
  sx: number;
  sy: number;
  /** The white capsule's alpha, how much of the labels under the lens are punched out, and how dark the title under the lens is. */
  fill: number;
  dest: number;
  /** iOS's copy fades with the fill from 0.55 on while the punched labels come back: the title dips to ~0.76 for ~100 ms as the lens settles (strobed, ink_strobes.py). */
  ink: number;
  /** Each label's alpha, and how far its title is from regular to medium. */
  dims: number[];
  weights: number[];
  /** How much of the glass shows, and its field's strength (of the lifted lens's). */
  glassLevel: number;
  strength: number;
  selected: number;
};

type Phase = "began" | "moved" | "ended" | "cancelled";
type Spring = { x: number; v: number };
const STEP = 2;
const SAG_TAU = 30;

function step(s: Spring, target: number, response: number, damping: number, dt: number) {
  const k = (2 * Math.PI / response) ** 2;
  const c = (4 * Math.PI * damping) / response;
  // A stiff spring on a 2 ms step: semi-implicit stays stable.
  s.v += (k * (target - s.x) - c * s.v) * dt;
  s.x += s.v * dt;
}

export class SegmentedPhysics {
  private queue: { time: number; x: number; y: number; phase: Phase }[] = [];
  private time: number;
  private u: Spring;
  /** The slower spring's place (with `u`, the quick one's: the same while a finger leads). */
  private slow: Spring;
  private lift: Spring = { x: 0, v: 0 };
  private fill: Spring = { x: 1, v: 0 };
  private stretch: Spring = { x: 0, v: 0 };
  private dest = 0;
  /** From the lift (held) to the lift squared (let go) as the field strength, eased on intent rather than velocity so a re-grab mid-drop does not jump. */
  private sag = 0;
  /** What the lens is going to, and which way it came from (the slower spring's overshoot is what's limited). */
  private to = 0;
  private way = 0;
  private from = 0;
  private lastAt = 0;
  /** The slower spring's share and limit now: a finger's, going over to a flight's. */
  private share: number | null = null;
  private limit: number | null = null;
  private meanDrive = 0;
  private dims: Spring[];
  private weights: Spring[];
  private dimTarget = -1;
  private fast = -1;
  private mode: "idle" | "drag" | "press" = "idle";
  private offset = 0;
  private finger = 0;
  private downAt = -Infinity;
  /** The lens is going to `selected` under the move spring since this time, not the finger's. */
  private moveAt = -Infinity;
  private sliding = false;
  private holdUntil = -Infinity;
  private fellAt = Infinity;
  private selected: number;
  /** Values and the like, for the owner to take: a new selection. */
  private pending: number | null = null;
  private centers: number[];
  /** The widest segment's lens, lifted. */
  private lifted: number;

  private geometry: SegmentedGeometry;
  private params: SegmentedParams;
  private enabled: (index: number) => boolean;

  constructor(geometry: SegmentedGeometry, selected: number, now: number, params: SegmentedParams = SEGMENTED_PHYSICS, enabled: (index: number) => boolean = () => true) {
    this.geometry = geometry;
    this.params = params;
    this.enabled = enabled;
    this.centers = geometry.edges.slice(0, -1).map((e, i) => (e + geometry.edges[i + 1]) / 2);
    this.lifted = Math.max(...geometry.edges.slice(1).map((e, i) => e - geometry.edges[i])) - 2 * geometry.inset + params.liftWidth;
    this.selected = selected;
    this.u = { x: this.centers[selected], v: 0 };
    this.slow = { x: this.centers[selected], v: 0 };
    this.to = this.from = this.lastAt = this.centers[selected];
    this.dims = this.centers.map(() => ({ x: 1, v: 0 }));
    this.weights = this.centers.map((_, i) => ({ x: i === selected ? 1 : 0, v: 0 }));
    this.time = now;
  }

  input(time: number, x: number, y: number, phase: Phase) {
    this.queue.push({ time: time + this.params.latency, x, y, phase });
  }

  /** A new selection from a lift-off, once. */
  takeSelection() {
    const taken = this.pending;
    this.pending = null;
    return taken;
  }

  /** From code: it slides. */
  slideTo(index: number) {
    if (index === this.selected) return;
    this.selected = index;
    this.sliding = true;
  }

  private startMove(t: number) {
    this.sliding = false;
    this.moveAt = t + this.params.moveDelay;
    this.holdUntil = t + this.params.tapHold;
    this.fellAt = Infinity;
  }

  get touching() {
    return this.mode !== "idle" || this.queue.length > 0;
  }

  get settled() {
    return (
      !this.touching &&
      Math.abs(this.at - this.centers[this.selected]) < 0.02 &&
      Math.abs(this.u.v) + Math.abs(this.slow.v) < 0.5 &&
      Math.abs(this.lift.x) < 0.002 &&
      this.fill.x > 0.998 &&
      this.dest < 0.01 &&
      Math.abs(this.stretch.x) < 0.0008 &&
      Math.abs(this.stretch.v) < 0.02 &&
      this.dims.every((d) => Math.abs(d.x - 1) < 0.003) &&
      this.weights.every((w, i) => Math.abs(w.x - (i === this.selected ? 1 : 0)) < 0.003)
    );
  }

  advance(now: number): SegmentedFrame {
    while (this.time + STEP <= now) {
      this.apply(this.time);
      this.integrate(STEP / 1000);
      this.time += STEP;
    }
    return this.frame();
  }

  /** The lens's center. */
  private get at() {
    const share = this.share ?? this.params.slowShare * Math.min(1, this.lifted / this.params.slowFull);
    const limit = this.limit ?? this.params.slowLimit;
    const at = this.u.x + (this.slow.x - this.u.x) * share;
    const past = (at - this.to) * this.way;
    return past > 0 ? this.to + this.way * limit * Math.tanh(past / limit) : at;
  }

  private segmentAt(x: number) {
    const { edges } = this.geometry;
    for (let i = 0; i < edges.length - 2; i++) if (x < edges[i + 1]) return i;
    return edges.length - 2;
  }

  private nearest(x: number) {
    let best = 0;
    for (let i = 1; i < this.centers.length; i++) if (Math.abs(this.centers[i] - x) < Math.abs(this.centers[best] - x)) best = i;
    return best;
  }

  private inReach(x: number, y: number) {
    const { edges, height } = this.geometry;
    const P = this.params;
    return x >= -P.cancel && x <= edges[edges.length - 1] + P.cancel && y >= -P.cancel && y <= height + P.cancel;
  }

  private apply(t: number) {
    const g = this.geometry;
    while (this.queue.length && this.queue[0].time <= t) {
      const { x: px, y: py, phase } = this.queue.shift()!;
      const x = px - g.left;
      const y = py - g.top;
      if (phase === "began") {
        // Only on the control itself.
        if (y < 0 || y > g.height || x < 0 || x > g.edges[g.edges.length - 1]) continue;
        const index = this.segmentAt(x);
        this.finger = x;
        this.downAt = t;
        this.fast = -1;
        if (index === this.selected) {
          this.mode = "drag";
          this.offset = this.at - x;
          this.sliding = false;
          this.fellAt = Infinity;
          this.holdUntil = t + this.params.minHold;
        } else {
          this.mode = "press";
          this.dimTarget = this.enabled(index) ? index : -1;
        }
      } else if (phase === "moved") {
        this.finger = x;
        if (this.mode === "press") {
          const reach = this.inReach(x, y);
          const under = this.segmentAt(x);
          this.dimTarget = reach && under !== this.selected && this.enabled(under) ? under : -1;
        }
      } else {
        this.finger = x;
        if (this.mode === "press") {
          const under = this.segmentAt(x);
          if (phase === "ended" && this.inReach(x, y) && under !== this.selected && this.enabled(under)) {
            this.fast = under;
            this.selected = under;
            this.pending = under;
            this.startMove(t);
          }
          this.dimTarget = -1;
        } else if (this.mode === "drag") {
          let to = this.nearest(this.rubber(x + this.offset));
          if (!this.enabled(to)) to = this.selected;
          if (to !== this.selected) {
            this.selected = to;
            this.pending = to;
          }
        }
        this.mode = "idle";
      }
    }
  }

  private rubber(x: number) {
    const { rubberLength: l, rubberStiffness: k } = this.params;
    const hi = this.centers[this.centers.length - 1];
    const lo = this.centers[0];
    if (x > hi) return hi + l * (1 - 1 / (1 + (k * (x - hi)) / l));
    if (x < lo) return lo - l * (1 - 1 / (1 + (k * (lo - x)) / l));
    return x;
  }

  private integrate(dt: number) {
    const P = this.params;
    const t = this.time;
    const aim = (to: number) => {
      // Which way only by a real move: a lift-off's last point to the segment's center doesn't turn it round.
      if (Math.abs(to - this.from) > 3) {
        this.way = Math.sign(to - this.from);
        this.from = to;
      }
      this.to = to;
    };
    if (this.mode === "drag") {
      const to = this.rubber(this.finger + this.offset);
      aim(to);
      step(this.u, to, P.followResponse, P.followDamping, dt);
      step(this.slow, to, P.followSlowResponse, P.followSlowDamping, dt);
    } else if (this.sliding) {
      const to = this.centers[this.selected];
      aim(to);
      step(this.u, to, P.codeResponse, P.codeDamping, dt);
      this.slow.x = this.u.x;
      this.slow.v = this.u.v;
    } else if (t >= this.moveAt) {
      const to = this.centers[this.selected];
      aim(to);
      step(this.u, to, P.moveResponse, P.moveDamping, dt);
      step(this.slow, to, P.slowResponse, P.slowDamping, dt);
    }
    const up = this.mode === "drag" || t < this.holdUntil;
    if (!up && this.fellAt === Infinity) this.fellAt = t;
    step(this.lift, up ? 1 : 0, up ? P.liftResponse : P.dropResponse, up ? P.liftDamping : P.dropDamping, dt);
    this.sag += ((up ? 0 : 1) - this.sag) * Math.min(1, STEP / SAG_TAU);
    if (up) {
      step(this.fill, 0, P.fillOutResponse, P.fillOutDamping, dt);
      this.dest = 1;
    } else {
      const since = t - this.fellAt;
      if (since >= P.fillInDelay) step(this.fill, 1, P.fillInResponse, P.fillInDamping, dt);
      if (since >= P.fillInDelay + P.destDelay) this.dest *= Math.exp(-(STEP) / P.destTau);
    }
    // Over 40 ms, so a lift-off doesn't jump.
    const blend = Math.min(1, STEP / 40);
    const dragging = this.mode === "drag";
    const shareTo = dragging ? P.followShare * Math.min(1, this.lifted / P.followFull) : P.slowShare * Math.min(1, this.lifted / P.slowFull);
    this.share = (this.share ?? shareTo) + (shareTo - (this.share ?? shareTo)) * blend;
    this.limit = (this.limit ?? P.slowLimit) + ((dragging ? P.followLimit : P.slowLimit) - (this.limit ?? P.slowLimit)) * blend;
    const at = this.at;
    const speed = Math.abs(at - this.lastAt) / dt;
    this.lastAt = at;
    const drive = this.sliding ? 0 : Math.tanh(speed / P.stretchSpeed);
    this.meanDrive += (drive - this.meanDrive) * Math.min(1, STEP / P.stretchMean);
    const target = P.stretchMax * (drive - this.meanDrive);
    step(this.stretch, target, P.stretchResponse, P.stretchDamping, dt);
    this.weights.forEach((w, i) => step(w, i === this.selected ? 1 : 0, P.weightResponse, 1, dt));
    this.dims.forEach((d, i) => {
      const dim = i === this.dimTarget;
      step(d, dim ? P.dimTo : 1, dim ? P.dimResponse : i === this.fast ? P.selectResponse : P.undimResponse, 1, dt);
    });
  }

  private frame(): SegmentedFrame {
    const P = this.params;
    const { edges, height, inset } = this.geometry;
    const lift = Math.max(0, this.lift.x);
    const index = this.nearest(this.at);
    const restWidth = edges[index + 1] - edges[index] - 2 * inset;
    const restHeight = height - 2 * inset;
    const sx = 1 + this.stretch.x * Math.min(1, P.stretchCap / this.lifted);
    const sy = Math.max(0.5, 1 + this.stretch.x) ** -(this.stretch.x > 0 ? P.squash : P.squashIn);
    return {
      x: this.at,
      width: (restWidth + P.liftWidth * lift) * sx,
      height: (restHeight + P.liftHeight * lift) * sy,
      lift,
      sx,
      sy,
      fill: Math.min(1, Math.max(0, this.fill.x)),
      dest: this.dest,
      ink: 1 - this.dest + this.dest * Math.min(1, 1 - 1.25 * (Math.min(1, Math.max(0, this.fill.x)) - 0.55)),
      dims: this.dims.map((d) => Math.min(1, Math.max(0, d.x))),
      weights: this.weights.map((w) => Math.min(1, Math.max(0, w.x))),
      glassLevel: this.dest > 0.002 || lift > 0.002 ? 1 : 0,
      strength: lift * (1 - this.sag * (1 - lift)),
      selected: this.selected,
    };
  }
}

/** Past a browser's own latency: live, a touch's effect needn't wait for iOS's. */
export const SEGMENTED_LIVE: SegmentedParams = { ...SEGMENTED_PHYSICS, latency: 0 };

/** At rest on a segment. */
export function restFrame(g: SegmentedGeometry, selected: number, count: number): SegmentedFrame {
  const { edges, height, inset } = g;
  const left = edges[selected] ?? 0;
  const right = edges[selected + 1] ?? 0;
  const zeros = Array.from({ length: count }, (_, i) => (i === selected ? 1 : 0));
  return { x: (left + right) / 2, width: right - left - 2 * inset, height: height - 2 * inset, lift: 0, sx: 1, sy: 1, fill: 1, dest: 0, ink: 1, dims: zeros.map(() => 1), weights: zeros, glassLevel: 0, strength: 0, selected };
}
