import type { Material, PanelLens, SizeTables } from "./index";
import lens from "./panel-lens.json";

/**
 * Big panels (alerts, dialogs, popovers, menus, sheets), measured on iOS where regular glass's tables don't apply:
 * - From a smaller side of about 135 pt the lens depends on depth alone, whatever the panel, size, radius or scheme.
 *   Below that it scales with the smaller side.
 * - The kernel is a plain mix with no lighten: REFRACTED of the frost displaced, the rest unrefracted and blurred WIDE
 *   more. The lighten kernels of regular glass cancel the refraction on panels and leave a bright band inside the rim.
 */
const REFRACTED = 0.3;
const WIDE = 14;
/** Weights over the material's `blurSigmas`. */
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

const panels = new WeakMap<Material, Material>();

/** `rounding`: see PanelLens. */
export function panelGlass(material: Material, rounding = 0): Material {
  let panel = panels.get(material);
  if (panel) return panel;
  const sizes: Record<string, SizeTables> = {};
  const lensOf: PanelLens = { refracted: REFRACTED, sigma: WIDE, rounding, scale: MAP_SCALE, bleed: BLEED };
  // Below 66 pt it stays regular glass (an edit menu's capsule, a menu's first frames).
  for (const [size, tables] of Object.entries(material.sizes)) {
    sizes[size] = Number(size) >= 66 ? { ...tables, displacement: lensFor(Number(size)), blur: Number(size) < 135 ? FROST_SMALL : FROST, glow: NO_GLOW, panel: lensOf } : tables;
  }
  panels.set(material, (panel = { ...material, config: `${material.config}-panel`, sizes }));
  return panel;
}
