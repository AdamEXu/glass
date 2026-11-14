/**
 * Measured on iOS: while a finger is down, an open glass panel leans after it wherever the press began: narrower and
 * taller for a finger above or below it, wider and shorter for one beside it, its area kept, and it moves that way by
 * what it grew along the pull. There is no press swell. This is not `.interactive()` glass's stretch, which is about
 * ten times smaller.
 */
export type LeanLaw = {
  /** Width gained per pt off center sideways over the panel, then per pt past its edge. */
  sideInner: number;
  sideOuter: number;
  /** Width lost per pt off center up or down over the panel, then per pt past its edge. */
  endInner: number;
  endOuter: number;
};

export type Lean = { x: number; y: number; width: number; height: number; /** The part a sideways pull made, which leads less than one up or down. */ side?: Lean };
export const NO_LEAN: Lean = { x: 0, y: 0, width: 0, height: 0 };

/**
 * `x`, `y`: the finger from the panel's resting center. `ax`, `ay`: the edge its size changes about, the side it opened
 * from: -1 left or top, 1 right or bottom, 0 center.
 */
export function leanOf(law: LeanLaw, width: number, height: number, x: number, y: number, ax: number, ay: number): Lean {
  const ix = Math.abs(x);
  const iy = Math.abs(y);
  const along = law.sideInner * Math.min(ix, width / 2) + law.sideOuter * Math.max(0, ix - width / 2);
  const across = law.endInner * Math.min(iy, height / 2) + law.endOuter * Math.max(0, iy - height / 2);
  const dw = along - across;
  const dh = -dw * (height / width);
  const k = height / width;
  return { x: Math.sign(x) * along - (ax * dw) / 2, y: Math.sign(y) * across * k - (ay * dh) / 2, width: dw, height: dh, side: { x: Math.sign(x) * along - (ax * along) / 2, y: (ay * along * k) / 2, width: along, height: -along * k } };
}

export const leanTransform = (l: Lean, width: number, height: number) => `translate(${l.x.toFixed(2)}px, ${l.y.toFixed(2)}px) scale(${((width + l.width) / width).toFixed(5)}, ${((height + l.height) / height).toFixed(5)})`;

const LET_GO = { response: 0.65, damping: 0.49 };
/**
 * Fitted to iOS. While held the panel reads `target + lead (target - lag)`, `lag` a spring after the target, with its
 * own spring up/down and sideways: steady drags run a little ahead and a sudden pull overshoots well past before
 * settling. What's drawn eases in over `EASE` s, since nothing iOS draws jumps whatever the finger does.
 */
const HELD = { end: { response: 0.72, damping: 0.55, lead: 1.15 }, side: { response: 0.25, damping: 0.6, lead: 0.35 } };
const EASE = 0.02;

const KEYS = ["x", "y", "width", "height"] as const;
type Key = (typeof KEYS)[number];
type Part = { target: number; lag: number; lagV: number };
type Axis = { side: Part; end: Part; out: number; v: number; aim: number };
const newPart = (): Part => ({ target: 0, lag: 0, lagV: 0 });

/**
 * `apply` gets null at rest, when nothing runs. `anchor(lean)` is where a press began: lean counts from there, since on
 * iOS a still press anywhere on a panel changes nothing.
 */
export function createLeaner(apply: (lean: Lean | null) => void) {
  const axes = Object.fromEntries(KEYS.map((k) => [k, { side: newPart(), end: newPart(), out: 0, v: 0, aim: 0 } as Axis])) as Record<Key, Axis>;
  let base: Lean | null = null;
  let held = false;
  let frame = 0;
  let last = 0;
  let live = false;
  const follow = (p: Part, dt: number, spring: { response: number; damping: number }) => {
    const w = (2 * Math.PI) / spring.response;
    p.lagV += (w * w * (p.target - p.lag) - 2 * spring.damping * w * p.lagV) * dt;
    p.lag += p.lagV * dt;
    return Math.abs(p.target - p.lag) > 0.005 || Math.abs(p.lagV) > 0.02;
  };
  const step = (now: number) => {
    frame = 0;
    // A frame's timestamp can predate the wake that asked for it: a step backward would throw the panel the wrong way.
    const dt = Math.min(1 / 30, Math.max(1 / 240, (now - last) / 1000));
    last = now;
    let moving = false;
    for (const k of KEYS) {
      const a = axes[k];
      const before = a.out;
      if (held) {
        if (follow(a.side, dt, HELD.side)) moving = true;
        if (follow(a.end, dt, HELD.end)) moving = true;
        a.aim = a.side.target + HELD.side.lead * (a.side.target - a.side.lag) + a.end.target + HELD.end.lead * (a.end.target - a.end.lag);
        a.out += (a.aim - a.out) * (1 - Math.exp(-dt / EASE));
        a.v = (a.out - before) / dt;
        if (Math.abs(a.aim - a.out) > 0.005) moving = true;
      } else {
        const w = (2 * Math.PI) / LET_GO.response;
        a.v += (-w * w * a.out - 2 * LET_GO.damping * w * a.v) * dt;
        a.out += a.v * dt;
        if (Math.abs(a.out) > 0.005 || Math.abs(a.v) > 0.02) moving = true;
      }
    }
    if (held || moving) apply({ x: axes.x.out, y: axes.y.out, width: axes.width.out, height: axes.height.out });
    else {
      reset();
      live = false;
      apply(null);
    }
    if (moving) frame = requestAnimationFrame(step);
  };
  const reset = () => {
    for (const k of KEYS) Object.assign(axes[k], { side: newPart(), end: newPart(), out: 0, v: 0, aim: 0 });
  };
  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  };
  return {
    anchor(lean: Lean) {
      base = lean;
    },
    to(lean: Lean) {
      const from = base;
      if (!held) {
        // Seed the lags so the panel continues from wherever a spring back had got to.
        for (const k of KEYS) {
          const a = axes[k];
          const side = (lean.side?.[k] ?? 0) - (from?.side?.[k] ?? 0);
          const end = lean[k] - (from?.[k] ?? 0) - side;
          a.side.lag = side;
          a.side.lagV = 0;
          a.end.lag = end + (end + side - a.out) / HELD.end.lead;
          a.end.lagV = 0;
        }
        held = true;
      }
      for (const k of KEYS) {
        const a = axes[k];
        a.side.target = (lean.side?.[k] ?? 0) - (from?.side?.[k] ?? 0);
        a.end.target = lean[k] - (from?.[k] ?? 0) - a.side.target;
      }
      live = true;
      wake();
    },
    release() {
      held = false;
      base = null;
      if (live) wake();
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      held = false;
      live = false;
      base = null;
      reset();
    },
  };
}
