import clear from "./clear-light.json";
import regularDarkTint50 from "./regular-dark-t50.json";
import regularLightTint50 from "./regular-light-t50.json";

/**
 * A Liquid Glass material measured from iOS (tools/fit_material.py, then
 * tools/fit_kernel.py). Tables are sampled every `depthStep` pt of depth;
 * displacement starts at the edge, tone tables start `outside` pt outside it.
 */
export type Material = {
  config: string;
  depthStep: number;
  outside: number;
  /** Rim-light falloff with edge angle: weight = |normal.y| ^ anglePower. */
  anglePower: number;
  /** Keyed by the shape's smaller dimension in pt. */
  sizes: Record<string, SizeTables>;
  /** Gaussian widths (pt) for the symmetric frost blur and the glow. */
  blurSigmas: number[];
  glowSigmas: number[];
  /** Light glass glows (bright bleeds into dark): lighten; dark glass the reverse: darken. */
  glowMode: "lighten" | "darken";
  /**
   * What the glow blurs: the frosted backdrop as it lies under the glass
   * (measured on regular light glass), or the refracted image (the older fit,
   * kept where the new one is unmeasured).
   */
  glowSource: "backdrop" | "refracted";
  /** The tone curve's map holds C / this: a material whose C passes what 8 bits around ENCODED_ZERO hold. */
  curveRange?: number;
  /** Softening (pt) applied after the lens. */
  postSigma: number;
  /**
   * Gaussian widths (pt) for the chroma spread. Inside the glass
   * out = tone(luma) + Σ chromaₖ Gₖ(x − luma), with an unblurred term first.
   */
  chromaSigmas: number[];
};

/**
 * The lens as a plain mix, no lighten: `refracted` of the displaced image, the rest of the unrefracted backdrop blurred by `sigma` pt, plus `rounding` (0-1) for what 8-bit composites
 * truncated. `scale` is feDisplacementMap's, for a map undoing the P3 leak (engine/filter.ts), which keeps its levels to about 0.5 +- 0.28. The table's first value reaches `bleed` pt past
 * the outline, where coverage hides it: a map of 1 px per pt otherwise rounds the rim's steep start away.
 */
export type PanelLens = { refracted: number; sigma: number; rounding: number; scale: number; bleed: number };

export type SizeTables = {
  /** Frost weight per entry of `blurSigmas`; the rest stays unblurred. */
  blur: number[];
  /** Glow weight per entry of `glowSigmas`. */
  glow: number[];
  /** How a panel's lens differs (ui/material/panel.ts). */
  panel?: PanelLens;
  /** Chroma weight for the unblurred term, then per entry of `chromaSigmas`. */
  chroma: number[];
  /**
   * Chroma's gain falls with luma, in dark glass (flat sweep, tools/tone): k (1 - this x), x the plain backdrop's luma 0-1.
   * What a constant can't say: over navy a dark button keeps 1.3 of the colour, over pale yellow 0.9.
   */
  chromaFall?: number;
  /**
   * Sampling offset (pt) by depth, along normalize(n + pull (c − p) / half):
   * the inward normal n blended with a pull toward the center c in the
   * shape's unit square (half = its half extents). tools/fit_lens.py.
   */
  displacement: number[];
  /** 0 on glass up to 64pt (smaller side), 1 above. */
  pull: number;
  /**
   * Tone out = B + A x - C x^2 (x and out 0-1, B and C in 0-255) on
   * horizontal edges (|n.y| = 1)...
   */
  A1: number[];
  B1: number[];
  C1: number[];
  /** ...and on vertical edges (|n.y| = 0). */
  A0: number[];
  B0: number[];
  C0: number[];
};

export type GlassScheme = "light" | "dark";

/**
 * iOS's Tint Amount when nothing was ever set (Settings › Appearance › Liquid
 * Glass; UIViewGlassTintAmount in com.apple.UIKit, absent on a fresh device):
 * a fresh sim is pixel for pixel the same as one set to 0.5 (tools/tone).
 */
export const DEFAULT_TINT_AMOUNT = 0.5;

/**
 * Measured materials. Regular light was captured at Tint Amount 0%, 50%, and
 * 100%, regular dark at 0% and 50% (at more than 50% it stays there). Clear
 * glass renders identically in both schemes.
 */
type Measured = { at: number; material: Material | null; load?: () => Promise<{ default: unknown }>; loading?: Promise<void> };

const REGULAR_LIGHT_BY_TINT: Measured[] = [
  { at: 0, material: null, load: () => import("./regular-light.json") },
  { at: 0.5, material: regularLightTint50 as Material },
  { at: 1, material: null, load: () => import("./regular-light-t100.json") },
];
const REGULAR_DARK_BY_TINT: Measured[] = [
  { at: 0, material: null, load: () => import("./regular-dark.json") },
  { at: 0.5, material: regularDarkTint50 as Material },
];
const CLEAR = clear as Material;

let loadedVersion = 0;
const loadListeners = new Set<() => void>();

export const materialsVersion = () => loadedVersion;

export function subscribeMaterials(listener: () => void) {
  loadListeners.add(listener);
  return () => void loadListeners.delete(listener);
}

function ensure(entry: Measured): Material | null {
  if (entry.material || !entry.load) return entry.material;
  entry.loading ??= entry.load().then(
    (module) => {
      entry.material = module.default as Material;
      loadedVersion += 1;
      loadListeners.forEach((listener) => listener());
    },
    (error) => {
      entry.loading = undefined;
      console.error("glass material:", error);
    },
  );
  return null;
}

/**
 * The material for a variant in a color scheme at a Tint Amount (0 = most clear through 1 = most tinted). Between measured tint
 * amounts every table is interpolated linearly. Tables other than the default amount's load on first use: null until they are in
 * (`subscribeMaterials` says when).
 */
export function materialFor(variant: "regular" | "clear", scheme: GlassScheme, tintAmount: number): Material | null {
  if (variant === "clear") return CLEAR;
  const measured = scheme === "dark" ? REGULAR_DARK_BY_TINT : REGULAR_LIGHT_BY_TINT;
  const amount = Math.min(measured[measured.length - 1].at, Math.max(0, tintAmount));
  const upper = measured.findIndex(({ at }) => at >= amount);
  if (upper <= 0) return ensure(measured[0]);
  const high = measured[upper];
  if (amount === high.at) return ensure(high);
  const low = measured[upper - 1];
  const lowMaterial = ensure(low);
  const highMaterial = ensure(high);
  if (!lowMaterial || !highMaterial) return null;
  return blendMaterials(lowMaterial, highMaterial, (amount - low.at) / (high.at - low.at));
}

const blends = new Map<string, Material>();

/** Every table of `a` moved `t` of the way to `b`. Both must share sizes and kernel widths. */
function blendMaterials(a: Material, b: Material, t: number): Material {
  const key = `${a.config}|${b.config}|${t.toFixed(3)}`;
  const cached = blends.get(key);
  if (cached) return cached;
  const mix = (x: number[], y: number[]) =>
    Array.from({ length: Math.max(x.length, y.length) }, (_, i) => {
      const from = x[Math.min(i, x.length - 1)];
      return from + (y[Math.min(i, y.length - 1)] - from) * t;
    });
  const sizes: Record<string, SizeTables> = {};
  for (const [size, tables] of Object.entries(a.sizes)) {
    const other = b.sizes[size];
    sizes[size] = Object.fromEntries(
      Object.entries({ ...other, ...tables }).map(([name]) => {
        const values = tables[name as keyof SizeTables];
        const target = other[name as keyof SizeTables];
        if (name === "chromaFall") return [name, ((values as number) ?? 0) * (1 - t) + ((target as number) ?? 0) * t];
        return [name, typeof values === "number" ? values + ((target as number) - values) * t : mix(values as number[], target as number[])];
      }),
    ) as unknown as SizeTables;
  }
  const blended = { ...a, ...(b.curveRange ? { curveRange: b.curveRange } : null), config: key, sizes };
  blends.set(key, blended);
  return blended;
}
