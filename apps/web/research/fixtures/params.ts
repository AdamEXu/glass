import type { Glass, GlassShape } from "@adamexu/glass";

/**
 * Query parameters of the `/glass` fixture. Same names, defaults, and units as
 * `FixtureParameters` in GlassDemo/Fixtures/Fixture.swift (launch arguments).
 */
export type FixtureParameters = {
  glass: Glass;
  shape: GlassShape;
  frame: { x: number; y: number; width: number; height: number };
  /** `#RRGGBB`, or the name of a PNG in public/backdrops. */
  backdrop: string;
  scheme: "light" | "dark";
  /**
   * Web only: the Liquid Glass Tint Amount (0-1). On iOS it is the system
   * setting, set in Settings before capturing.
   */
  tintAmount: number;
  label: string;
  /** Web only: GlassEffect's fixed `margin` (pt), as moving glass uses. */
  margin: number | undefined;
};

export function parseFixtureParameters(query: URLSearchParams): FixtureParameters {
  const number = (key: string, fallback: number) => {
    const value = Number.parseFloat(query.get(key) ?? "");
    return Number.isFinite(value) ? value : fallback;
  };
  const corner = query.get("corner") === "circular" ? "circular" : "continuous";
  const shapeType = query.get("shape") ?? "capsule";
  const variant = query.get("variant");

  return {
    glass: {
      variant: variant === "clear" || variant === "identity" ? variant : "regular",
      tint: query.get("tint") ?? undefined,
      interactive: query.get("interactive") === "1",
    },
    shape:
      shapeType === "circle"
        ? { type: "circle" }
        : shapeType === "rect"
          ? { type: "rect", cornerRadius: number("radius", 16), style: corner }
          : { type: "capsule", style: corner },
    frame: { x: number("x", 51), y: number("y", 798), width: number("w", 300), height: number("h", 52) },
    backdrop: query.get("backdrop") ?? "stripes",
    scheme: query.get("scheme") === "dark" ? "dark" : "light",
    tintAmount: number("tintAmount", 0.5),
    label: query.get("label") ?? "",
    margin: query.has("margin") ? number("margin", 12) : undefined,
  };
}

/** A fixture's flat backdrop as CSS: `#RRGGBB` as it is, `p3#RRGGBB` as Display P3; null for the name of a PNG. */
export function flatBackdrop(backdrop: string): string | null {
  if (backdrop.startsWith("#")) return backdrop;
  if (!backdrop.startsWith("p3#")) return null;
  const level = (at: number) => (parseInt(backdrop.slice(at, at + 2), 16) / 255).toFixed(5);
  return `color(display-p3 ${level(3)} ${level(5)} ${level(7)})`;
}
