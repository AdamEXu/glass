/** A CSS color as sRGB channels and alpha, all 0-1. */
export type Rgba = { r: number; g: number; b: number; a: number };

/**
 * Parse a CSS color. Hex and rgb()/rgba() parse anywhere; any other CSS color
 * (names, hsl(), ...) goes through a canvas, so only in the browser.
 */
export function parseColor(value: string): Rgba | null {
  const text = value.trim();
  const hex = /^#([0-9a-f]{3,8})$/i.exec(text)?.[1];
  if (hex && [3, 4, 6, 8].includes(hex.length)) {
    const digits = hex.length <= 4 ? [...hex].map((d) => d + d) : hex.match(/../g)!;
    const [r, g, b, a = 255] = digits.map((d) => Number.parseInt(d, 16));
    return { r: r / 255, g: g / 255, b: b / 255, a: a / 255 };
  }
  const functional = /^rgba?\(([^)]+)\)$/i.exec(text)?.[1];
  if (functional) {
    const parts = functional.split(/[\s,/]+/).filter(Boolean);
    const channel = (part: string) => (part.endsWith("%") ? Number.parseFloat(part) / 100 : Number.parseFloat(part) / 255);
    const alpha = parts[3] === undefined ? 1 : parts[3].endsWith("%") ? Number.parseFloat(parts[3]) / 100 : Number.parseFloat(parts[3]);
    return { r: channel(parts[0]), g: channel(parts[1]), b: channel(parts[2]), a: alpha };
  }
  if (typeof document === "undefined") return null;
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return null;
  context.fillStyle = "#000";
  context.fillStyle = text;
  // The canvas normalizes to #rrggbb or rgba(...).
  return context.fillStyle === text ? null : parseColor(String(context.fillStyle));
}
