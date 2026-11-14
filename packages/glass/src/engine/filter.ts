import type { Material } from "../material";
import type { Rgba } from "./color";
import { type ChannelMap, ENCODED_ZERO, type MapChannel, type MaterialMaps } from "./maps";
import { type FilterSpace, filterSpace, P3_TO_SRGB, SRGB_TO_P3 } from "./colorSpace";
import { tintMatrix } from "./tint";

/**
 * The material runs as stacked backdrop filters in the same box, each seeing the page with the ones before it applied:
 * frost, then lens and glow, then tone, chroma and tint. Chrome evaluates a filter graph as a tree (a result used twice
 * is computed twice, with everything under it), so a single filter would re-run the blurs dozens of times a frame;
 * split at the results used more than once, each stage's heavy work runs once.
 *
 * Each stage changes only the inside of the shape, so the next still sees the plain backdrop outside it: the glow and
 * chroma blurs, which reach a little past the edge, read the plain backdrop there rather than its frosted version.
 */
export type Stage = "frost" | "lens" | "finish" | "tint";

export const stagesFor = (maps: MaterialMaps): Stage[] => [...(maps.blur.length ? (["frost", "lens", "finish"] as const) : (["lens", "finish"] as const)), ...(maps.tintLayer ? (["tint"] as const) : [])];

/** Built as DOM and cloned from a shared template: a glass's filters are hundreds of elements. */
export function glassFilters(id: string, material: Material, maps: MaterialMaps, tint: Rgba | Rgba[] | null, width: number, height: number): SVGSVGElement {
  const tints = Array.isArray(tint) ? tint : tint ? [tint] : [];
  const space = filterSpace();
  const key = `${space}|${material.config}|${tints.map((t) => `${t.r},${t.g},${t.b},${t.a}`).join(";")}|${width}|${height}`;
  let byKey = templates.get(maps);
  if (!byKey) templates.set(maps, (byKey = new Map()));
  let template = byKey.get(key);
  if (!template) {
    template = el("svg", { "aria-hidden": "true", width: "0", height: "0" }, ...stagesFor(maps).map((stage) => glassStage(stage, material, maps, tints, width, height, space))) as SVGSVGElement;
    byKey.set(key, template);
  }
  const svg = template.cloneNode(true) as SVGSVGElement;
  stagesFor(maps).forEach((stage, i) => (svg.children[i].id = `${id}-${stage}`));
  return svg;
}

const templates = new WeakMap<MaterialMaps, Map<string, SVGSVGElement>>();

export function tintStageFilter(id: string, material: Material, maps: MaterialMaps, tint: Rgba, width: number, height: number): SVGSVGElement {
  const svg = el("svg", { "aria-hidden": "true", width: "0", height: "0" }, glassStage("tint", material, maps, [tint], width, height, filterSpace())) as SVGSVGElement;
  svg.children[0].id = id;
  return svg;
}

type Child = Element | null | false | Child[];

function el(tag: string, attributes: Record<string, string | number | undefined>, ...children: Child[]): Element {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) if (value !== undefined) element.setAttribute(name, String(value));
  const add = (child: Child) => {
    if (Array.isArray(child)) child.forEach(add);
    else if (child) element.appendChild(child);
  };
  children.forEach(add);
  return element;
}

const box = (b: { x: number; y: number; width: number; height: number }) => ({ x: b.x, y: b.y, width: b.width, height: b.height });

const STAGE_CHANNELS: Record<Stage, MapChannel[]> = {
  frost: ["cover"],
  lens: ["lensX", "lensY", "cover"],
  finish: ["cover", "gain", "offset", "curve"],
  tint: ["cover"],
};

/**
 * Every step runs in sRGB like iOS. Arithmetic composites clamp to 0-1 after each primitive, so every intermediate is
 * kept inside that range and only the last clamp matters.
 *
 * On a P3 display the stage reads the backdrop converted to sRGB ("source") and converts what it draws back. The finish
 * tones the backdrop outside the shape too (outline, shadow), so its whole box goes through sRGB at 8 bits and saturated
 * pixels past the outline can come back a level or two off. Passing them through exactly would need the finish's
 * result twice (which Chrome evaluates twice) or a fourth layer.
 */
function glassStage(stage: Stage, material: Material, maps: MaterialMaps, tints: Rgba[], width: number, height: number, space: FilterSpace): Element {
  const p3 = space === "p3";
  const source = p3 ? "source" : "SourceGraphic";
  const toDisplay: ToDisplay = (input, result) => (p3 ? [linearMatrix(SRGB_TO_P3, input, result), result] : [null, input]);
  const tintChannels = stage === (maps.tintLayer ? "tint" : "finish") ? Array.from({ length: maps.tints }, (_, i) => `tint${i}`) : [];
  return el(
    "filter",
    {
      x: "0",
      y: "0",
      width,
      height,
      filterUnits: "userSpaceOnUse",
      primitiveUnits: "userSpaceOnUse",
      "color-interpolation-filters": "sRGB",
    },
    [...STAGE_CHANNELS[stage], ...tintChannels].map((channel) => channelPrimitives(channel, maps.channels[channel])),
    el("feColorMatrix", { in: "cover", type: "matrix", values: maps.coverAlphaMatrix, result: "maskAlpha" }),
    p3 ? linearMatrix(P3_TO_SRGB, "SourceGraphic", "source") : null,
    stage === "frost"
      ? frostStage(maps, source, toDisplay)
      : stage === "lens"
        ? lensStage(material, maps, source, toDisplay)
        : stage === "tint"
          ? [el("feColorMatrix", { in: "cover", type: "matrix", values: maps.coverMatrix, result: "mask" }), blendTints(tints, maps, material, source), p3 ? linearMatrix(SRGB_TO_P3) : null]
          : [finishStage(material, maps, tints, source), p3 ? linearMatrix(SRGB_TO_P3) : null],
  );
}

const linearMatrix = (values: string, input?: string, result?: string) =>
  el("feColorMatrix", { in: input, "color-interpolation-filters": "linearRGB", type: "matrix", values, result });

type ToDisplay = (input: string, result: string) => [Child, string];

function channelPrimitives(name: string, map: ChannelMap): Child[] {
  const level = (value: number) => `rgb(${value}, ${value}, ${value})`;
  return [
    el("feFlood", { "flood-color": level(map.fill), result: `${name}Fill` }),
    map.interiors.map((interior, i) => el("feFlood", { "flood-color": level(interior.level), ...box(interior.box), "data-owner": interior.owner, result: `${name}Interior${i ? i : ""}` })),
    map.pieces.map((piece, i) => [
      el("feImage", { href: piece.image, ...box(piece.box), preserveAspectRatio: "none", "data-owner": piece.owner, "data-slot": piece.slot, "data-channel": piece.slot === undefined ? undefined : name, result: `${name}Piece${i}` }),
      piece.tile ? el("feTile", { in: `${name}Piece${i}`, ...box(piece.tile), "data-owner": piece.owner, result: `${name}Tile${i}` }) : null,
    ]),
    el(
      "feMerge",
      { result: name },
      el("feMergeNode", { in: `${name}Fill` }),
      map.interiors.map((_, i) => el("feMergeNode", { in: `${name}Interior${i ? i : ""}` })),
      map.pieces.map((piece, i) => el("feMergeNode", { in: piece.tile ? `${name}Tile${i}` : `${name}Piece${i}` })),
    ),
  ];
}

function frostStage(maps: MaterialMaps, source: string, toDisplay: ToDisplay): Child[] {
  const frost = blurAverage("frost", source, maps.blur);
  const shown = toDisplay("frostedInside", "frostedShown");
  return [
    frost.steps,
    el("feComposite", { in: frost.result!, in2: source, operator: "arithmetic", k2: frost.total, k3: 1 - frost.total, result: "frosted" }),
    el("feComposite", { in: "frosted", in2: "maskAlpha", operator: "in", result: "frostedInside" }),
    shown[0],
    el("feComposite", { in: shown[1], in2: "SourceGraphic", operator: "over" }),
  ];
}

/**
 * Glow: lighten (darken for dark glass) of the refracted image and (1 - Σ w) refracted + Σ wᵢ blurᵢ(glow source). As
 * measured on iOS, the glow blurs the unrefracted backdrop (what surrounds a pixel on screen, not what its lens shows).
 */
function lensStage(material: Material, maps: MaterialMaps, source: string, toDisplay: ToDisplay): Child[] {
  const glow = blurAverage("glow", material.glowSource === "refracted" ? "displaced" : source, maps.glow);
  const composite = (attributes: Record<string, string | number>) => el("feComposite", attributes);
  const shown = toDisplay("glowedInside", "glowedShown");
  const undoLeak = Boolean(maps.panel) && source === "source";
  return [
    el("feColorMatrix", { in: "lensX", type: "matrix", values: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0 1", result: "lensR" }),
    el("feColorMatrix", { in: "lensY", type: "matrix", values: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 0 1", result: "lensG" }),
    composite({ in: "lensR", in2: "lensG", operator: "arithmetic", k2: 1, k3: 1, result: "lensMap" }),
    // Chrome converts a coloured map into a P3 display's space before reading it, so x and y leak into each other: convert it the other way first.
    undoLeak ? [el("feColorMatrix", { in: "lensMap", type: "matrix", values: "1 0 0 0 0  0 1 0 0 0  0 0 0 0 0.5  0 0 0 0 1", result: "lensEncoded" }), linearMatrix(P3_TO_SRGB, "lensEncoded", "lensInverse")] : null,
    el("feDisplacementMap", { in: source, in2: undoLeak ? "lensInverse" : "lensMap", scale: maps.scale, xChannelSelector: "R", yChannelSelector: "G", result: "displaced" }),
    glow.steps,
    maps.panel
      ? [
          el("feGaussianBlur", { in: source, stdDeviation: maps.panel.sigma, edgeMode: "duplicate", result: "wideRaw" }),
          el("feColorMatrix", { in: "wideRaw", type: "matrix", values: OPAQUE, result: "wide" }),
          composite({ in: "displaced", in2: "wide", operator: "arithmetic", k2: maps.panel.refracted, k3: 1 - maps.panel.refracted, k4: maps.panel.rounding, result: "glowed" }),
        ]
      : null,
    // lighten as displaced + max(Σw (blur - displaced), 0), relying on arithmetic composites clamping at 0 (darken:
    // the mirror). feBlend's lighten makes Chrome copy the stacked backdrop filters' targets many times over.
    maps.panel
      ? null
      : glow.result
        ? material.glowMode === "lighten"
        ? [
            composite({ in: glow.result, in2: "displaced", operator: "arithmetic", k2: glow.total, k3: -glow.total, result: "glowGain" }),
            composite({ in: "glowGain", in2: "displaced", operator: "arithmetic", k2: 1, k3: 1, result: "glowed" }),
          ]
        : [
            composite({ in: "displaced", in2: glow.result, operator: "arithmetic", k2: glow.total, k3: -glow.total, result: "glowLoss" }),
            composite({ in: "displaced", in2: "glowLoss", operator: "arithmetic", k2: 1, k3: -1, result: "glowed" }),
          ]
      : el("feOffset", { in: "displaced", result: "glowed" }),
    composite({ in: "glowed", in2: "maskAlpha", operator: "in", result: "glowedInside" }),
    shown[0],
    composite({ in: shown[1], in2: "SourceGraphic", operator: "over" }),
  ];
}

function finishStage(material: Material, maps: MaterialMaps, tints: Rgba[], source: string): Child[] {
  const chroma = blurAverage("chroma", "chromaSharp", maps.chroma);
  const composite = (attributes: Record<string, string | number>) => el("feComposite", attributes);
  const curveRange = maps.coding.curveRange ?? 1;
  return [
    el("feColorMatrix", { in: "cover", type: "matrix", values: maps.coverMatrix, result: "mask" }),
    el("feGaussianBlur", { in: source, stdDeviation: material.postSigma, edgeMode: "duplicate", result: "refracted" }),

    el("feColorMatrix", { in: source, type: "matrix", values: chromaMatrix(1), result: "chromaSharp" }),
    chroma.steps,
    chroma.result
      ? el("feGaussianBlur", { in: chroma.result, stdDeviation: material.postSigma, edgeMode: "duplicate", result: "chromaRefracted" })
      : el("feFlood", { "flood-color": "rgb(128, 128, 128)", result: "chromaRefracted" }),

    el("feColorMatrix", { in: "refracted", type: "matrix", values: `${LUMA_ROW} ${LUMA_ROW} ${LUMA_ROW} 0 0 0 1 0`, result: "luma" }),
    composite({ in: "luma", in2: "maskAlpha", operator: "in", result: "lumaInside" }),
    composite({ in: "lumaInside", in2: source, operator: "over", result: "toneInput" }),

    // gain × x - curve × x² + offset
    composite({ in: "toneInput", in2: "gain", operator: "arithmetic", k1: maps.coding.gainRange, result: "scaled" }),
    // x² by table: arithmetic(x, x) would evaluate x's whole graph twice (Chrome does not share a result between uses).
    el(
      "feComponentTransfer",
      { in: "toneInput", result: "squared" },
      el("feFuncR", { type: "table", tableValues: SQUARES }),
      el("feFuncG", { type: "table", tableValues: SQUARES }),
      el("feFuncB", { type: "table", tableValues: SQUARES }),
    ),
    composite({ in: "squared", in2: "curve", operator: "arithmetic", k1: -1, k2: ENCODED_ZERO, k4: ENCODED_ZERO, result: "bend" }),
    composite({ in: "scaled", in2: "bend", operator: "arithmetic", k2: 1, k3: curveRange, k4: -ENCODED_ZERO * curveRange, result: "bent" }),
    composite({
      in: "bent",
      in2: "offset",
      operator: "arithmetic",
      k2: 1,
      k3: maps.coding.offsetRange,
      k4: -maps.coding.toneOffset * maps.coding.offsetRange,
      result: "toned",
    }),

    composite({ in: "chromaRefracted", in2: "mask", operator: "arithmetic", k1: 1, k3: -ENCODED_ZERO, k4: ENCODED_ZERO, result: "chromaInside" }),
    maps.chromaFall
      ? [
          el("feColorMatrix", { in: source, type: "matrix", values: `${LUMA_ROW} ${LUMA_ROW} ${LUMA_ROW} 0 0 0 1 0`, result: "chromaLuma" }),
          composite({ in: "chromaInside", in2: "chromaLuma", operator: "arithmetic", k1: -maps.chromaFall, k2: 1, k3: maps.chromaFall * ENCODED_ZERO, result: "chromaFallen" }),
        ]
      : null,
    composite({
      in: "toned",
      in2: maps.chromaFall ? "chromaFallen" : "chromaInside",
      operator: "arithmetic",
      k2: 1,
      k3: chroma.total / CHROMA_SCALE,
      k4: (-ENCODED_ZERO * chroma.total) / CHROMA_SCALE,
      result: "untinted",
    }),

    maps.tintLayer ? el("feOffset", { in: "untinted" }) : blendTints(tints, maps, material, "untinted"),
  ];
}

const blendTints = (tints: Rgba[], maps: MaterialMaps, material: Material, input: string): Child =>
  maps.tints > 0 ? tintBlend(tints, maps.tints, material.config, input) : tints[0] && tints[0].a > 0 ? tintBlend([tints[0]], 0, material.config, input) : el("feOffset", { in: input });

function tintBlend(tints: Rgba[], weighted: number, config: string, input: string): Child[] {
  const composite = (attributes: Record<string, string | number>) => el("feComposite", attributes);
  const steps: Child[] = [];
  let current = input;
  tints.forEach((tint, i) => {
    if (!(tint.a > 0) || (weighted && i >= weighted)) return;
    const last = i === tints.length - 1 || (weighted > 0 && i === weighted - 1);
    const mask = weighted ? `tintMask${i}` : "mask";
    if (weighted) steps.push(composite({ in: "mask", in2: `tint${i}`, operator: "arithmetic", k1: 1, result: mask }));
    steps.push(
      el("feColorMatrix", { in: current, type: "matrix", values: tintMatrix(tint, LUMA, config.startsWith("regular-dark") ? "dark" : "light"), result: `tinted${i}` }),
      composite({ in: `tinted${i}`, in2: mask, operator: "arithmetic", k1: tint.a, result: `tintInside${i}` }),
      composite({ in: current, in2: mask, operator: "arithmetic", k1: -tint.a, k2: 1, result: `tintRest${i}` }),
      composite({ in: `tintInside${i}`, in2: `tintRest${i}`, operator: "arithmetic", k2: 1, k3: 1, ...(last ? {} : { result: `tintedUpTo${i}` }) }),
    );
    current = `tintedUpTo${i}`;
  });
  return steps.length ? steps : [el("feOffset", { in: input })];
}

/** Chrome truncates table outputs to 8 bits, so each entry sits half a step up to round instead. */
const SQUARES = Array.from({ length: 256 }, (_, level) => Math.min(1, (Math.round((level / 255) ** 2 * 255) + 0.5) / 255).toFixed(5)).join(" ");

const OPAQUE = "1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0 1";

const LUMA = [0.213, 0.715, 0.072];
const LUMA_ROW = `${LUMA.join(" ")} 0 0`;
/** Chroma is carried at this scale around ENCODED_ZERO: |x - luma| ≤ 0.93 fits the 0-1 clamp with the least 8-bit loss. */
const CHROMA_SCALE = 0.5;

function chromaMatrix(gain: number): string {
  const scale = CHROMA_SCALE * gain;
  const rows = [0, 1, 2].map((channel) =>
    [...LUMA.map((weight, i) => scale * ((i === channel ? 1 : 0) - weight)), 0, ENCODED_ZERO].join(" "),
  );
  return `${rows.join("  ")}  0 0 0 1 0`;
}

/** A convex running mean, so partial sums never clip; the caller rescales by `total`. */
function blurAverage(prefix: string, input: string, blurs: { std: number; weight: number }[]) {
  const steps: Element[] = [];
  let total = 0;
  let result: string | null = null;
  blurs.forEach((blur, index) => {
    const blurred = blur.std > 0 ? `${prefix}Blur${index}` : input;
    if (blur.std > 0) {
      const raw = `${blurred}Raw`;
      steps.push(el("feGaussianBlur", { in: input, stdDeviation: blur.std, edgeMode: "duplicate", result: raw }));
      // Chrome blurs in transparent black past the filter region; forcing alpha to 1 keeps the unpremultiplied
      // color, the average of the backdrop that is there.
      steps.push(el("feColorMatrix", { in: raw, type: "matrix", values: OPAQUE, result: blurred }));
    }
    const next = total + blur.weight;
    const average = `${prefix}Average${index}`;
    steps.push(
      result
        ? el("feComposite", { in: result, in2: blurred, operator: "arithmetic", k2: total / next, k3: blur.weight / next, result: average })
        : el("feOffset", { in: blurred, result: average }),
    );
    result = average;
    total = next;
  });
  return { steps, result, total };
}
