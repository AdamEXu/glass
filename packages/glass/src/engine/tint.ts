import type { Rgba } from "./color";
import lut from "./tint-lut.json";

type Rgb = [number, number, number];

/**
 * `.tint(t)` on regular glass, measured (tools/fit_tint.py): the tinted glass
 * is affine in the untinted glass's luma Y, per channel. `dark` is its color
 * where the untinted glass is darkest (Y = lumaRange[0], glass over black) and
 * `white` where it is brightest (lumaRange[1]); both are looked up in a table
 * over t (trilinear), or for an exact gray in a 1D table of its own. Returns the feColorMatrix rows mapping the untinted color to
 * the opaque tinted one (alpha is applied by the caller).
 */
export function tintMatrix(tint: Rgba, luma: readonly number[], scheme: "light" | "dark" = "light"): string {
  const color: Rgb = [tint.r, tint.g, tint.b];
  if (scheme === "dark") return affine(color, color.map((c) => darkOverWhite(c * 255) / 255) as Rgb, [DARK_LUMA_RANGE[0] / 255, DARK_LUMA_RANGE[1] / 255], luma);
  // An exact gray follows its own rule (it brightens over white), from a 1D table.
  const gray = tint.r === tint.g && tint.g === tint.b;
  const dark = gray ? grayLookup(lut.gray.dark, tint.r) : lookup(lut.dark as Rgb[][][], color);
  const white = gray ? grayLookup(lut.gray.white, tint.r) : lookup(lut.white as Rgb[][][], color);
  return affine(dark, white, lut.lumaRange as [number, number], luma);
}

/** Rows mapping luma `low` → `dark` and `high` → `white` (0-1), affinely per channel. */
function affine(dark: Rgb, white: Rgb, [low, high]: [number, number], luma: readonly number[]): string {
  const rows = [0, 1, 2].map((channel) => {
    const slope = (white[channel] - dark[channel]) / (high - low);
    return [...luma.map((weight) => slope * weight), 0, dark[channel] - slope * low].join(" ");
  });
  return `${rows.join("  ")}  0 0 0 1 0`;
}

/**
 * Dark regular glass, tinted (measured on iOS 27.2, `.glassEffect(.regular.tint(_:))` and `.glassProminent` in
 * dark mode, tools/cases/container-dark-tint.json): over black it is the tint itself; over white each channel
 * follows one curve (0 → 30, 255 → 250), whatever the color. In between, affine in the untinted glass's luma,
 * which runs 31 → 182 (of 255) from black to white backdrops.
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

/** Trilinear interpolation in the table (at `lut.levels`, 0-255), `color` in 0-1. */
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

/** The grid cell holding `value` and the position within it. */
function cell(levels: number[], value: number): { base: number; frac: number } {
  const clamped = Math.min(Math.max(value, levels[0]), levels[levels.length - 1]);
  let base = 0;
  while (base < levels.length - 2 && clamped > levels[base + 1]) base += 1;
  return { base, frac: (clamped - levels[base]) / (levels[base + 1] - levels[base]) };
}
