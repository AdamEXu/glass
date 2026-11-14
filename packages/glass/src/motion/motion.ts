/**
 * Glass motion in a container, as iOS does it. Every spring, table and
 * constant here is fitted to iOS captures, not tuned by eye.
 *
 * - glassEffectID morphs: a member's shape is drawn inscribed in its moving
 *   frame, so a capsule turning into a circle is a circle at once.
 * - A member appearing within `spacing` of another (`matchedGeometry`) grows
 *   out of a dot at that member's top-trailing corner, inset 25 pt; leaving,
 *   it shrinks back into it. Farther away, or with `materialize`, it fades in
 *   as its own glass from 1.2x its size and joins the container's glass once in.
 */
import { springProgress, springSettled } from "../engine/spring";

export type Frame = { x: number; y: number; width: number; height: number };

export type GlassAnimation =
  | "default"
  | "smooth"
  | "snappy"
  | "bouncy"
  | { response: number; dampingFraction: number }
  | { linear: number };

export type GlassTransition = "matchedGeometry" | "materialize" | "identity";

type Curve = { kind: "spring"; response: number; damping: number } | { kind: "linear"; duration: number };

/** `.default` is measured on iOS; the others are SwiftUI's documented springs. */
export function curveOf(animation: GlassAnimation): Curve {
  if (animation === "default") return { kind: "spring", response: 0.557, damping: 0.689 };
  if (animation === "smooth") return { kind: "spring", response: 0.5, damping: 1 };
  if (animation === "snappy") return { kind: "spring", response: 0.5, damping: 0.85 };
  if (animation === "bouncy") return { kind: "spring", response: 0.5, damping: 0.7 };
  if ("linear" in animation) return { kind: "linear", duration: animation.linear };
  return { kind: "spring", response: animation.response, damping: animation.dampingFraction };
}

export function progress(curve: Curve, elapsed: number): number {
  if (elapsed <= 0) return 0;
  if (curve.kind === "linear") return Math.min(1, Math.max(0, elapsed / (curve.duration * 1000)));
  return springProgress(elapsed, curve.response, curve.damping);
}

export function duration(curve: Curve): number {
  if (curve.kind === "linear") return curve.duration * 1000;
  let t = 50;
  while (!springSettled(t, curve.response, curve.damping, 0.002) && t < 4000) t += 50;
  return t;
}

export const lerpFrame = (a: Frame, b: Frame, p: number): Frame => ({
  x: a.x + (b.x - a.x) * p,
  y: a.y + (b.y - a.y) * p,
  width: Math.max(0, a.width + (b.width - a.width) * p),
  height: Math.max(0, a.height + (b.height - a.height) * p),
});

export function emergeDot(source: Frame): Frame {
  const size = Math.min(10, 0.2 * Math.min(source.width, source.height));
  const cx = Math.max(source.x + source.width / 2, source.x + source.width - 25);
  const cy = Math.min(source.y + source.height / 2, source.y + 25);
  return { x: cx - size / 2, y: cy - size / 2, width: size, height: size };
}

export function gap(a: Frame, b: Frame): number {
  const gx = Math.max(0, a.x - (b.x + b.width), b.x - (a.x + a.width));
  const gy = Math.max(0, a.y - (b.y + b.height), b.y - (a.y + a.height));
  return Math.hypot(gx, gy);
}

export const MATERIALIZE_SCALE = 1.2;

export function pressScale(width: number, height: number): number {
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  const growth = long < 120 ? 16 : Math.min(16, Math.max(4, 16 - (12 * (short - 44)) / 116));
  return 1 + growth / long;
}

export type Stretch = { x: number; y: number; width: number; height: number };
export const NO_STRETCH: Stretch = { x: 0, y: 0, width: 0, height: 0 };

/**
 * Pressed glass leaning after a finger at (`x`, `y`) pt from its resting
 * center. Each axis pulls by how far the finger is past that side less a
 * quarter of the short side, with no limit. The glass grows along the pull by
 * what it shifts and gives that area back across, so pulls on both axes cancel.
 */
export function pressStretch(width: number, height: number, x: number, y: number): Stretch {
  const scale = pressScale(width, height);
  const w = width * scale;
  const h = height * scale;
  const long = Math.max(w, h);
  const short = Math.min(w, h);
  const small = Math.max(width, height) < 120;
  const shortRate = small ? (STRETCH_SMALL * (long - STRETCH_SMALL_FROM) * short) / long : STRETCH_LARGE * Math.min(1, short / STRETCH_THIN);
  const longRate = (shortRate * long) / short;
  // Measured on capsules wider than tall; glass taller than wide is assumed to mirror them.
  const along = small && long > short * 1.05 ? longRate * STRETCH_ALONG : longRate;
  const knee = (half: number) => half - short * STRETCH_KNEE;
  const r2 = x * x + y * y;
  const corner = r2 ? 1 + (STRETCH_CORNER * 4 * x * x * y * y) / (r2 * r2) : 1;
  const px = pull(Math.abs(x) - knee(w / 2)) * (w >= h ? along : shortRate) * corner;
  const py = pull(Math.abs(y) - knee(h / 2)) * (w >= h ? shortRate : along) * corner;
  const inner = (at: number, half: number) => STRETCH_INNER * shortRate * Math.min(Math.abs(at), Math.max(0, knee(half)));
  return { x: Math.sign(x) * (px + inner(x, w / 2)), y: Math.sign(y) * (py + inner(y, h / 2)), width: px - (py * w) / h, height: py - (px * h) / w };
}
const STRETCH_SMALL = 4.05e-4;
const STRETCH_SMALL_FROM = 25;
const STRETCH_LARGE = 0.0061;
const STRETCH_THIN = 47;
const STRETCH_ALONG = 1.04;
const STRETCH_KNEE = 0.25;
const STRETCH_INNER = 0.6;
const STRETCH_CORNER = 0.12;
const STRETCH_SOFT = 8;
const pull = (past: number) => Math.hypot(Math.max(0, past), STRETCH_SOFT) - STRETCH_SOFT;

/**
 * A Button's release counts within this distance of its resting box on each
 * axis, however far the glass swelled or leaned. Toolbar buttons use boxes of
 * their own.
 */
export const releaseReach = (idiom: "phone" | "pad") => (idiom === "pad" ? 25 : 70);
export const withinReach = (rest: { left: number; top: number; right: number; bottom: number }, x: number, y: number, reach: number) =>
  x >= rest.left - reach && x <= rest.right + reach && y >= rest.top - reach && y <= rest.bottom + reach;

export const STRETCH_CURVE: Curve = { kind: "spring", response: 0.24, damping: 0.65 };

/** Mutates `velocity` (pt/s). */
export function followStretch(current: Stretch, target: Stretch, velocity: Stretch, ms: number): { stretch: Stretch; settled: boolean } {
  const omega = (2 * Math.PI) / 0.24;
  const damp = 2 * 0.65 * omega;
  const next = { ...current };
  const steps = Math.max(1, Math.min(32, Math.ceil(ms / 4)));
  const dt = Math.min(ms, 80) / 1000 / steps;
  for (let i = 0; i < steps; i += 1) {
    for (const key of ["x", "y", "width", "height"] as const) {
      velocity[key] += (omega * omega * (target[key] - next[key]) - damp * velocity[key]) * dt;
      next[key] += velocity[key] * dt;
    }
  }
  const settled = (["x", "y", "width", "height"] as const).every((key) => Math.abs(target[key] - next[key]) < 0.01 && Math.abs(velocity[key]) < 0.2);
  if (!settled) return { stretch: next, settled };
  for (const key of ["x", "y", "width", "height"] as const) velocity[key] = 0;
  return { stretch: target, settled };
}

export const stretchFrame = (frame: Frame, { x, y, width, height }: Stretch): Frame =>
  x === 0 && y === 0 && width === 0 && height === 0 ? frame : { x: frame.x + x - width / 2, y: frame.y + y - height / 2, width: frame.width + width, height: frame.height + height };

export const PRESS_CURVE: Curve = { kind: "spring", response: 0.31, damping: 0.65 };
export const RELEASE_CURVE: Curve = { kind: "spring", response: 0.35, damping: 0.62 };

export function pressCurves(width: number, height: number): { press: Curve; release: Curve } {
  if (Math.max(width, height) < 120) return { press: { kind: "spring", response: 0.288, damping: 0.661 }, release: { kind: "spring", response: 0.395, damping: 0.38 } };
  return { press: { kind: "spring", response: 0.336, damping: 0.67 }, release: RELEASE_CURVE };
}

/** `size` is the glass's smaller side, pt. Clear glass has no shadow. */
export function glassShadow(size: number, scheme: "light" | "dark" = "light"): string {
  const { dy, sigma, alpha } = shadowParams(size, scheme);
  return `0 ${dy.toFixed(1)}px ${(2 * sigma).toFixed(1)}px rgba(0, 0, 0, ${alpha.toFixed(3)})`;
}

export function shadowParams(size: number, scheme: "light" | "dark" = "light") {
  const sizes = [60, 110, 150, 200];
  const alpha = [0.016, 0.054, 0.1, 0.105];
  const sigma = [4, 9.5, 14, 15];
  const offset = [5, 8, 8, 8];
  const at = (table: number[]) => {
    if (size <= sizes[0]) return table[0] * Math.max(0, size / sizes[0]);
    const i = Math.min(sizes.length - 2, sizes.findLastIndex((s) => s <= size));
    return table[i] + ((table[i + 1] - table[i]) * Math.min(1, (size - sizes[i]) / (sizes[i + 1] - sizes[i])));
  };
  return { dy: at(offset), sigma: at(sigma), alpha: at(alpha) * (scheme === "dark" ? 1.5 : 1) };
}

/** Glass next to a morph swells and comes back past its size: [seconds, scale - 1] under `.default`. */
const SWELL = {
  emerge: [[0, 0], [0.066, 0.022], [0.149, 0.173], [0.216, 0.137], [0.283, 0.041], [0.35, -0.02], [0.416, -0.045], [0.483, -0.036], [0.549, -0.014], [0.616, 0.002], [0.683, 0.004], [0.8, 0.002], [0.95, -0.002], [1.15, 0]],
  leave: [[0, 0], [0.066, 0.0745], [0.133, 0.173], [0.2, 0.154], [0.266, 0.06], [0.333, -0.01], [0.4, -0.043], [0.466, -0.043], [0.533, -0.02], [0.6, 0], [0.666, 0.0035], [0.8, 0.002], [0.95, 0]],
  union: [[0, 0], [0.066, 0.028], [0.133, 0.163], [0.2, 0.231], [0.266, 0.139], [0.333, 0.027], [0.4, -0.032], [0.466, -0.038], [0.533, -0.021], [0.6, -0.005], [0.666, 0.003], [0.8, 0.004], [0.95, 0]],
} as const;
/** [seconds, fraction of ICON_BLUR] */
const ICON_BLUR_AT = [[0, 0], [0.1, 1], [0.13, 1], [0.18, 0.7], [0.23, 0.35], [0.3, 0.15], [0.42, 0]] as const;
export const ICON_BLUR = 6;
const DEFAULT_SWELL_TIME = 557;
/** ms iOS waits after the change before glass emerging, or reshaping in a union, sets off. */
export const EMERGE_DELAY = 75;
export const UNION_DELAY = 55;

export type Swell = {
  kind: keyof typeof SWELL;
  start: number;
  /** ms of this animation per ms of `.default`'s (its response). */
  rate: number;
  anchor: { x: number; y: number } | null;
  icon: boolean;
};

export const swellRate = (curve: Curve) => (curve.kind === "spring" ? (curve.response * 1000) / DEFAULT_SWELL_TIME : curve.duration * 1000 / DEFAULT_SWELL_TIME);

const lookup = (table: readonly (readonly [number, number])[], t: number) => {
  if (t <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i += 1) {
    if (t <= table[i][0]) return table[i - 1][1] + ((table[i][1] - table[i - 1][1]) * (t - table[i - 1][0])) / (table[i][0] - table[i - 1][0]);
  }
  return table[table.length - 1][1];
};

const swellTime = (swell: Swell, now: number) => (now - swell.start) / 1000 / swell.rate;
export const swellEnd = (swell: Swell) => swell.start + SWELL[swell.kind][SWELL[swell.kind].length - 1][0] * 1000 * swell.rate;
export const iconBlurAt = (swell: Swell, now: number) => (swell.icon ? lookup(ICON_BLUR_AT, swellTime(swell, now)) : 0);

export function swollen(frame: Frame, swell: Swell, now: number): Frame {
  const s = 1 + lookup(SWELL[swell.kind], swellTime(swell, now));
  if (s === 1) return frame;
  const cx = swell.anchor?.x ?? frame.x + frame.width / 2;
  const cy = swell.anchor?.y ?? frame.y + frame.height / 2;
  return { x: cx + (frame.x - cx) * s, y: cy + (frame.y - cy) * s, width: frame.width * s, height: frame.height * s };
}

/** Times are performance.now() ms. */
export type Motion<T> = { from: T; to: T; curve: Curve; start: number; end: number };

export function motion<T>(from: T, to: T, curve: Curve, start: number): Motion<T> {
  return { from, to, curve, start, end: start + duration(curve) };
}

export const scalarAt = (m: Motion<number> | null, rest: number, now: number) =>
  m ? m.from + (m.to - m.from) * progress(m.curve, now - m.start) : rest;

export const frameAt = (m: Motion<Frame> | null, rest: Frame, now: number) =>
  m ? lerpFrame(m.from, m.to, progress(m.curve, now - m.start)) : rest;

export const scaleFrame = (frame: Frame, s: number): Frame =>
  s === 1
    ? frame
    : {
        x: frame.x + (frame.width * (1 - s)) / 2,
        y: frame.y + (frame.height * (1 - s)) / 2,
        width: frame.width * s,
        height: frame.height * s,
      };

/**
 * Pressed glass's light, two parts. An exposure over the whole glass, in
 * linear light: c + g c + s (c - L) + t (a label takes only LABEL_EXPOSURE of
 * t). And a white spot around the finger, over the label too:
 * B exp(-r^2 / 2 sigma^2) in sRGB levels.
 */
export function pressGlow(width: number, height: number, scheme: "light" | "dark" = "light"): { g: number; s: number; t: number; B: number; sigma: number } {
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  if (long < 120) return { ...(scheme === "dark" ? { g: 0.172, s: 0.135, t: 0.08 } : { g: -0.025, s: 0.2, t: 0.155 }), B: 0.22, sigma: short * (long < 80 ? 1.4 : 0.75) };
  return { ...(scheme === "dark" ? { g: 0.27, s: 0.06, t: 0.018 } : { g: 0.062, s: 0.158, t: 0.062 }), B: 0.055, sigma: Math.min(0.83 * short, 60) };
}
export const LABEL_EXPOSURE = 0.27;

/** In the glass's own unscaled box, pt. Null for a press without a finger (keyboard): glows from the center. */
export type GlowTouch = { x: number; y: number } | null;

export function glowBackground(width: number, height: number, touch: GlowTouch): string {
  const { B, sigma } = pressGlow(width, height);
  const t = touch ?? { x: width / 2, y: height / 2 };
  // sigma is measured on screen, and the press scale enlarges the gradient with the glass.
  const local = sigma / pressScale(width, height);
  const stops = [0, 0.35, 0.7, 1, 1.35, 1.7, 2.1, 2.6, 3.2].map((u, i, all) => `rgba(255, 255, 255, ${(i === all.length - 1 ? 0 : B * Math.exp(-(u * u) / 2)).toFixed(4)}) ${(u * local).toFixed(1)}px`);
  return `radial-gradient(circle at ${t.x.toFixed(1)}px ${t.y.toFixed(1)}px, ${stops.join(", ")})`;
}

export function glowLevel(down: boolean, since: number, from: number): number {
  if (down) return Math.min(1, from + Math.max(0, since) / 100);
  const u = Math.min(1, Math.max(0, (since - 80) / 220));
  return from * (1 - u * u * (3 - 2 * u));
}

/** `data-glowing` shows the layers that blend the glow in sRGB (glass.css). */
export function setGlow(element: HTMLElement, level: number) {
  element.style.setProperty("--glass-press", level.toFixed(4));
  element.toggleAttribute("data-glowing", level > 0);
}

export const GLOW_SETTLE = { press: 100, release: 300 };

export function localPoint(element: HTMLElement, width: number, height: number, clientX: number, clientY: number) {
  const rect = element.getBoundingClientRect();
  const sx = rect.width / width || 1;
  const sy = rect.height / height || 1;
  return { x: (clientX - (rect.left + rect.width / 2)) / sx + width / 2, y: (clientY - (rect.top + rect.height / 2)) / sy + height / 2 };
}
