import type { Rgba } from "./color";
import lut from "./tint-lut.json";

type Rgb = [number, number, number];

/**
 * As measured on iOS, `.tint(t)` glass is affine per channel in the untinted glass's luma: `dark` is its color where
 * the untinted glass is darkest (glass over black), `white` where it is brightest, both looked up over t. Alpha is
 * applied by the caller.
 */
export function tintMatrix(tint: Rgba, luma: readonly number[], scheme: "light" | "dark" = "light"): string {
  const color: Rgb = [tint.r, tint.g, tint.b];
  if (scheme === "dark") return affine(color, color.map((c) => darkOverWhite(c * 255) / 255) as Rgb, [DARK_LUMA_RANGE[0] / 255, DARK_LUMA_RANGE[1] / 255], luma);
  // An exact gray follows its own measured rule (it brightens over white).
  const gray = tint.r === tint.g && tint.g === tint.b;
  const dark = gray ? grayLookup(lut.gray.dark, tint.r) : lookup(lut.dark as Rgb[][][], color);
  const white = gray ? grayLookup(lut.gray.white, tint.r) : lookup(lut.white as Rgb[][][], color);
  return affine(dark, white, lut.lumaRange as [number, number], luma);
}

function affine(dark: Rgb, white: Rgb, [low, high]: [number, number], luma: readonly number[]): string {
  const rows = [0, 1, 2].map((channel) => {
    const slope = (white[channel] - dark[channel]) / (high - low);
    return [...luma.map((weight) => slope * weight), 0, dark[channel] - slope * low].join(" ");
  });
  return `${rows.join("  ")}  0 0 0 1 0`;
}

/**
 * Tinted dark glass, measured on iOS: over black it is the tint itself; over white each channel follows one curve,
 * whatever the color. In between, affine in the untinted glass's luma, which runs 31 to 182 from black to white.
 */
const DARK_LUMA_RANGE: [number, number] = [31, 182];
const DARK_OVER_WHITE: [number, number][] = [
  [0, 30],
  [67, 101],
  [140, 151],
  [149, 158],
  [255, 250],
];

function darkOverWhite(value: number): number {
  for (let i = 1; i < DARK_OVER_WHITE.length; i += 1) {
    const [x0, y0] = DARK_OVER_WHITE[i - 1];
    const [x1, y1] = DARK_OVER_WHITE[i];
    if (value <= x1) return y0 + ((y1 - y0) * (value - x0)) / (x1 - x0);
  }
  return DARK_OVER_WHITE[DARK_OVER_WHITE.length - 1][1];
}

function lookup(table: Rgb[][][], color: Rgb): Rgb {
  const index = color.map((channel) => cell(lut.levels, channel * 255));
  const out: Rgb = [0, 0, 0];
  for (let corner = 0; corner < 8; corner += 1) {
    const offsets = [corner & 1, (corner >> 1) & 1, (corner >> 2) & 1];
    const weight = offsets.reduce((product, offset, axis) => product * (offset ? index[axis].frac : 1 - index[axis].frac), 1);
    if (weight === 0) continue;
    const entry = table[index[0].base + offsets[0]][index[1].base + offsets[1]][index[2].base + offsets[2]];
    for (let channel = 0; channel < 3; channel += 1) out[channel] += weight * entry[channel];
  }
  return out;
}

function grayLookup(values: number[], level: number): Rgb {
  const { base, frac } = cell(lut.gray.levels, level * 255);
  const value = values[base] + (values[base + 1] - values[base]) * frac;
  return [value, value, value];
}

function cell(levels: number[], value: number): { base: number; frac: number } {
  const clamped = Math.min(Math.max(value, levels[0]), levels[levels.length - 1]);
  let base = 0;
  while (base < levels.length - 2 && clamped > levels[base + 1]) base += 1;
  return { base, frac: (clamped - levels[base]) / (levels[base + 1] - levels[base]) };
}
