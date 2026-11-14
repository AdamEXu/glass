/**
 * SwiftUI `.alert`, `.confirmationDialog` and `.popover` on iOS 27.2, measured with GlassDemo's presentation fixture
 * (`-fixture presentation -watch PATH`, tools/presentation): layout from view dumps, motion from per-frame traces.
 *
 * - Alert: a 320 wide glass panel, centered in the window's safe area, over a dim (black .2 light, .48 dark). Refuses a tap outside.
 * - Dialog (`.confirmationDialog`) and popover: a glass bubble with a tail, pointing at the source, no dim. A tap outside dismisses.
 * - Dialog is 240 wide (288 on iPad). Its `.cancel` button isn't drawn: outside is how you cancel.
 * - Same numbers on iPhone, iPad and Duo but for widths and the room on screen, on each device's pixel grid.
 */
import { bubbleTop, contentBottom, safeInsets } from "../system/safeArea";

export type Idiom = "phone" | "pad" | "duoOuter" | "duoInner";
export type Scheme = "light" | "dark";

/** Where a bubble may go in the window. A bubble as tall as `maxHeight` lies wherever its source says, up to `maxY`. */
export type Room = { minX: number; maxX: number; minY: number; maxY: number; maxHeight: number; panelTop: number; panelBottom: number };

/** Measured per device; `w` and `h` are the window's. Panel limits are for the alert, `.maxHeight` and the rest for bubbles. */
export function roomOf(idiom: Idiom, w: number, h: number): Room {
  switch (idiom) {
    case "phone": {
      const safe = safeInsets("phone");
      return { minX: 10, maxX: w - 10, minY: safe.top, maxY: h - safe.bottom, maxHeight: h - safe.top - safe.bottom, panelTop: safe.top, panelBottom: h - safe.bottom };
    }
    case "pad":
      return { minX: 8, maxX: w - 8, minY: 8, maxY: h - 8, maxHeight: h - 89, panelTop: 8, panelBottom: h - 28 };
    case "duoOuter":
      return { minX: 8, maxX: w - 25, minY: bubbleTop("duoOuter"), maxY: h - 25, maxHeight: h - 107, panelTop: 8, panelBottom: h - 42 };
    case "duoInner":
      return { minX: 8, maxX: w - 8, minY: 21, maxY: h - 21, maxHeight: h - 42, panelTop: 8, panelBottom: h - 42 };
  }
}

/** The safe area alerts center in: the window less these. */
export const safeOfAlert = (idiom: Idiom): { top: number; right: number; bottom: number; left: number } => {
  if (idiom === "phone") return { top: safeInsets("phone").top, right: 0, bottom: safeInsets("phone").bottom, left: 0 };
  if (idiom === "pad") return { top: 0, right: 0, bottom: safeInsets("pad").bottom, left: 0 };
  return { top: 0, right: 84, bottom: contentBottom("duoOuter"), left: 0 };
};

export const LAYOUT = {
  alertWidth: 320,
  dialogWidth: { phone: 240, pad: 288, duoOuter: 240, duoInner: 240 } as Record<Idiom, number>,
  /** Panel to button, around and below. */
  padding: 16,
  buttonHeight: 48,
  buttonGap: 8,
  /** The panel's corners, and the buttons'. */
  radius: 34,
  buttonRadius: 24,
  /** Text is this far in from the panel's sides. */
  textInset: 30,
  /** Title's top, title to message, message to the header's end; a lone title's end. */
  headerTop: 22,
  titleGap: { 3: 6.67, 2: 7 } as Record<number, number>,
  headerEnd: { 3: 4.33, 2: 4 } as Record<number, number>,
  loneEnd: { alert: { 3: 3.67, 2: 3.5 } as Record<number, number>, dialog: { 3: 1.67, 2: 1.5 } as Record<number, number> },
  /** Past the room there is: the header squeezes up. */
  compactTop: 4.67,
  compactEnd: { lone: 1.67, both: 4 },
  tail: 13,
  /** A popover's content is at least this tall (centered in it), and this wide. */
  minBubble: 68,
};

/** Inter at the system's sizes and weights. */
export const TEXT = {
  title: { size: 17, weight: 600 },
  loneTitle: { size: 17, weight: 400 },
  message: { size: 15, weight: 400 },
  button: { size: 17, weight: 500 },
};

/** The glass's vibrancy: what each ink does to what's under it, as the dumps' color matrices (rows R G B, offset last). */
const offset = (o: number): number[] => [1, 0, 0, 0, o, 0, 1, 0, 0, o, 0, 0, 1, 0, o, 0, 0, 0, 1, 0];
export const VIBRANT: Record<Scheme, { fill: number[]; secondary: number[]; destructive: number[]; primary: string }> = {
  light: {
    fill: offset(-0.12),
    secondary: offset(-0.4),
    destructive: [0.1098, 0.153, 0.15, 0, 0.5872, 0, 0.2031, 0.0915, 0, -0.075, 0, 0.0945, 0.2024, 0, -0.0617, 0, 0, 0, 1, 0],
    primary: "#000",
  },
  dark: {
    fill: offset(0.11),
    secondary: offset(0.3),
    destructive: [0.4544, 0.0841, 0.0879, 0, 1, 0.325, 0.2135, 0.0879, 0, 0.2588, 0.325, 0.0841, 0.2174, 0, 0.2706, 0, 0, 0, 1, 0],
    primary: "#fff",
  },
};

export const DIM: Record<Scheme, number> = { light: 0.2, dark: 0.48 };

/**
 * Motion: SwiftUI springs, fit to traces with held-out runs (tools/presentation/fit_motion.py).
 * `after`: from the finger's lift to when it starts (ms), on an idle sim, less what timers and Chrome's frames in flight add here (on film: ~50 ms while it opens, ~15 going).
 * Alert: scale 1.2 -> 1 and opacity 0 -> 1 on one curve, the dim on it too; going, only opacity: it stays its size.
 * Bubble: scale and opacity on one curve from the tail's tip; going, back into it.
 */
export const MOTION = {
  alertIn: { response: 0.277, damping: 1, after: 76, from: 1.2 },
  alertOut: { response: 0.275, damping: 1, after: 3 },
  bubbleIn: { response: 0.358, damping: 0.794, popoverAfter: 95, dialogAfter: 175 },
  bubbleOut: { response: 0.356, damping: 0.899, afterOutside: 30, afterButton: 3 },
};

/** A button pressed in the panel: its fill's opacity ×.4 in ~85 ms; back on release (with the panel's press spring). */
export const PRESS = { fill: 0.4, inMs: 85, outMs: 90 };

export type Frame = { x: number; y: number; width: number; height: number };
export type Placed = {
  /** The bubble's body, without the tail. */
  body: Frame;
  /** Which side of the body the tail's on, and where along it (from the body's center), pointing at `tip`. */
  tail: { side: "top" | "bottom" | "left" | "right"; at: number };
  tip: { x: number; y: number };
};

const REGULAR_VERTICAL = 300;
/** A bubble's corner and half its tail: how far from the end of a side a tail can be. */
const SLIDE_KEEP = LAYOUT.radius + 14;
const MAX_SLIDE = 18;
const SHORT_BUBBLE = 100;

export type ArrowEdge = "top" | "bottom" | "leading" | "trailing";

/** A source scrolled past the room (a rehearsal measures it wherever the page has it): the tail stays on the flat of its side, or the shape has none. */
const alongSide = (at: number, length: number) => Math.max(-Math.max(0, length / 2 - SLIDE_KEEP), Math.min(Math.max(0, length / 2 - SLIDE_KEEP), at));

/**
 * Where a bubble of `size` goes for a source, as UIKit's popover: above it, else below it, while it fits there and wouldn't
 * need sliding sideways; else beside it, on the right if there's room; if neither fits, it's clamped into the room. `arrowEdge`
 * (SwiftUI's) says which side of the *source* the bubble goes first: `bottom` on the bubble's side is the source's `top`.
 */
export function place(idiom: Idiom, window: { width: number; height: number }, source: Frame, size: { width: number; height: number }, edge?: ArrowEdge, shrinks = false): Placed {
  const room = roomOf(idiom, window.width, window.height);
  const T = LAYOUT.tail;
  const cx = source.x + source.width / 2;
  const cy = source.y + source.height / 2;
  // (A bubble of an even width lies half a pt left of centered, whatever the grid: its tail keeps to the middle.)
  const left = cx - size.width / 2 - (size.width % 2 < 0.01 ? 0.5 : 0);
  // A short bubble may slide a little (real tab: a popover 11 pt off stays above, the fixtures' 54 go beside); a tall one none (an iPad's dialog 10 off goes beside).
  const slide = Math.max(room.minX - left, left + size.width - room.maxX);
  const fitsX = slide <= (size.height <= SHORT_BUBBLE ? MAX_SLIDE : 0.5);
  // In a regular window a tall bubble goes beside the source even with room above or below (one case each way: 221 stays, 334 goes).
  const fitsTall = (idiom !== "pad" && idiom !== "duoInner") || size.height + T <= REGULAR_VERTICAL;
  const above = source.y - T - size.height >= room.minY && fitsX && fitsTall;
  const below = source.y + source.height + T + size.height <= room.maxY && fitsX && fitsTall;
  const rightRoom = source.x + source.width + T + size.width <= room.maxX;
  const leftRoom = source.x - T - size.width >= room.minX;
  const clampY = (y: number) => Math.max(room.minY, Math.min(room.maxY - size.height, y));
  const vertical = (side: "top" | "bottom"): Placed => {
    const x = Math.max(room.minX, Math.min(room.maxX - size.width, left));
    const y = side === "bottom" ? source.y - T - size.height : source.y + source.height + T;
    return { body: { x, y, ...size }, tail: { side, at: alongSide(cx - (x + size.width / 2), size.width) }, tip: { x: cx, y: side === "bottom" ? source.y : source.y + source.height } };
  };
  const beside = (side: "left" | "right"): Placed => {
    const y = clampY(cy - size.height / 2);
    const x = side === "left" ? source.x + source.width + T : source.x - T - size.width;
    return { body: { x, y, ...size }, tail: { side, at: alongSide(cy - (y + size.height / 2), size.height) }, tip: { x: side === "left" ? source.x + source.width : source.x, y: cy } };
  };
  /** No room beside the source either: from its center, on the roomier side, shrunk to what's there (or, what can't shrink, against the edge). */
  const over = (side: "left" | "right"): Placed => {
    const y = clampY(cy - size.height / 2);
    const width = shrinks ? Math.min(size.width, side === "left" ? room.maxX - cx - T : cx - T - room.minX) : size.width;
    const x = side === "left" ? (shrinks ? cx + T : Math.min(room.maxX - width, cx + T)) : Math.max(room.minX, cx - T - width);
    return { body: { x, y, width, height: size.height }, tail: { side, at: alongSide(cy - (y + size.height / 2), size.height) }, tip: { x: side === "left" ? x - T : x + width + T, y: cy } };
  };
  if (edge === "top") return below ? vertical("top") : above ? vertical("bottom") : over(window.width - cx > cx ? "left" : "right");
  if (edge === "bottom") return above ? vertical("bottom") : below ? vertical("top") : over(window.width - cx > cx ? "left" : "right");
  if (edge === "leading") return rightRoom ? beside("left") : over("left");
  if (edge === "trailing") return leftRoom ? beside("right") : over("right");
  if (above) return vertical("bottom");
  if (below) return vertical("top");
  if (rightRoom) return beside("left");
  if (leftRoom) return beside("right");
  return over(room.maxX - cx > cx - room.minX ? "left" : "right");
}

/**
 * What a dialog grows from when it opens: UIKit lays it out with a size it doesn't have yet, so the point is not the tail's:
 * top center on a phone, and on iPad too with plenty of room below; else the middle of the side facing the source. Fractions of the bubble with its tail.
 */
export function dialogAnchor(idiom: Idiom, window: { width: number; height: number }, source: Frame): { x: number; y: number } {
  if (idiom !== "pad") return { x: 0.5, y: 0 };
  if (window.height - (source.y + source.height) >= 704) return { x: 0.5, y: 0 };
  return window.width - (source.x + source.width) >= 320 ? { x: 0, y: 0.5 } : { x: 1, y: 0.5 };
}

export const scaleOfDevice = (idiom: Idiom) => (idiom === "pad" ? 2 : 3);
export const snap = (value: number, scale: number) => Math.round(value * scale) / scale;
export const ceilTo = (value: number, scale: number) => Math.ceil(value * scale - 1e-6) / scale;

/** An alert under a finger (engine/lean.ts), filmed on iOS 27.2 on a phone and an iPad: 320 x 152, about a third of a menu's. Dialogs, popovers and the date pop-ups don't lean or light at all (0.00-0.3 pt out to 500 off, flat levels). */
export const ALERT_LEAN = { sideInner: 0.003, sideOuter: 0.013, endInner: 0.009, endOuter: 0.0135 };
