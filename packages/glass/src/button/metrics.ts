/**
 * SwiftUI `Button` metrics and colors on iOS 27.2, measured with GlassDemo's
 * buttons fixture (`-fixture buttons`, tools/button_ios.py probe +
 * tools/button_colors.py): every system style lays out its label the same way.
 *
 * - The same on iPad (measured on the 13" sim), on its 2x pixel grid: frames
 *   snap to whole device pixels, so sizes differ by fractions of a point.
 * - Label font: 15 pt regular for `.mini` / `.small`, 17 pt regular above (the
 *   system's subheadline / body; `.plain` is always 17). Drawn in Inter, as on
 *   the iOS fixture. Icons: Lucide at round(1.2 × font size).
 * - Icon and title 8 pt apart; the content is as tall as the taller of them.
 * - Padding (pt, horizontal × vertical): mini / small 10 × 5, regular 12 × 7,
 *   large / extraLarge 20 × 15 (`.plain` / `.borderless`: none). `.circle`
 *   pads by the vertical padding on every side and draws a circle of the
 *   button's height about its center.
 * - Shapes: `.automatic` is a capsule (glass and bordered alike);
 *   `.roundedRectangle` without a radius is 5 pt below 29 pt tall, 6 up to
 *   34.5, 7 up to 40, else 9.
 */
export type ControlSize = "mini" | "small" | "regular" | "large" | "extraLarge";
export type ButtonStyleName = "automatic" | "glass" | "glassProminent" | "plain" | "bordered" | "borderedProminent" | "borderless";
export type BorderShape = "automatic" | "capsule" | "circle" | "roundedRectangle" | { roundedRectangle: number };
export type ButtonRole = "destructive" | "cancel" | "close" | "confirm";

const PADDING: Record<ControlSize, [number, number]> = {
  mini: [10, 5],
  small: [10, 5],
  regular: [12, 7],
  large: [20, 15],
  extraLarge: [20, 15],
};

/**
 * Inter's line (ascender + descender, 1.2109 em) as SwiftUI frames it: ceiled to
 * the device pixel (`scale` px per pt): 17 pt is 20.667 at 3x, 21 at 2x
 * (iPad); 15 pt 18.333 at 3x. Text widths are ceiled the same way.
 */
export const lineHeight = (font: number, scale = 3) => Math.ceil(font * 1.2109375 * scale - 1e-6) / scale;
export const ceilToPixel = (value: number, scale = 3) => Math.ceil(value * scale - 1e-6) / scale;

export const ICON_GAP = 8;

export function fontSize(style: ButtonStyleName, size: ControlSize): number {
  return style === "plain" || (size !== "mini" && size !== "small") ? 17 : 15;
}

export const iconSize = (font: number) => Math.round(font * 1.2);

export function padding(style: ButtonStyleName, size: ControlSize, shape: BorderShape): [number, number] {
  if (style === "plain" || style === "borderless") return [0, 0];
  const [h, v] = PADDING[size];
  return shape === "circle" ? [v, v] : [h, v];
}

/** Corner radius of a button `height` tall in `shape`. */
export function cornerRadius(shape: BorderShape, width: number, height: number): number {
  if (typeof shape === "object") return Math.min(shape.roundedRectangle, width / 2, height / 2);
  if (shape === "roundedRectangle") return height < 29 ? 5 : height < 34.5 ? 6 : height < 40 ? 7 : 9;
  return Math.min(width, height) / 2;
}

type Rgb = [number, number, number];
export type SchemeColors = {
  accent: Rgb;
  red: Rgb;
  primary: Rgb;
  /** `.bordered`'s fill: gray (secondarySystemFill), its alpha; a tint's alpha. */
  borderedFill: [Rgb, number];
  borderedTintAlpha: number;
  /** tertiaryLabel's color for disabled labels; its alpha on bordered fills and on nothing. */
  disabledLabel: Rgb;
  disabledOnFill: number;
  disabledBare: number;
  /** Disabled labels on glass are vibrant: the glass moved this far (0-255) toward black (light) / white (dark). */
  disabledOnGlass: number;
};

export const COLORS: Record<"light" | "dark", SchemeColors> = {
  light: {
    accent: [0, 136, 255],
    red: [255, 56, 60],
    primary: [0, 0, 0],
    borderedFill: [[120, 120, 128], 0.159],
    borderedTintAlpha: 0.18,
    disabledLabel: [60, 60, 67],
    disabledOnFill: 0.224,
    disabledBare: 0.3,
    disabledOnGlass: 77,
  },
  dark: {
    accent: [0, 145, 255],
    red: [255, 66, 69],
    primary: [255, 255, 255],
    borderedFill: [[120, 120, 128], 0.319],
    borderedTintAlpha: 0.25,
    disabledLabel: [235, 235, 245],
    disabledOnFill: 0.224,
    disabledBare: 0.3,
    disabledOnGlass: 52,
  },
};

/**
 * Pressed looks of the styles without glass (glass styles scale and glow,
 * `.interactive()`): in light mode fill and label each fade (to these
 * alphas); in dark mode fills move toward white instead.
 */
export const PRESSED = {
  light: { plain: 0.75, borderless: 0.2, fill: 0.75, label: 0.75 },
  dark: { plain: 0.75, borderless: 0.4, borderedLighten: 0.05, prominentLighten: 0.2, borderedLabelLighten: 0.1, prominentLabel: 0.8 },
};

export const rgb = (c: Rgb, alpha = 1) => (alpha >= 1 ? `rgb(${c.join(", ")})` : `rgba(${c.join(", ")}, ${alpha})`);
