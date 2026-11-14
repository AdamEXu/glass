import TABLES from "./color-tables.json";

/** Extended sRGB floats, so a Display P3 colour past sRGB survives. */
export type RGBA = { r: number; g: number; b: number; a: number };
export type ColorSpaceName = "sRGB" | "Display P3";

const toLinear = (c: number) => {
  const s = Math.sign(c);
  const v = Math.abs(c);
  return s * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
};
const toGamma = (c: number) => {
  const s = Math.sign(c);
  const v = Math.abs(c);
  return s * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
};
const P3_TO_SRGB = [1.2249401762805598, -0.22494017628055996, 0, -0.042056954709688163, 1.0420569547096881, 0, -0.019637554590334432, -0.078636045550631889, 1.0982736001409663];
const SRGB_TO_P3 = [0.8224619687143623, 0.17753803128563775, 0, 0.033194199421017175, 0.9668058005789828, 0, 0.017082631581470145, 0.0723974404942327, 0.9105199279242971];
const apply = (m: number[], [r, g, b]: number[]) => [m[0] * r + m[1] * g + m[2] * b, m[3] * r + m[4] * g + m[5] * b, m[6] * r + m[7] * g + m[8] * b];

export function srgbToP3(c: RGBA): RGBA {
  const [r, g, b] = apply(SRGB_TO_P3, [c.r, c.g, c.b].map(toLinear)).map(toGamma);
  return { r, g, b, a: c.a };
}
export function p3ToSrgb(c: RGBA): RGBA {
  const [r, g, b] = apply(P3_TO_SRGB, [c.r, c.g, c.b].map(toLinear)).map(toGamma);
  return { r, g, b, a: c.a };
}
export const inSpace = (c: RGBA, space: ColorSpaceName) => (space === "sRGB" ? c : srgbToP3(c));
export const fromSpace = (c: RGBA, space: ColorSpaceName) => (space === "sRGB" ? c : p3ToSrgb(c));

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const hex2 = (v: number) => Math.round(clamp01(v) * 255).toString(16).toUpperCase().padStart(2, "0");
export const toHex = (c: RGBA) => `${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`;
export const inGamut = (c: RGBA) => [c.r, c.g, c.b].every((v) => v > -0.002 && v < 1.002);

export function css(c: RGBA, alpha = c.a) {
  if (inGamut(c)) return `rgba(${Math.round(clamp01(c.r) * 255)}, ${Math.round(clamp01(c.g) * 255)}, ${Math.round(clamp01(c.b) * 255)}, ${alpha})`;
  const p = srgbToP3(c);
  return `color(display-p3 ${clamp01(p.r).toFixed(4)} ${clamp01(p.g).toFixed(4)} ${clamp01(p.b).toFixed(4)} / ${alpha})`;
}

/** `#RRGGBB`, with AA when it isn't opaque, or `color(display-p3 r g b / a)` past sRGB. */
export function serialize(c: RGBA) {
  if (!inGamut(c)) return css(c);
  return `#${toHex(c)}${c.a < 0.999 ? hex2(c.a) : ""}`;
}

export const DEFAULT_COLOR: RGBA = { r: 0, g: 136 / 255, b: 1, a: 1 };

export function parseColor(text: string | undefined): RGBA {
  if (!text) return DEFAULT_COLOR;
  const t = text.trim();
  const hex = /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(t);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: hex[2] ? parseInt(hex[2], 16) / 255 : 1 };
  }
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])([0-9a-f])?$/i.exec(t);
  if (short) {
    const v = (s: string) => parseInt(s + s, 16) / 255;
    return { r: v(short[1]), g: v(short[2]), b: v(short[3]), a: short[4] ? v(short[4]) : 1 };
  }
  const p3 = /color\(display-p3\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)/.exec(t);
  if (p3) return p3ToSrgb({ r: +p3[1], g: +p3[2], b: +p3[3], a: p3[4] ? +p3[4] : 1 });
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+)(%)?)?\s*\)$/.exec(t);
  if (rgb) return { r: +rgb[1] / 255, g: +rgb[2] / 255, b: +rgb[3] / 255, a: rgb[4] === undefined ? 1 : rgb[5] ? +rgb[4] / 100 : +rgb[4] };
  return DEFAULT_COLOR;
}

/** 12 x 10 sRGB colours read off the simulator. */
export const GRID: string[][] = TABLES.grid;
export const WELL_RING: string[] = TABLES.ring;

/** Hue down, white left of the middle, black right of it, mixed in encoded sRGB. Fractions of its box. */
export function spectrumAt(u: number, v: number): [number, number, number] {
  const hues = TABLES.hue;
  const at = Math.min(hues.length - 1.001, Math.max(0, v * hues.length - 0.5));
  const i = Math.floor(at);
  const f = at - i;
  const h = [0, 1, 2].map((k) => hues[i][k] + (hues[i + 1][k] - hues[i][k]) * f);
  const curve = u < 0.5 ? TABLES.white : TABLES.black;
  const t = Math.min(curve.length - 1.001, Math.max(0, (u < 0.5 ? u * 2 : (u - 0.5) * 2) * curve.length - 0.5));
  const j = Math.floor(t);
  const k = curve[j] + (curve[j + 1] - curve[j]) * (t - j);
  return u < 0.5 ? (h.map((c) => c + (255 - c) * k) as [number, number, number]) : (h.map((c) => c * k) as [number, number, number]);
}

export function spectrumOf(c: RGBA): { u: number; v: number } {
  let best = { u: 0.5, v: 0, d: Infinity };
  const [r, g, b] = [c.r * 255, c.g * 255, c.b * 255];
  for (let vi = 0; vi < 96; vi++) {
    for (let ui = 0; ui <= 64; ui++) {
      const [x, y, z] = spectrumAt(ui / 64, (vi + 0.5) / 96);
      const d = (x - r) ** 2 + (y - g) ** 2 + (z - b) ** 2;
      if (d < best.d) best = { u: ui / 64, v: (vi + 0.5) / 96, d };
    }
  }
  return { u: best.u, v: best.v };
}
