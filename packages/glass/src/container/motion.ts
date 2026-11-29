/**
 * How glass in a container moves, as iOS 27.2 does it (measured with
 * GlassDemo's container fixture, tools/container_trace.py):
 *
 * - glassEffectID morphs: each member's frame goes from where it was to its
 *   new frame along the change's animation; its shape is drawn inscribed in
 *   the moving frame (a capsule turning into a circle is a circle at once).
 * - A member appearing (`matchedGeometry`, the default) within `spacing` of
 *   another grows out of a dot at that member's top-trailing corner, inset
 *   25 pt (or its center when smaller); one leaving shrinks back into it.
 *   Farther away, or with `materialize`, it is drawn as its own glass,
 *   fading in from 1.2× its size (out to it when leaving), and only joins
 *   the container's glass once in. `identity` is instant.
 * - `.interactive()`: pressed glass scales about its center so its long side
 *   grows by 16 pt (less on large glass), with a bounce, and brightens.
 */
import { springProgress, springSettled } from "../tabview/spring";

export type Frame = { x: number; y: number; width: number; height: number };

/** SwiftUI animations, as a change to a container's members runs. */
export type GlassAnimation =
  | "default"
  | "smooth"
  | "snappy"
  | "bouncy"
  | { response: number; dampingFraction: number }
  | { linear: number };

export type GlassTransition = "matchedGeometry" | "materialize" | "identity";

type Curve = { kind: "spring"; response: number; damping: number } | { kind: "linear"; duration: number };

/**
 * `.default` measured on iOS 27.2 (a member's frame in a morph); the others
 * are SwiftUI's documented springs: `.smooth` (duration 0.5, bounce 0),
 * `.snappy` (0.5, 0.15), `.bouncy` (0.5, 0.3).
 */
export function curveOf(animation: GlassAnimation): Curve {
  if (animation === "default") return { kind: "spring", response: 0.557, damping: 0.689 };
  if (animation === "smooth") return { kind: "spring", response: 0.5, damping: 1 };
  if (animation === "snappy") return { kind: "spring", response: 0.5, damping: 0.85 };
  if (animation === "bouncy") return { kind: "spring", response: 0.5, damping: 0.7 };
  if ("linear" in animation) return { kind: "linear", duration: animation.linear };
  return { kind: "spring", response: animation.response, damping: animation.dampingFraction };
}

/** Progress (0 → 1, overshooting for bouncy springs) `elapsed` ms in. */
export function progress(curve: Curve, elapsed: number): number {
  if (elapsed <= 0) return 0;
  if (curve.kind === "linear") return Math.min(1, Math.max(0, elapsed / (curve.duration * 1000)));
  return springProgress(elapsed, curve.response, curve.damping);
}

/** How long (ms) until the curve is at rest. */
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

/** The dot a member emerges from (or shrinks into) at `source`'s top-trailing corner. */
export function emergeDot(source: Frame): Frame {
  const size = Math.min(10, 0.2 * Math.min(source.width, source.height));
  const cx = Math.max(source.x + source.width / 2, source.x + source.width - 25);
  const cy = Math.min(source.y + source.height / 2, source.y + 25);
  return { x: cx - size / 2, y: cy - size / 2, width: size, height: size };
}

/** The gap (pt) between two frames, 0 if they touch or overlap. */
export function gap(a: Frame, b: Frame): number {
  const gx = Math.max(0, a.x - (b.x + b.width), b.x - (a.x + a.width));
  const gy = Math.max(0, a.y - (b.y + b.height), b.y - (a.y + a.height));
  return Math.hypot(gx, gy);
}

/** Materializing glass starts (or ends) this much larger. */
export const MATERIALIZE_SCALE = 1.2;

/**
 * `.interactive()`: the scale a press takes glass of this size to. Its long
 * side grows by 16 pt while it is under 120 pt, else by 16 pt down to 4 pt
 * as the short side goes from 44 to 160 pt.
 */
export function pressScale(width: number, height: number): number {
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  const growth = long < 120 ? 16 : Math.min(16, Math.max(4, 16 - (12 * (short - 44)) / 116));
  return 1 + growth / long;
}

/** How pressed glass leans toward a finger dragged off it: a shift and a change of size, pt. */
export type Stretch = { x: number; y: number; width: number; height: number };
export const NO_STRETCH: Stretch = { x: 0, y: 0, width: 0, height: 0 };

/**
 * `.interactive()` glass under a finger (`x`, `y`: the finger from the glass's resting center, pt) leans after it, as iOS 27.2 settles (buttons and capsules from 34 to 250 pt long, a
 * finger walked off in holds, tools/stretch/stairs.py, model.py; shift within 0.2 pt rms, out to 600 pt, with no limit in any direction):
 * - It pulls along each axis by how far the finger is past that side less a quarter of the short side: already inside the glass.
 * - The pull's rate belongs to the size class pressScale has: under 120 pt long the long side changes by 4.05e-4 * (pressed long side - 25) per pt, and the short side by that over
 *   the aspect; from 120 pt the short side changes by 0.0061 per pt (less under 47 pt), and the long side by that times the aspect.
 * - It grows along the pull by what it shifts, and gives all that area back across (a regular button 199 pt below: 5.5 narrower for 2.6 taller). Pulled both ways, they cancel.
 * - Short of the knee it only shifts, a little.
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
  // (Measured on capsules wider than tall; glass taller than wide is assumed to mirror them.)
  const along = small && long > short * 1.05 ? longRate * STRETCH_ALONG : longRate;
  const knee = (half: number) => half - short * STRETCH_KNEE;
  // Pulled corner-on, each axis pulls ~12% harder (read at 45 degrees only).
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
/** The knee, rounded over this many pt. */
const STRETCH_SOFT = 8;
const pull = (past: number) => Math.hypot(Math.max(0, past), STRETCH_SOFT) - STRETCH_SOFT;

/**
 * Where a press stops counting on iOS 27.2 (bisected on the app's own touch log, tools/stretch/reach.py): a Button's release acts within this of its RESTING box on each axis (so a corner
 * reaches it on both), at any size and in every style, however far it swelled or leaned; back in reach, it counts again; and nothing shows at the line. 70 pt on a phone, 25 on an iPad.
 * Not every control's: a toolbar's buttons have boxes of their own (NavigationStack's barReach).
 */
export const releaseReach = (idiom: "auto" | "phone" | "pad" | "duo") => ((idiom === "auto" ? window.innerWidth >= 668 : idiom === "pad") ? 25 : 70);
export const withinReach = (rest: { left: number; top: number; right: number; bottom: number }, x: number, y: number, reach: number) =>
  x >= rest.left - reach && x <= rest.right + reach && y >= rest.top - reach && y <= rest.bottom + reach;

/**
 * The spring the lean follows a finger on (iOS 27.2, tools/stretch/timing_fit.py, from the touches the app received): ~70 ms behind a moving finger, ~7% past where it stops, settled
 * by ~290 ms. Moving the same way (a slow drag updates all along; nothing waits for the finger to stop).
 */
export const STRETCH_CURVE: Curve = { kind: "spring", response: 0.24, damping: 0.65 };

/** `current` a step of `ms` toward `target` on STRETCH_CURVE, keeping `velocity` (pt/s, changed in place), and whether it has got there. */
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

/** `frame` leaning by `stretch`, about its center. */
export const stretchFrame = (frame: Frame, { x, y, width, height }: Stretch): Frame =>
  x === 0 && y === 0 && width === 0 && height === 0 ? frame : { x: frame.x + x - width / 2, y: frame.y + y - height / 2, width: frame.width + width, height: frame.height + height };

/** Press and release springs (response, damping) of interactive glass. */
export const PRESS_CURVE: Curve = { kind: "spring", response: 0.31, damping: 0.65 };
export const RELEASE_CURVE: Curve = { kind: "spring", response: 0.35, damping: 0.62 };

/**
 * The springs for glass of this size, fit to iOS 27.2 traces of glass buttons
 * (tools/press_glow.py size series): under 120 pt long it presses a little
 * quicker and springs back with a clear bounce (~27% undershoot); larger
 * glass keeps the container fit above.
 */
export function pressCurves(width: number, height: number): { press: Curve; release: Curve } {
  if (Math.max(width, height) < 120) return { press: { kind: "spring", response: 0.288, damping: 0.661 }, release: { kind: "spring", response: 0.395, damping: 0.38 } };
  return { press: { kind: "spring", response: 0.336, damping: 0.67 }, release: RELEASE_CURVE };
}

/**
 * Regular glass's shadow as a CSS box-shadow, by its size (smaller side, pt): measured on iOS 27.2 on white and gray
 * (tools/cases/container-shadow.json), multiplicative, offset down, fading out by ~14 pt at 60 pt and ~40 pt from 150 pt.
 * Dark glass's is the same shape, half as strong again; clear glass has none.
 */
export function glassShadow(size: number, scheme: "light" | "dark" = "light"): string {
  const { dy, sigma, alpha } = shadowParams(size, scheme);
  return `0 ${dy.toFixed(1)}px ${(2 * sigma).toFixed(1)}px rgba(0, 0, 0, ${alpha.toFixed(3)})`;
}

/** The soft shadow's offset down, Gaussian width (pt) and strength at a size. */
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

/**
 * Glass next to a morph on iOS swells and comes back past its size (.default, traced from the glass's layers, 2026-11-04: 100 pt circle
 * emerging or absorbing a 60 pt one, 80 pt circles in a union): its element's size over its resting size less 1, by time (s).
 */
const SWELL = {
  emerge: [[0, 0], [0.066, 0.022], [0.149, 0.173], [0.216, 0.137], [0.283, 0.041], [0.35, -0.02], [0.416, -0.045], [0.483, -0.036], [0.549, -0.014], [0.616, 0.002], [0.683, 0.004], [0.8, 0.002], [0.95, -0.002], [1.15, 0]],
  leave: [[0, 0], [0.066, 0.0745], [0.133, 0.173], [0.2, 0.154], [0.266, 0.06], [0.333, -0.01], [0.4, -0.043], [0.466, -0.043], [0.533, -0.02], [0.6, 0], [0.666, 0.0035], [0.8, 0.002], [0.95, 0]],
  union: [[0, 0], [0.066, 0.028], [0.133, 0.163], [0.2, 0.231], [0.266, 0.139], [0.333, 0.027], [0.4, -0.032], [0.466, -0.038], [0.533, -0.021], [0.6, -0.005], [0.666, 0.003], [0.8, 0.004], [0.95, 0]],
} as const;
/** The same glass's icon: how blurred (of ICON_BLUR pt) by time (s), filmed. */
const ICON_BLUR_AT = [[0, 0], [0.1, 1], [0.13, 1], [0.18, 0.7], [0.23, 0.35], [0.3, 0.15], [0.42, 0]] as const;
export const ICON_BLUR = 6;
const DEFAULT_SWELL_TIME = 557;
/** How much later than a plain spring from the change iOS's glass sets off (ms, same trace): emerging, and in a union. */
export const EMERGE_DELAY = 75;
export const UNION_DELAY = 55;

export type Swell = {
  kind: keyof typeof SWELL;
  start: number;
  /** ms of this animation per ms of `.default`'s (its response). */
  rate: number;
  /** The point it grows from (pt in the container); null: its center. */
  anchor: { x: number; y: number } | null;
  /** Its icon blurs too. */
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

/** `frame` as the swell has it at `now`. */
export function swollen(frame: Frame, swell: Swell, now: number): Frame {
  const s = 1 + lookup(SWELL[swell.kind], swellTime(swell, now));
  if (s === 1) return frame;
  const cx = swell.anchor?.x ?? frame.x + frame.width / 2;
  const cy = swell.anchor?.y ?? frame.y + frame.height / 2;
  return { x: cx + (frame.x - cx) * s, y: cy + (frame.y - cy) * s, width: frame.width * s, height: frame.height * s };
}

/** A value moving from `from` to `to` along `curve` since `start` (ms, performance.now()). */
export type Motion<T> = { from: T; to: T; curve: Curve; start: number; end: number };

export function motion<T>(from: T, to: T, curve: Curve, start: number): Motion<T> {
  return { from, to, curve, start, end: start + duration(curve) };
}

export const scalarAt = (m: Motion<number> | null, rest: number, now: number) =>
  m ? m.from + (m.to - m.from) * progress(m.curve, now - m.start) : rest;

export const frameAt = (m: Motion<Frame> | null, rest: Frame, now: number) =>
  m ? lerpFrame(m.from, m.to, progress(m.curve, now - m.start)) : rest;

/** `frame` scaled by `s` about its center. */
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
 * `.interactive()`'s light, as iOS 27.2 draws it while glass is pressed (stills over flat backdrops, ICC-converted, each pixel against itself at rest: tools/stretch/exposure_model.py,
 * fit error under 0.02 of linear light). Two things, apart. An exposure, the same all over the glass and however far the finger goes: c + g c + s (c - L) + t in linear light: g is a
 * gain, s pulls colours from gray, t adds light. A label takes only LABEL_EXPOSURE of its t. And a spot around the finger, wherever it is, on or off the glass: white over everything,
 * label too, at k = B exp(-r^2 / 2 sigma^2) in sRGB levels.
 */
export function pressGlow(width: number, height: number, scheme: "light" | "dark" = "light"): { g: number; s: number; t: number; B: number; sigma: number } {
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  // (Only two sets of numbers, whatever the size: the break is pressScale's.)
  if (long < 120) return { ...(scheme === "dark" ? { g: 0.172, s: 0.135, t: 0.08 } : { g: -0.025, s: 0.2, t: 0.155 }), B: 0.22, sigma: short * (long < 80 ? 1.4 : 0.75) };
  return { ...(scheme === "dark" ? { g: 0.27, s: 0.06, t: 0.018 } : { g: 0.062, s: 0.158, t: 0.062 }), B: 0.055, sigma: Math.min(0.83 * short, 60) };
}
export const LABEL_EXPOSURE = 0.27;

/**
 * Where the finger is, in the glass's own (unscaled) box, pt. Null: a press without a finger (keyboard), glowing from the center.
 */
export type GlowTouch = { x: number; y: number } | null;

/** The spot as a CSS background for the glass's box. */
export function glowBackground(width: number, height: number, touch: GlowTouch): string {
  const { B, sigma } = pressGlow(width, height);
  const t = touch ?? { x: width / 2, y: height / 2 };
  // (On screen the press's scale takes the gradient with it: sigma is on screen.)
  const local = sigma / pressScale(width, height);
  const stops = [0, 0.35, 0.7, 1, 1.35, 1.7, 2.1, 2.6, 3.2].map((u, i, all) => `rgba(255, 255, 255, ${(i === all.length - 1 ? 0 : B * Math.exp(-(u * u) / 2)).toFixed(4)}) ${(u * local).toFixed(1)}px`);
  return `radial-gradient(circle at ${t.x.toFixed(1)}px ${t.y.toFixed(1)}px, ${stops.join(", ")})`;
}

/**
 * How bright the glow is (0-1) `since` ms after a press (`down`) or release,
 * from `from` when it changed: on iOS it comes up within ~100 ms of touch
 * and outlasts the release spring, holding ~80 ms before easing out over
 * ~220 ms (GestureRunner shots of tools/press_glow.py).
 */
export function glowLevel(down: boolean, since: number, from: number): number {
  if (down) return Math.min(1, from + Math.max(0, since) / 100);
  const u = Math.min(1, Math.max(0, (since - 80) / 220));
  return from * (1 - u * u * (3 - 2 * u));
}

const GLOW_LAYERS = [
  ":scope > .glass-effect__highlight > .glass-effect__exposure",
  ":scope > .glass-effect__highlight > .glass-effect__glow",
  ":scope > .glass-effect__content > .glass-effect__highlight > .glass-effect__exposure",
  ":scope > .glass-effect__content > .glass-effect__highlight > .glass-effect__glow",
].join(",");

/**
 * Sets glass `element`'s glow level (0-1); while it is up,
 * `data-glowing` mounts the layers that blend the glow in sRGB on a P3
 * display (GlassEffect's GlowLayer).
 */
export function setGlow(element: HTMLElement, level: number) {
  const opacity = level.toFixed(4);
  for (const layer of element.querySelectorAll<HTMLElement>(GLOW_LAYERS)) {
    if (layer.style.opacity !== opacity) layer.style.opacity = opacity;
  }
  element.toggleAttribute("data-glowing", level > 0);
}

/** When a glow settles after changing to `down`. */
export const GLOW_SETTLE = { press: 100, release: 300 };

/** The finger's point in an element's own box (pt), whatever scale it is drawn at. */
export function localPoint(element: HTMLElement, width: number, height: number, clientX: number, clientY: number) {
  const rect = element.getBoundingClientRect();
  const sx = rect.width / width || 1;
  const sy = rect.height / height || 1;
  return { x: (clientX - (rect.left + rect.width / 2)) / sx + width / 2, y: (clientY - (rect.top + rect.height / 2)) / sy + height / 2 };
}
