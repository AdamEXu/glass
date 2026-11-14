import { parseColor } from "../engine/color";
import type { Rgb } from "../internal/text-host";

export type Scheme = "light" | "dark";

/** A line of Inter 17: its natural height, which is TextKit's pitch too. */
export const LINE = 20.574;
/** A one-line field's box: empty, holding text. A secure one holding only bullets has the fallback font's line. */
export const FIELD = { empty: 22, filled: 22.3333, secureEmpty: 21, secureBullets: 20.6667, secureRevealed: 22.3333 };

export const CARET = {
  width: 2,
  height: 22.3333,
  secureHeight: 20.57,
  back: 1,
  lineAbove: 1,
  appearAfter: 180,
  snap: 0.5,
  colorDefault: "rgb(66, 107, 242)",
};

export const BULLET = { advance: 10.26, diameter: 4.67, left: 2.83 };
export const REVEAL_MS = 2000;

export const SELECTION = {
  handleDefault: "rgb(20, 111, 225)",
  fillDefault: [0, 84, 165] as Rgb,
  alpha: { light: 0.2, dark: 0.35 },
  stem: 2,
  height: 22,
  dot: 16.5,
  overlap: 3,
};

export const COLORS = {
  light: { text: "#000", placeholder: "rgba(60, 60, 67, 0.298)", border: "rgb(204, 204, 204)", field: "#fff", surface: [255, 255, 255] as Rgb },
  dark: { text: "#fff", placeholder: "rgba(235, 235, 245, 0.298)", border: "rgb(51, 51, 51)", field: "#000", surface: [0, 0, 0] as Rgb },
};

export const ROUNDED = { height: 34, padX: 7, radius: 5, multiPadX: 6, multiPadY: 4 };
/** The text view's own insets: the caret stands 1 pt left of the text. */
export const EDITOR = { insetX: 5, insetY: 8 };

export const MENU = { height: 44, itemPad: 16, firstPad: 20.67, chevron: 36, chevronEnd: 3.67, separatorHeight: 17, margin: 16.67, above: 15.33, aboveCaret: 18, below: 15.33, aboveFrom: 168, widthSelection: 338.67, widthCaret: 263, pasteItem: 70 };

/** Touch-down on the chevron to its panel setting off. */
export const MORE_OPENS_AFTER = 420;

/** The fill over its surface as one opaque colour: a CSS blend would happen on the display's levels. */
export function selectionFill(tint: string | undefined, scheme: Scheme, surface: Rgb) {
  const parsed = tint ? parseColor(tint) : null;
  const c: Rgb = parsed ? [Math.round(parsed.r * 255), Math.round(parsed.g * 255), Math.round(parsed.b * 255)] : SELECTION.fillDefault;
  const a = SELECTION.alpha[scheme];
  return `rgb(${c.map((v, i) => Math.round(surface[i] * (1 - a) + v * a)).join(", ")})`;
}
