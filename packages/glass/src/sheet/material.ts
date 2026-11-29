import { DEFAULT_TINT_AMOUNT, type GlassScheme, markStockMaterial, type Material, materialFor, type SizeTables } from "../material";
import { panelGlass } from "../material/panel";

/**
 * A sheet's glass at rest: the panel glass at Tint Amount 50%, its tone (out = B + A x - C x², levels) moved by the quadratic that takes it
 * to the sim's over gray solids (tools/tone, a medium sheet, deep inside). A sheet is its own tone in light: 133 over black like other
 * glass, but 231 over white where an alert reaches 254. Rim tables move with it.
 */
const SHIFT: Record<GlassScheme, { dB: number; dA: number; dC: number }> = {
  light: { dB: -3.01, dA: -0.0743, dC: -15.56 },
  dark: { dB: 2.11, dA: 0.012, dC: 2.25 },
};

const made = new Map<string, Material>();

export function sheetMaterial(scheme: GlassScheme, tintAmount = DEFAULT_TINT_AMOUNT): Material {
  const key = `${scheme}|${tintAmount}`;
  const cached = made.get(key);
  if (cached) return cached;
  const base = panelGlass(materialFor("regular", scheme, tintAmount));
  const { dB, dA, dC } = SHIFT[scheme];
  const add = (values: number[], by: number) => values.map((v) => v + by);
  const sizes: Record<string, SizeTables> = {};
  for (const [size, t] of Object.entries(base.sizes)) {
    sizes[size] = { ...t, A0: add(t.A0, dA), A1: add(t.A1, dA), B0: add(t.B0, dB), B1: add(t.B1, dB), C0: add(t.C0, dC), C1: add(t.C1, dC) };
  }
  const material = markStockMaterial({ ...base, config: `${base.config}-sheet`, sizes, curveRange: Math.max(base.curveRange ?? 1, scheme === "dark" ? 1.3 : 1.2) });
  made.set(key, material);
  return material;
}
