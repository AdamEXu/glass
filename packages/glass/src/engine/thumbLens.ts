import { filterSpace, P3_TO_SRGB, SRGB_TO_P3 } from "./colorSpace";
import { edgeDistance } from "./shape";

const DSF = 3;

const read = (table: number[], step: number, depth: number) => {
  if (depth <= 0) return table[0];
  const x = depth / step;
  const i = Math.floor(x);
  if (i >= table.length - 1) return table[table.length - 1];
  return table[i] + (table[i + 1] - table[i]) * (x - i);
};

const capsule = (width: number, height: number) => edgeDistance({ halfWidth: width / 2, halfHeight: height / 2, radius: height / 2, continuous: false });

export type ThumbBox = { width: number; height: number; pad: number; bleed: number };

/** Gray so that Chrome doesn't colour-manage it. `gain` is sampled every 0.5 pt of depth. */
export function thumbGainImage({ width: w, height: h, pad, bleed }: ThumbBox, gain: number[], gainScale: number): ImageData {
  const W = w + 2 * pad + 2 * bleed;
  const H = h + 2 * pad + 2 * bleed;
  const pw = Math.round(W * DSF);
  const ph = Math.round(H * DSF);
  const lens = capsule(w, h);
  const image = new ImageData(pw, ph);
  for (let j = 0; j < ph; j++) {
    const y = (j + 0.5) / DSF - H / 2;
    for (let i = 0; i < pw; i++) {
      const x = (i + 0.5) / DSF - W / 2;
      const o = 4 * (j * pw + i);
      const level = Math.round((255 * read(gain, 0.5, -lens(x, y).distance)) / gainScale);
      image.data[o] = image.data[o + 1] = image.data[o + 2] = level;
      image.data[o + 3] = 255;
    }
  }
  return image;
}

export type ThumbShade = { amount: number; shift: number; inset: number; sigmaOut: number; sigmaIn: number };
export type ThumbOutline = { from: number; to: number; alpha: number };

export function thumbShadeImage(w: number, h: number, margin: number, s: ThumbShade, { from, to, alpha }: ThumbOutline): ImageData {
  const W = w + 2 * margin;
  const H = h + 2 * margin;
  const pw = Math.round(W * DSF);
  const ph = Math.round(H * DSF);
  const lens = capsule(w, h);
  const ring = capsule(w - 2 * s.inset, h - 2 * s.inset);
  const image = new ImageData(pw, ph);
  const half = 0.5 / DSF;
  for (let j = 0; j < ph; j++) {
    const y = (j + 0.5) / DSF - H / 2;
    for (let i = 0; i < pw; i++) {
      const x = (i + 0.5) / DSF - W / 2;
      const depth = -lens(x, y).distance;
      const u = -ring(x, y - s.shift).distance;
      const shade = 1 - s.amount * Math.exp(-(u * u) / (2 * (u < 0 ? s.sigmaOut : s.sigmaIn) ** 2));
      const cover = Math.max(0, Math.min(depth + half, to) - Math.max(depth - half, from)) * DSF;
      image.data[4 * (j * pw + i) + 3] = Math.round(255 * (1 - shade * (1 - alpha * Math.min(1, cover))));
    }
  }
  return image;
}

export async function encodePng(image: ImageData): Promise<string> {
  if (typeof OffscreenCanvas === "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d")!.putImageData(image, 0, 0);
    return canvas.toDataURL("image/png");
  }
  const canvas = new OffscreenCanvas(image.width, image.height);
  canvas.getContext("2d")!.putImageData(image, 0, 0);
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/png;base64,${btoa(binary)}`;
}

/** `overX`/`overY` and `smallX`/`smallY`: optional second and third fields to blend toward mid-swell; omit them to skip their cost. */
export type ThumbMaps = { mapX: string; mapY: string; overX?: string; overY?: string; smallX?: string; smallY?: string; gain: string };
export type ThumbFilterSpec = {
  /** Without the display space's suffix, which this adds. */
  id: string;
  defsClass: string;
  width: number;
  height: number;
  bleed: number;
  maps: ThumbMaps;
  mapScale: number;
  gainScale: number;
  soft: number;
  /**
   * Chrome converts a displacement map's colours into a P3 display's space before reading them, so the x channel leaks
   * into y and back (only grays survive). This converts the map the other way first, with blue at mid gray to stay in
   * gamut; maps must then keep to about 0.22..0.78.
   */
  mapInverse?: boolean;
};

const SVG = "http://www.w3.org/2000/svg";
const filters = new Map<string, string>();
const defsByClass = new Map<string, SVGSVGElement>();
/** Scaled per frame only during a swell: a static filter costs least. */
const displacements = new Map<string, Element[]>();

/** `sx`, `sy`: the filter's drawn scale, which also scales its displacement. */
export function setThumbField(url: string, mapScale: number, strength: number, overshoot: number, sx: number, sy: number, small = 0) {
  const scale = (mapScale * strength) / ((sx + sy) / 2);
  const text = (Math.round(scale * 8) / 8).toFixed(3);
  const over = Math.round(overshoot * 16) / 16;
  const less = Math.round(small * 16) / 16;
  for (const el of displacements.get(url) ?? []) {
    if (el.tagName === "feDisplacementMap") {
      if (el.getAttribute("scale") !== text) el.setAttribute("scale", text);
      continue;
    }
    // "...Blend" mixes the rest field with the others; "...Side" mixes the second with the third (only one is ever in use).
    const side = el.getAttribute("result")!.endsWith("Side");
    const [k2, k3] = side ? [over, less] : el.getAttribute("in2")!.endsWith("Side") ? [1 - over - less, 1] : [1 - over, over];
    if (el.getAttribute("k2") !== String(k2) || el.getAttribute("k3") !== String(k3)) {
      el.setAttribute("k2", String(k2));
      el.setAttribute("k3", String(k3));
    }
  }
}

export function thumbFilter({ id: base, defsClass, width, height, bleed, maps, mapScale, gainScale, soft, mapInverse = false }: ThumbFilterSpec): string {
  const p3 = filterSpace() === "p3";
  const id = `${base}${p3 ? "-p3" : ""}`;
  const known = filters.get(id);
  if (known) return known;
  let defs = defsByClass.get(defsClass);
  if (!defs) {
    defs = document.createElementNS(SVG, "svg");
    defs.setAttribute("class", defsClass);
    defs.setAttribute("aria-hidden", "true");
    document.body.appendChild(defs);
    defsByClass.set(defsClass, defs);
  }
  const filter = document.createElementNS(SVG, "filter");
  const attrs = (el: Element, values: Record<string, string | number>) => {
    for (const [key, value] of Object.entries(values)) el.setAttribute(key, String(value));
  };
  attrs(filter, { id, x: 0, y: 0, width, height, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
  const url = `url(#${id})`;
  const bends: Element[] = [];
  displacements.set(url, bends);
  const add = (name: string, values: Record<string, string | number>) => {
    const el = document.createElementNS(SVG, name);
    attrs(el, values);
    filter.appendChild(el);
    if (name === "feDisplacementMap" || /(Blend|Side)$/.test(values.result?.toString() ?? "")) bends.push(el);
  };
  const image = (href: string, result: string) => add("feImage", { href, x: -bleed, y: -bleed, width: width + 2 * bleed, height: height + 2 * bleed, preserveAspectRatio: "none", result });
  // Two samples half a device pixel apart: Chrome's displacement takes the nearest pixel, so straight edges wobble by a
  // whole one where iOS samples smoothly. Each has its own map images since a result used twice is evaluated twice anyway.
  const half = 0.5 / window.devicePixelRatio / mapScale;
  for (const [name, shift] of [["a", 0], ["b", half]] as const) {
    const map = (x: string, y: string, tag: string) => {
      image(x, `${name}${tag}X`);
      image(y, `${name}${tag}Y`);
      add("feColorMatrix", { in: `${name}${tag}X`, type: "matrix", values: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0 1", result: `${name}${tag}R` });
      add("feColorMatrix", { in: `${name}${tag}Y`, type: "matrix", values: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 0 1", result: `${name}${tag}G` });
      add("feComposite", { in: `${name}${tag}R`, in2: `${name}${tag}G`, operator: "arithmetic", k2: 1, k3: 1, result: `${name}${tag}` });
    };
    map(maps.mapX, maps.mapY, "Rest");
    if (maps.overX && maps.overY) {
      map(maps.overX, maps.overY, "Over");
      let other = `${name}Over`;
      if (maps.smallX && maps.smallY) {
        map(maps.smallX, maps.smallY, "Small");
        add("feComposite", { in: `${name}Over`, in2: `${name}Small`, operator: "arithmetic", k2: 0, k3: 0, result: `${name}Side` });
        other = `${name}Side`;
      }
      add("feComposite", { in: `${name}Rest`, in2: other, operator: "arithmetic", k2: 1, k3: other.endsWith("Side") ? 1 : 0, result: `${name}Blend` });
    }
    add("feColorMatrix", { in: maps.overX ? `${name}Blend` : `${name}Rest`, type: "matrix", values: `1 0 0 0 ${shift}  0 1 0 0 ${shift}  0 0 ${mapInverse ? "0 0 0.5" : "1 0 0"}  0 0 0 0 1`, result: mapInverse && p3 ? `${name}Encoded` : `${name}Map` });
    if (mapInverse && p3) add("feColorMatrix", { in: `${name}Encoded`, "color-interpolation-filters": "linearRGB", type: "matrix", values: P3_TO_SRGB, result: `${name}Map` });
    add("feDisplacementMap", { in: "SourceGraphic", in2: `${name}Map`, scale: mapScale, xChannelSelector: "R", yChannelSelector: "G", result: `${name}Bent` });
  }
  add("feComposite", { in: "aBent", in2: "bBent", operator: "arithmetic", k2: 0.5, k3: 0.5, result: "sharp" });
  add("feGaussianBlur", { in: "sharp", stdDeviation: soft, edgeMode: "duplicate", result: "bent" });
  if (p3) add("feColorMatrix", { in: "bent", "color-interpolation-filters": "linearRGB", type: "matrix", values: P3_TO_SRGB, result: "levels" });
  add("feColorMatrix", { in: p3 ? "levels" : "bent", type: "matrix", values: "-0.2126 -0.7152 -0.0722 0 1  -0.2126 -0.7152 -0.0722 0 1  -0.2126 -0.7152 -0.0722 0 1  0 0 0 0 1", result: "inverse" });
  image(maps.gain, "gain");
  add("feComposite", { in: "gain", in2: "inverse", operator: "arithmetic", k1: gainScale / 255, result: "light" });
  add("feComposite", { in: p3 ? "levels" : "bent", in2: "light", operator: "arithmetic", k2: 1, k3: 1, result: "lit" });
  if (p3) add("feColorMatrix", { in: "lit", "color-interpolation-filters": "linearRGB", type: "matrix", values: SRGB_TO_P3 });
  defs.appendChild(filter);
  filters.set(id, url);
  return url;
}
