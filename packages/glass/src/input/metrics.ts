/**
 * SwiftUI's TextField, SecureField and TextEditor, measured on iOS 27.2 (GlassDemo -fixture input; tools/input; see the input-facts note).
 * Nothing here is glass but the text-edit menu. The caret is a 2 pt bar stepped through a discrete keyframe animation, on the compositor.
 */
export type Scheme = "light" | "dark";

/** A line of Inter 17: its natural height, TextKit's pitch (a caret alone in bullets shows it too). A vertical field's box rounds up to whole points, to device pixels once it's at its line limit. */
export const LINE = 20.574;
/** What a one-line field's box is: empty, holding text. A secure one holding only bullets has a line of the fallback font's. */
export const FIELD = { empty: 22, filled: 22.3333, secureEmpty: 21, secureBullets: 20.6667, secureRevealed: 22.3333 };

export const CARET = {
  width: 2,
  height: 22.3333,
  secureHeight: 20.57,
  /** Before the character's edge. */
  back: 1,
  /** Above the line's top; a field's whole line box is the caret's. */
  lineAbove: 1,
  /** A window can't show it sooner: from focus to the bar. */
  appearAfter: 180,
  /** It sits on half points, whatever the display's pixels. */
  snap: 0.5,
  colorDefault: "rgb(66, 107, 242)",
};

/** A bullet's advance and disc. */
export const BULLET = { advance: 10.26, diameter: 4.67, left: 2.83 };
/** The last character typed shows this long (the first into an empty field doesn't). */
export const REVEAL_MS = 2000;

export const SELECTION = {
  /** Handles without a tint are this, not the caret's blue. */
  handleDefault: "rgb(20, 111, 225)",
  /** The fill without a tint. */
  fillDefault: [0, 84, 165] as [number, number, number],
  alpha: { light: 0.2, dark: 0.35 },
  stem: 2,
  height: 22,
  dot: 16.5,
  /** The dot overlaps its stem's end. */
  overlap: 3,
};

export const COLORS = {
  light: { text: "#000", placeholder: "rgba(60, 60, 67, 0.298)", border: "rgb(204, 204, 204)", field: "#fff", surface: [255, 255, 255] as [number, number, number] },
  dark: { text: "#fff", placeholder: "rgba(235, 235, 245, 0.298)", border: "rgb(51, 51, 51)", field: "#000", surface: [0, 0, 0] as [number, number, number] },
};
/** A Form's or List's row behind the text. */
export const CARD = { light: [255, 255, 255] as [number, number, number], dark: [28, 28, 30] as [number, number, number] };

export const ROUNDED = { height: 34, padX: 7, radius: 5, multiPadX: 6, multiPadY: 4 };
/** UITextView's own insets: the caret stands 1 pt left of the text. */
export const EDITOR = { insetX: 5, insetY: 8 };

/** The text-edit menu: a glass capsule. */
export const MENU = { height: 44, itemPad: 16, firstPad: 20.67, chevron: 36, chevronEnd: 3.67, separatorHeight: 17, margin: 16.67, above: 15.33, aboveCaret: 18, below: 15.33, aboveFrom: 168, widthSelection: 338.67, widthCaret: 263, pasteItem: 70 };

/** The fill over a surface, as an opaque colour: a blend in Chrome would happen on the display's levels. */
export function selectionFill(tint: string | undefined, scheme: Scheme, surface: [number, number, number]) {
  const c = tint ? hex(tint) : SELECTION.fillDefault;
  const a = SELECTION.alpha[scheme];
  return `rgb(${c.map((v, i) => Math.round(surface[i] * (1 - a) + v * a)).join(", ")})`;
}

const hex = (s: string): [number, number, number] => {
  const n = parseInt(s.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
