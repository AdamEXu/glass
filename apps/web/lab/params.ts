import type { GlassShapeProp } from "@adamexu/glass";

export type FixtureParameters = {
  variant: "regular" | "clear" | "identity";
  tint: string | undefined;
  interactive: boolean;
  shape: GlassShapeProp;
  frame: { x: number; y: number; width: number; height: number };
  backdrop: string;
  scheme: "light" | "dark";
  tintAmount: number;
  label: string;
  moving: boolean;
};

export function parseFixtureParameters(query: URLSearchParams): FixtureParameters {
  const number = (key: string, fallback: number) => {
    const value = Number.parseFloat(query.get(key) ?? "");
    return Number.isFinite(value) ? value : fallback;
  };
  const corners = query.get("corner") === "circular" ? "circular" : "continuous";
  const shapeType = query.get("shape") ?? "capsule";
  const variant = query.get("variant");
  const frame = { x: number("x", 51), y: number("y", 798), width: number("w", 300), height: number("h", 52) };
  return {
    variant: variant === "clear" || variant === "identity" ? variant : "regular",
    tint: query.get("tint") ?? undefined,
    interactive: query.get("interactive") === "1",
    shape:
      shapeType === "circle"
        ? "circle"
        : shapeType === "rect"
          ? { radius: number("radius", 16), corners }
          : corners === "circular"
            ? { radius: Math.min(frame.width, frame.height) / 2, corners }
            : "capsule",
    frame,
    backdrop: query.get("backdrop") ?? "stripes",
    scheme: query.get("scheme") === "dark" ? "dark" : "light",
    tintAmount: number("tintAmount", 0.5),
    label: query.get("label") ?? "",
    moving: query.has("margin"),
  };
}
