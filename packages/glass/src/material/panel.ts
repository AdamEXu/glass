import { isStockMaterial, markStockMaterial, type Material, type PanelLens, type SizeTables } from "./index";
import lens from "./panel-lens.json";

/**
 * Big panels (alerts, dialogs, popovers, menus, sheets) on iOS 27.2, phase shifted at 160, 80 and 40 pt periods (tools/panelglass). What regular glass's tables, fit on bars and ramps, don't say:
 * - The lens depends on depth alone from a smaller side of about 135 pt, whatever the panel, size or radius, in both schemes, with no split between colours: 42 pt at 1 pt in, 9 at 8.
 *   Below that it scales with the smaller side (popovers of 68, 73, 94).
 * - The kernel is a plain mix, with no lighten: REFRACTED of the frost displaced, the rest of it unrefracted and blurred WIDE more. Fits the first harmonic deep inside and the phase across the rim
 *   at all three periods. The lighten's kernels, past a weight of 1 and reading the unrefracted image, cancelled the refracted one (phase at P = 40: 2 pt where iOS has 20) and
 *   rectified the difference into a band up to 20 levels bright inside the rim.
 */
const REFRACTED = 0.3;
const WIDE = 14;
/** Frost: the σ 8 kernel and a tenth of σ 32 (material's `blurSigmas`). */
const FROST = [0, 0, 0.6, 0.3, 0, 0.1, 0];
const FROST_SMALL = [0, 0.3, 0.5, 0.2, 0, 0, 0];
const MAP_SCALE = 160;
const BLEED = 3;
const NO_GLOW = [0, 0, 0, 0, 0, 0];

const LENS_SIZES = [68, 73, 94, 135] as const;

function lensFor(size: number): number[] {
  const upper = LENS_SIZES.find((s) => s >= size);
  if (!upper) return lens[135];
  const at = LENS_SIZES.indexOf(upper);
  if (at === 0 || upper === size) return lens[upper];
  const lower = LENS_SIZES[at - 1];
  const t = (size - lower) / (upper - lower);
  return lens[upper].map((value, i) => lens[lower][i] + (value - lens[lower][i]) * t);
}

const panels = new WeakMap<Material, Map<number, Material>>();

/** `rounding`: see PanelLens; tone tables fit on solids through the lighten lose this much without it (tools/panelglass/solids.py). */
export function panelGlass(material: Material, rounding = 0): Material {
  let byRounding = panels.get(material);
  if (!byRounding) panels.set(material, (byRounding = new Map()));
  let panel = byRounding.get(rounding);
  if (panel) return panel;
  const sizes: Record<string, SizeTables> = {};
  const lensOf: PanelLens = { refracted: REFRACTED, sigma: WIDE, rounding, scale: MAP_SCALE, bleed: BLEED };
  // Below 66 pt it stays regular glass: an edit menu's capsule, a menu's first frames.
  for (const [size, tables] of Object.entries(material.sizes)) {
    sizes[size] = Number(size) >= 66 ? { ...tables, displacement: lensFor(Number(size)), blur: Number(size) < 135 ? FROST_SMALL : FROST, glow: NO_GLOW, panel: lensOf } : tables;
  }
  const derived = { ...material, config: `${material.config}-panel`, sizes };
  panel = isStockMaterial(material) ? markStockMaterial(derived) : derived;
  byRounding.set(rounding, panel);
  return panel;
}
