/**
 * Button metrics and colours, measured on iOS. Every style lays out its label the same way:
 * - Label font: 15 pt for mini and small, 17 above (plain is always 17). Icons are round(1.2 x font).
 * - Icon and title 8 pt apart; the content is as tall as the taller of them.
 * - Padding (h x v): mini and small 10 x 5, regular 12 x 7, large and extraLarge 20 x 15; plain and borderless none. A circle
 *   pads by the vertical padding on every side and draws a circle of the button's height about its center.
 * - Frames snap to whole device pixels.
 */
export type ControlSize = "mini" | "small" | "regular" | "large" | "extraLarge";
export type ButtonStyleName = "glass" | "glassProminent" | "plain" | "bordered" | "borderedProminent" | "borderless";
export type BorderShape = "automatic" | "capsule" | "circle" | { radius: number };

const PADDING: Record<ControlSize, [number, number]> = {
  mini: [10, 5],
  small: [10, 5],
  regular: [12, 7],
  large: [20, 15],
  extraLarge: [20, 15],
};

/** Inter's line (ascender + descender, 1.2109 em) ceiled to the device pixel, as iOS frames it; text widths are ceiled the same way. */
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

export function cornerRadius(shape: BorderShape, width: number, height: number): number {
  if (typeof shape === "object") return Math.min(shape.radius, width / 2, height / 2);
  return Math.min(width, height) / 2;
}

type Rgb = [number, number, number];
export type SchemeColors = {
  accent: Rgb;
  red: Rgb;
  primary: Rgb;
  /** bordered's fill: gray and its alpha; a tint's alpha. */
  borderedFill: [Rgb, number];
  borderedTintAlpha: number;
  /** Disabled labels' colour; its alpha on bordered fills and on nothing. */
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

/** Pressed looks of the flat styles: in light mode fill and label fade to these alphas; in dark mode fills move toward white. */
export const PRESSED = {
  light: { plain: 0.75, borderless: 0.2, fill: 0.75, label: 0.75 },
  dark: { plain: 0.75, borderless: 0.4, borderedLighten: 0.05, prominentLighten: 0.2, borderedLabelLighten: 0.1, prominentLabel: 0.8 },
};

export const rgb = (c: Rgb, alpha = 1) => (alpha >= 1 ? `rgb(${c.join(", ")})` : `rgba(${c.join(", ")}, ${alpha})`);
