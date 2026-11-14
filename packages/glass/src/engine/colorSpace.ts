import { globalId } from "../internal/ids";

/**
 * Chrome composites the page in the display's space (Display P3 on a P3 Mac; sRGB only when forced with
 * --force-color-profile=srgb) and hands a backdrop filter the backdrop encoded in that space: sRGB red reaches a filter
 * as (234, 51, 35) on a P3 display. `color-interpolation-filters` only picks the transfer curve, never the primaries.
 *
 * Every color step was fit in sRGB against iOS's sRGB screenshots, so on a P3 display each filter converts its input to
 * sRGB first and its result back, as a 3×3 matrix in a linearRGB primitive (Chrome fuses it with neighbouring color
 * primitives). A round trip through color primitives alone is exact, but composites write 8-bit targets, so values
 * that cross one come back within a level or two.
 *
 * A wide-gamut display that is not P3 (rec2020) also matches the query and is treated as P3.
 */
export type FilterSpace = "srgb" | "p3";

const QUERY = "(color-gamut: p3)";

export function filterSpace(): FilterSpace {
  return typeof window !== "undefined" && window.matchMedia(QUERY).matches ? "p3" : "srgb";
}

export function subscribeFilterSpace(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const query = window.matchMedia(QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Linear, D65, no adaptation. */
export const P3_TO_SRGB = "1.2249402 -0.2249402 0 0 0  -0.042057 1.042057 0 0 0  -0.0196376 -0.078636 1.0982736 0 0  0 0 0 1 0";
export const SRGB_TO_P3 = "0.822462 0.177538 0 0 0  0.0331942 0.9668058 0 0 0  0.0170826 0.0723974 0.9105199 0 0  0 0 0 1 0";

/**
 * CSS blends (alpha, opacity, gradients) happen in the display's space too: on a P3 display, white at 0.3 over sRGB red
 * comes out 255,103,94 where iOS gives 255,77,77. To blend in sRGB, content goes between two backdrop layers: the first
 * turns what is under it into sRGB levels, the last turns the result back. In between, colors are written with their
 * sRGB levels as Display P3 (`spellInSrgb`), which Chrome then stores as they are.
 */
export const SPACE_LAYERS = { toSrgb: globalId("glass-space-to-srgb"), toDisplay: globalId("glass-space-to-display") } as const;

export function ensureSpaceLayers() {
  if (typeof document === "undefined" || document.getElementById(SPACE_LAYERS.toSrgb)) return;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("style", "position: absolute; width: 0; height: 0");
  for (const [id, values] of [
    [SPACE_LAYERS.toSrgb, P3_TO_SRGB],
    [SPACE_LAYERS.toDisplay, SRGB_TO_P3],
  ]) {
    const filter = document.createElementNS(ns, "filter");
    filter.id = id;
    filter.setAttribute("color-interpolation-filters", "linearRGB");
    const matrix = document.createElementNS(ns, "feColorMatrix");
    matrix.setAttribute("type", "matrix");
    matrix.setAttribute("values", values);
    filter.appendChild(matrix);
    svg.appendChild(filter);
  }
  document.body.appendChild(svg);
}

const LUMA = [0.2126, 0.7152, 0.0722];
const parseMatrix = (values: string) => {
  const v = values.split(/\s+/).map(Number);
  return [v.slice(0, 3), v.slice(5, 8), v.slice(10, 13)];
};
const product = (a: number[][], b: number[][]) => a.map((row) => [0, 1, 2].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]));

/**
 * c + g c + s (c - L) + t in linear sRGB as one fused colour primitive. On P3 the sRGB matrix is sandwiched between the
 * two conversions in a single matrix, so nothing clips between them.
 */
export function exposureFilter(g: number, s: number, t: number, space: FilterSpace): string {
  const id = globalId(`glass-exposure-${space}-${g.toFixed(4)}-${s.toFixed(4)}-${t.toFixed(4)}`.replaceAll(".", "_"));
  if (typeof document === "undefined" || document.getElementById(id)) return id;
  const srgb = [0, 1, 2].map((i) => [0, 1, 2].map((j) => (i === j ? 1 + g + s : 0) - s * LUMA[j]));
  const m = space === "p3" ? product(parseMatrix(SRGB_TO_P3), product(srgb, parseMatrix(P3_TO_SRGB))) : srgb;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("style", "position: absolute; width: 0; height: 0");
  const filter = document.createElementNS(ns, "filter");
  filter.id = id;
  filter.setAttribute("color-interpolation-filters", "linearRGB");
  const matrix = document.createElementNS(ns, "feColorMatrix");
  matrix.setAttribute("type", "matrix");
  matrix.setAttribute("values", `${m.map((row) => `${row.map((v) => v.toFixed(6)).join(" ")} 0 ${t.toFixed(5)}`).join("  ")}  0 0 0 1 0`);
  filter.appendChild(matrix);
  svg.appendChild(filter);
  document.body.appendChild(svg);
  return id;
}

/** For use inside an sRGB blend layer: the color's sRGB levels written as Display P3. */
export function spellInSrgb({ r, g, b, a }: { r: number; g: number; b: number; a: number }): string {
  const f = (v: number) => Number(v.toFixed(5));
  return `color(display-p3 ${f(r)} ${f(g)} ${f(b)}${a < 1 ? ` / ${f(a)}` : ""})`;
}
