import { filterSpace, P3_TO_SRGB, SRGB_TO_P3 } from "../engine/colorSpace";
import { edgeDistance } from "../engine/shape";
import { runJob } from "../engine/pool";
import { globalId } from "../internal/ids";
import { encodePng, thumbShadeImage } from "../engine/thumbLens";
import tone from "./lens-tone.json";

/**
 * The segmented control's lifted selection, measured on iOS, the same in light and dark. Tables are by depth, per 0.5 pt of
 * the lifted lens (44 tall).
 * - `outward`: the field; still 0.5 at the spine, so a line along it is cut.
 * - `along`, `across`: how far red and blue part from green, in x and y.
 * - lens-tone.json, by depth and the direction of the rim's normal: `K` is light added in inverse proportion to the luma,
 *   `R`, `G`, `B` are signed levels added whatever the backdrop (the rim line outside the lens, the thin film inside it).
 * - `gain`: K's middle, past the table.
 */
export const SEGMENTED_OPTICS = {
  outward: [-0.5, -0.05, 0.75, 1.3, 1.9, 2.3, 2.85, 3.3, 4.1, 4.35, 4.2, 4.03, 3.82, 3.69, 3.44, 3.32, 3.13, 3.02, 2.87, 2.74, 2.6, 2.49, 2.36, 2.26, 2.11, 2.03, 1.92, 1.8, 1.66, 1.61, 1.49, 1.39, 1.3, 1.24, 1.16, 1.1, 1.01, 0.95, 0.87, 0.8, 0.76, 0.69, 0.6, 0.53, 0.5],
  along: [2.75, 2.3, 1.85, 1.7, 1.55, 1.4, 1.27, 1.15, 1.03, 0.92, 0.8, 0.68, 0.58, 0.46, 0.34, 0.23, 0.14, 0],
  across: [0.88, 0.85, 0.9, 0.9, 0.94, 0.9, 0.86, 0.8, 0.72, 0.64, 0.57, 0.48, 0.39, 0.32, 0.25, 0.16, 0.09, 0],
  gain: [64, 36, 14, 9, 7, 5.5, 4, 3.5, 3, 2, 2, 1.3, 1, 0.8, 0.6, 0.3, 0],
  shade: { amount: 0.057, shift: 6.53, inset: 1.05, sigmaOut: 3.63, sigmaIn: 4.25 },
  soft: 0.16,
  copyStrip: 8.9,
  copyFrom: 5.5,
  copyTo: 13,
  /** x, y: the channels part mostly along the top and bottom rims. */
  rimSoft: [0.7, 0.2],
  bandFrom: 6,
  bandTo: 9.5,
  /** Lines also bow: x is pushed out by this many pt at the end of the rim, per fraction of the half width, `bowSpine` of that on the spine. */
  bow: 2.81,
  bowSpine: 0.3,
  bowEnd: 0.7,
  corner: 0.22,
};
export type SegmentedOptics = typeof SEGMENTED_OPTICS;

export const LENS_LIFT_W = 24;
export const LENS_LIFT_H = 16;
export const SEGMENTED_BOX = { pad: 8, bleed: 2, shade: 26 };
export const MAP_SCALE = 24;
const GAIN_SCALE = 80;
const FIELD_DSF = 1.5;
/** Wider than this (pt), the field's images drop to 1 px/pt: at 1.5 a 512 pt lens held a drag to ~84 fps. */
const WIDE_LENS = 400;
const WIDE_FIELD_DSF = 1;

const read = (table: number[], step: number, depth: number) => {
  if (depth <= 0) return table[0];
  const x = depth / step;
  const i = Math.floor(x);
  if (i >= table.length - 1) return table[table.length - 1];
  return table[i] + (table[i + 1] - table[i]) * (x - i);
};

export type SegmentedMaps = { width: number; height: number; redX: string; redY: string; greenX: string; greenY: string; blueX: string; blueY: string; copyRedX: string; copyRedY: string; copyGreenX: string; copyGreenY: string; copyBlueX: string; copyBlueY: string; band: string; gain: string; filmR: string; filmG: string; filmB: string; shade: { light: string; dark: string } };
export type SegmentedMapRequest = { width: number; height: number; optics: SegmentedOptics; density: number };

export function fieldAt(x: number, y: number, width: number, height: number, optics: SegmentedOptics, lens: ReturnType<typeof edgeDistance>) {
  const { distance, nx, ny } = lens(x, y);
  const depth = -distance;
  if (depth <= 0) return { gx: 0, gy: 0, tx: 0, ax: 0, ay: 0, depth };
  // Weaker round the corners: sin^2(2 theta) of the normal.
  const t = read(optics.outward, 0.5, depth) * (1 - optics.corner * (2 * nx * ny) ** 2);
  const straight = width / 2 - height / 2;
  const along = Math.max(-straight, Math.min(straight, x)) / (width / 2);
  const bow = optics.bow * along * (optics.bowSpine + ((1 - optics.bowSpine) * Math.abs(y)) / (height / 2));
  return { gx: t * nx + bow * (1 - optics.bowEnd * Math.abs(nx)), gy: t * ny, tx: t * nx, ax: read(optics.along, 0.5, depth) * ny, ay: read(optics.across, 0.5, depth) * nx, depth };
}

function toneAt(table: number[][], depth: number, nx: number, ny: number) {
  const a = (Math.atan2(-ny, nx) * 180) / Math.PI;
  const u = (a + 180) / tone.angleStep;
  const i = Math.floor(u) % table.length;
  const i2 = (i + 1) % table.length;
  const fa = u - Math.floor(u);
  const v = (depth - tone.depthFrom) / tone.depthStep;
  const row = table[0].length;
  if (v < -0.5 || v > row - 0.5) return 0;
  const j = Math.max(0, Math.min(row - 1, Math.floor(v)));
  const j2 = Math.min(row - 1, j + 1);
  const fd = Math.max(0, Math.min(1, v - j));
  const at = (k: number) => table[k][j] + (table[k][j2] - table[k][j]) * fd;
  return at(i) + (at(i2) - at(i)) * fa;
}

/**
 * For depths in the point outside the rim on a 2x screen: iOS snaps the hairline to two whole pixels, darker than the 3x
 * table's blurred row shows.
 */
function hairline(table: number[][], nx: number, ny: number) {
  const a = (Math.atan2(-ny, nx) * 180) / Math.PI;
  const u = (a + 180) / tone.angleStep;
  const i = Math.floor(u) % table.length;
  const i2 = (i + 1) % table.length;
  const fa = u - Math.floor(u);
  const row = (k: number) => tone.G[k].slice(0, 6).reduce((best, v, j, g) => (v < g[best] ? j : best), 0);
  const value = table[i][row(i)] + (table[i2][row(i2)] - table[i][row(i)]) * fa;
  return value * (1.15 + 0.35 * Math.abs(nx));
}

function grayMaps(width: number, height: number, optics: SegmentedOptics, density: number) {
  const { pad, bleed } = SEGMENTED_BOX;
  const W = width + 2 * pad + 2 * bleed;
  const H = height + 2 * pad + 2 * bleed;
  const lens = edgeDistance({ halfWidth: width / 2, halfHeight: height / 2, radius: height / 2, continuous: false });
  const grid = (dsf: number, count: number, each: (x: number, y: number, o: number, images: ImageData[]) => void) => {
    const pw = Math.round(W * dsf);
    const ph = Math.round(H * dsf);
    const images = Array.from({ length: count }, () => new ImageData(pw, ph));
    for (let j = 0; j < ph; j++) {
      const y = (j + 0.5) / dsf - H / 2;
      for (let i = 0; i < pw; i++) each((i + 0.5) / dsf - W / 2, y, 4 * (j * pw + i), images);
    }
    return images;
  };
  const gray = (image: ImageData, o: number, level: number, alpha = 255) => {
    image.data[o] = image.data[o + 1] = image.data[o + 2] = level;
    image.data[o + 3] = alpha;
  };
  const put = (image: ImageData, o: number, v: number) => gray(image, o, Math.round(255 * (0.5 + v / MAP_SCALE)));
  // The field is smooth, and a filter's images go to the GPU process whole: at 3x a 226 pt lens cost 40 fps.
  const fields = grid(width > WIDE_LENS ? WIDE_FIELD_DSF : FIELD_DSF, 13, (x, y, o, images) => {
    const { gx, gy, ax, ay, depth } = fieldAt(x, y, width, height, optics, lens);
    put(images[0], o, gx + ax);
    put(images[1], o, gy + ay);
    put(images[2], o, gx);
    put(images[3], o, gy);
    put(images[4], o, gx - ax);
    put(images[5], o, gy - ay);
    const copy = depth > 0 ? copyPull(depth, optics) : 0;
    // iOS's copy doesn't spread labels up and down about the spine as a radial pull would.
    const { nx: cx, ny: normalY } = lens(x, y);
    const cy = normalY * normalY * normalY;
    const part = 0.7 * Math.min(1, Math.max(0, (optics.copyFrom - depth) / optics.copyFrom));
    put(images[6], o, -cx * copy + ax * part);
    put(images[7], o, -cy * copy + ay * part);
    put(images[8], o, -cx * copy);
    put(images[9], o, -cy * copy);
    put(images[10], o, -cx * copy - ax * part);
    put(images[11], o, -cy * copy - ay * part);
    // The band where the channels part, softened later: iOS's spectrum is continuous, here it's three samples.
    const band = depth <= 0 ? 0 : Math.min(1, Math.max(0, (optics.bandTo - depth) / (optics.bandTo - optics.bandFrom)));
    gray(images[12], o, 255, Math.round(255 * band));
  });
  // At the screen's own density: resampled, the rim's hairline washes out.
  const rims = grid(density, 4, (x, y, o, images) => {
    const { distance, nx, ny } = lens(x, y);
    const depth = -distance;
    // Signed levels on gray: grays survive Chrome's colour management.
    const film = (table: number[][]) => (density < 3 && depth < 0 && depth > -1 ? hairline(table, nx, ny) : toneAt(table, depth, nx, ny));
    gray(images[0], o, Math.round(128 + film(tone.R)));
    gray(images[1], o, Math.round(128 + film(tone.G)));
    gray(images[2], o, Math.round(128 + film(tone.B)));
    const table = depth < 5.5 ? toneAt(tone.K, depth, nx, ny) : read(optics.gain, 0.5, depth);
    gray(images[3], o, depth > 0 ? Math.round((255 * table) / GAIN_SCALE) : 0);
  });
  return [...fields, ...rims];
}

/**
 * How far in along the normal the labels' copy samples. It doesn't bend as the glass does: from the rim to `copyFrom` it
 * shows a strip `copyStrip` pt in, stretched, easing into 1:1 by `copyTo`.
 */
function copyPull(depth: number, optics: SegmentedOptics) {
  const { copyStrip: strip, copyFrom: from, copyTo: to } = optics;
  if (depth >= to) return 0;
  if (depth <= from) return strip - depth;
  const u = (depth - from) / (to - from);
  const source = strip + (to - strip) * u * u * (3 - 2 * u);
  return Math.max(0, source - depth);
}

export async function encodeSegmentedMaps({ width, height, optics, density }: SegmentedMapRequest): Promise<SegmentedMaps> {
  const { shade } = SEGMENTED_BOX;
  const images = grayMaps(width, height, optics, density);
  const none = { from: 0, to: 0, alpha: 0 };
  const shadeImage = thumbShadeImage(width, height, shade, optics.shade, none);
  const urls = await Promise.all([...images, shadeImage].map(encodePng));
  const [redX, redY, greenX, greenY, blueX, blueY, copyRedX, copyRedY, copyGreenX, copyGreenY, copyBlueX, copyBlueY, band, filmR, filmG, filmB, gainUrl, shadeUrl] = urls;
  return { width, height, redX, redY, greenX, greenY, blueX, blueY, copyRedX, copyRedY, copyGreenX, copyGreenY, copyBlueX, copyBlueY, band, filmR, filmG, filmB, gain: gainUrl, shade: { light: shadeUrl, dark: shadeUrl } };
}

const cache = new Map<string, Promise<SegmentedMaps>>();
export function segmentedMaps(width: number, height = 44, optics: SegmentedOptics = SEGMENTED_OPTICS): Promise<SegmentedMaps> {
  const density = Math.max(1, Math.min(3, Math.ceil(window.devicePixelRatio)));
  const key = `${width}x${height}@${density}`;
  const known = cache.get(key);
  if (known) return known;
  const made = runJob("segmentedLens", { width, height, optics, density }, { urgent: true }).result;
  cache.set(key, made);
  return made;
}

const SVG = "http://www.w3.org/2000/svg";
const filters = new Map<string, string>();
let defs: SVGSVGElement | null = null;
const bends = new Map<string, Element[]>();

function defsRoot() {
  if (!defs) {
    defs = document.createElementNS(SVG, "svg");
    defs.setAttribute("class", "glass-segmented__defs");
    defs.setAttribute("aria-hidden", "true");
    document.body.appendChild(defs);
  }
  return defs;
}

function builder(id: string, width: number, height: number) {
  const filter = document.createElementNS(SVG, "filter");
  const attrs = (el: Element, values: Record<string, string | number>) => {
    for (const [key, value] of Object.entries(values)) el.setAttribute(key, String(value));
  };
  attrs(filter, { id, x: 0, y: 0, width, height, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
  const { bleed } = SEGMENTED_BOX;
  const add = (name: string, values: Record<string, string | number>) => {
    const el = document.createElementNS(SVG, name);
    attrs(el, values);
    filter.appendChild(el);
    return el;
  };
  const image = (href: string, result: string) => add("feImage", { href, x: -bleed, y: -bleed, width: width + 2 * bleed, height: height + 2 * bleed, preserveAspectRatio: "none", result });
  /** Maps stay gray and are merged in the filter: Chrome converts a displacement map to P3 before reading it, so x and y would leak. */
  const map = (x: string, y: string, tag: string, p3: boolean, shift = 0) => {
    image(x, `${tag}X`);
    image(y, `${tag}Y`);
    add("feColorMatrix", { in: `${tag}X`, type: "matrix", values: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0 1", result: `${tag}R` });
    add("feColorMatrix", { in: `${tag}Y`, type: "matrix", values: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 0 1", result: `${tag}G` });
    add("feComposite", { in: `${tag}R`, in2: `${tag}G`, operator: "arithmetic", k2: 1, k3: 1, result: `${tag}RG` });
    add("feColorMatrix", { in: `${tag}RG`, type: "matrix", values: `1 0 0 0 ${shift}  0 1 0 0 ${shift}  0 0 0 0 0.5  0 0 0 0 1`, result: p3 ? `${tag}Encoded` : `${tag}Map` });
    if (p3) add("feColorMatrix", { in: `${tag}Encoded`, "color-interpolation-filters": "linearRGB", type: "matrix", values: P3_TO_SRGB, result: `${tag}Map` });
    return `${tag}Map`;
  };
  return { filter, add, image, map };
}

const CHANNELS = ["1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0", "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0", "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"];

export function glassFilterUrl(maps: SegmentedMaps, scheme: "light" | "dark"): string {
  void scheme; // The same in light and dark.
  const p3 = filterSpace() === "p3";
  const { pad } = SEGMENTED_BOX;
  const id = globalId(`glass-segmented-${maps.width}x${maps.height}${p3 ? "-p3" : ""}`);
  const known = filters.get(id);
  if (known) return known;
  const width = maps.width + 2 * pad;
  const height = maps.height + 2 * pad;
  const { filter, add, image, map } = builder(id, width, height);
  const displaced: Element[] = [];
  // Green twice, half a device pixel apart: Chrome's displacement takes the nearest pixel, so straight edges wobble by a whole one, and the eye reads edges mostly in green.
  const half = 0.5 / window.devicePixelRatio / MAP_SCALE;
  const pairs = [["red", maps.redX, maps.redY], ["green", maps.greenX, maps.greenY], ["blue", maps.blueX, maps.blueY]] as const;
  pairs.forEach(([tag, x, y], k) => {
    // Red and blue halfway between green's two, or thin lines get coloured edges all over the lens.
    const samples = tag === "green" ? ([["a", 0], ["b", half]] as const) : ([["a", half / 2]] as const);
    for (const [sample, shift] of samples) {
      const m = map(x, y, `${tag}${sample}`, p3, shift);
      displaced.push(add("feDisplacementMap", { in: "SourceGraphic", in2: m, scale: MAP_SCALE, xChannelSelector: "R", yChannelSelector: "G", result: `${tag}${sample}Bent` }));
    }
    if (tag === "green") add("feComposite", { in: `${tag}aBent`, in2: `${tag}bBent`, operator: "arithmetic", k2: 0.5, k3: 0.5, result: `${tag}Mean` });
    add("feColorMatrix", { in: tag === "green" ? `${tag}Mean` : `${tag}aBent`, type: "matrix", values: CHANNELS[k], result: `${tag}Only` });
  });
  add("feComposite", { in: "redOnly", in2: "greenOnly", operator: "arithmetic", k2: 1, k3: 1, result: "redGreen" });
  add("feComposite", { in: "redGreen", in2: "blueOnly", operator: "arithmetic", k2: 1, k3: 1, result: "sharp" });
  add("feGaussianBlur", { in: "sharp", stdDeviation: SEGMENTED_OPTICS.soft, edgeMode: "duplicate", result: "bent" });
  if (p3) add("feColorMatrix", { in: "bent", "color-interpolation-filters": "linearRGB", type: "matrix", values: P3_TO_SRGB, result: "levels" });
  // Luma read off the backdrop itself, not the bent result: a result used twice is evaluated twice, and that chain is most of the filter's passes.
  if (p3) add("feColorMatrix", { in: "SourceGraphic", "color-interpolation-filters": "linearRGB", type: "matrix", values: P3_TO_SRGB, result: "plain" });
  add("feColorMatrix", { in: p3 ? "plain" : "SourceGraphic", type: "matrix", values: "-0.2126 -0.7152 -0.0722 0 1  -0.2126 -0.7152 -0.0722 0 1  -0.2126 -0.7152 -0.0722 0 1  0 0 0 0 1", result: "inverse" });
  image(maps.gain, "gain");
  add("feComposite", { in: "gain", in2: "inverse", operator: "arithmetic", k1: GAIN_SCALE / 255, result: "light" });
  add("feComposite", { in: p3 ? "levels" : "bent", in2: "light", operator: "arithmetic", k2: 1, k3: 1, result: "lit" });
  // Film levels are signed around mid-gray; k4 takes the 0.5 back off.
  image(maps.filmR, "filmRImage");
  image(maps.filmG, "filmGImage");
  image(maps.filmB, "filmBImage");
  add("feColorMatrix", { in: "filmRImage", type: "matrix", values: CHANNELS[0], result: "filmROnly" });
  add("feColorMatrix", { in: "filmGImage", type: "matrix", values: CHANNELS[1], result: "filmGOnly" });
  add("feColorMatrix", { in: "filmBImage", type: "matrix", values: CHANNELS[2], result: "filmBOnly" });
  add("feComposite", { in: "filmROnly", in2: "filmGOnly", operator: "arithmetic", k2: 1, k3: 1, result: "filmRG" });
  add("feComposite", { in: "filmRG", in2: "filmBOnly", operator: "arithmetic", k2: 1, k3: 1, result: "film" });
  add("feComposite", { in: "lit", in2: "film", operator: "arithmetic", k2: 1, k3: 1, k4: -128 / 255, result: "ringed" });
  if (p3) add("feColorMatrix", { in: "ringed", "color-interpolation-filters": "linearRGB", type: "matrix", values: SRGB_TO_P3 });
  defsRoot().appendChild(filter);
  const url = `url(#${id})`;
  bends.set(url, displaced);
  filters.set(id, url);
  return url;
}

/** The rim's softness is a layer of its own, masked to the band: one blur reading the glass would evaluate the whole glass filter twice. */
export function rimFilterUrl(): string {
  const id = globalId("glass-segmented-rim");
  const known = filters.get(id);
  if (known) return known;
  const filter = document.createElementNS(SVG, "filter");
  filter.setAttribute("id", id);
  filter.setAttribute("color-interpolation-filters", "sRGB");
  const blur = document.createElementNS(SVG, "feGaussianBlur");
  blur.setAttribute("stdDeviation", SEGMENTED_OPTICS.rimSoft.join(" "));
  blur.setAttribute("edgeMode", "duplicate");
  filter.appendChild(blur);
  defsRoot().appendChild(filter);
  const url = `url(#${id})`;
  filters.set(id, url);
  return url;
}

/**
 * Static: the labels move under it. Each channel has its own coverage, which one alpha can't hold, so it comes out opaque
 * over paper the labels' opposite, and the layer blends: multiply, or screen on dark.
 */
export function copyFilterUrl(maps: SegmentedMaps, scheme: "light" | "dark"): string {
  const p3 = filterSpace() === "p3";
  const { pad } = SEGMENTED_BOX;
  const id = globalId(`glass-segmented-copy-${maps.width}x${maps.height}-${scheme}${p3 ? "-p3" : ""}`);
  const known = filters.get(id);
  if (known) return known;
  const { filter, add, map } = builder(id, maps.width + 2 * pad, maps.height + 2 * pad);
  // Coverage from alpha alone (labels are black or white), so no paper is drawn and evaluated three times.
  const coverage = (k: number) => {
    const row = (n: number) => (n === k ? (scheme === "light" ? "0 0 0 -1 1" : "0 0 0 1 0") : "0 0 0 0 0");
    return `${row(0)}  ${row(1)}  ${row(2)}  0 0 0 0 1`;
  };
  const pairs = [["red", maps.copyRedX, maps.copyRedY], ["green", maps.copyGreenX, maps.copyGreenY], ["blue", maps.copyBlueX, maps.copyBlueY]] as const;
  pairs.forEach(([tag, x, y], k) => {
    const m = map(x, y, tag, p3);
    add("feDisplacementMap", { in: "SourceGraphic", in2: m, scale: MAP_SCALE, xChannelSelector: "R", yChannelSelector: "G", result: `${tag}Bent` });
    add("feColorMatrix", { in: `${tag}Bent`, type: "matrix", values: coverage(k), result: `${tag}Only` });
  });
  add("feComposite", { in: "redOnly", in2: "greenOnly", operator: "arithmetic", k2: 1, k3: 1, result: "redGreen" });
  add("feComposite", { in: "redGreen", in2: "blueOnly", operator: "arithmetic", k2: 1, k3: 1, k4: 0 });
  defsRoot().appendChild(filter);
  const url = `url(#${id})`;
  filters.set(id, url);
  return url;
}

/** Call only while the strength changes: a static filter costs least, and attribute changes per frame rebuild it. */
export function setLensField(url: string, mapScale: number, strength: number) {
  const text = (Math.round(mapScale * Math.min(1, strength) * 4) / 4).toFixed(2);
  for (const el of bends.get(url) ?? []) if (el.getAttribute("scale") !== text) el.setAttribute("scale", text);
}
