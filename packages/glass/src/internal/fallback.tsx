import type { CSSProperties, RefObject } from "react";
import type { GlassScheme } from "../material";

/**
 * Glass without a lens, for browsers whose backdrop filters can't run the glass: one CSS blur under a veil. The veil and
 * gain match the measured tone at the center of the glass (out = veil + (1 - alpha) * gain * backdrop), the blur is the
 * frost's dominant radius (larger glass frosts more), and saturation restores the chroma the veil takes out.
 */
type Frost = { blur: number; saturate: number; gain: number; veil: [number, number, number, number] };

const lerpAt = (points: [number, number][], at: number) => {
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    if (at <= x1) return y0 + ((y1 - y0) * (Math.max(at, x0) - x0)) / (x1 - x0);
  }
  return points[points.length - 1][1];
};

function frost(variant: "regular" | "clear", scheme: GlassScheme, tintAmount: number, size: number): Frost {
  if (variant === "clear") return { blur: 2, saturate: 1.1, gain: 1.09, veil: [255, 255, 255, 0.125] };
  const blur = lerpAt(scheme === "dark" ? [[0, 3], [0.5, 8]] : [[0, 3], [0.5, 8], [1, 14]], tintAmount) * lerpAt([[24, 0.8], [60, 1], [200, 1.5]], size);
  if (scheme === "dark") return { blur, saturate: 1.6, gain: 1, veil: [100, 100, 100, 0.32] };
  return { blur, saturate: 1.8, gain: 1, veil: [255, 255, 255, lerpAt([[0, 0.39], [0.5, 0.52], [1, 0.7]], tintAmount)] };
}

const OPAQUE = { light: "rgb(246, 246, 246)", dark: "rgb(38, 38, 40)" };
const HAIRLINE = { light: "inset 0 0 0 0.5px rgba(0, 0, 0, 0.12)", dark: "inset 0 0 0 0.5px rgba(255, 255, 255, 0.14)" };
const RIM = {
  light: "inset 0 1px 1px -0.5px rgba(255, 255, 255, 0.75), inset 0 -1px 1px -0.5px rgba(255, 255, 255, 0.45), inset 0 0 0 0.5px rgba(255, 255, 255, 0.35)",
  dark: "inset 0 1px 1px -0.5px rgba(255, 255, 255, 0.3), inset 0 -1px 1px -0.5px rgba(255, 255, 255, 0.16), inset 0 0 0 0.5px rgba(255, 255, 255, 0.12)",
};

const tintLayer = (tint: string, alpha: number) => {
  const mix = `color-mix(in srgb, ${tint} ${Math.round(alpha * 100)}%, transparent)`;
  return `linear-gradient(${mix}, ${mix})`;
};

export function fallbackStyle(render: "frost" | "opaque", variant: "regular" | "clear" | "identity", scheme: GlassScheme, tintAmount: number, tint: string | undefined, size: number): CSSProperties | null {
  if (variant === "identity") return null;
  if (render === "opaque") {
    return { backgroundColor: OPAQUE[scheme], backgroundImage: tint ? tintLayer(tint, 1) : undefined, boxShadow: HAIRLINE[scheme] };
  }
  const { blur, saturate, gain, veil } = frost(variant, scheme, tintAmount, size);
  const filter = `blur(${Number(blur.toFixed(1))}px) saturate(${saturate})${gain === 1 ? "" : ` brightness(${gain})`}`;
  const tintAlpha = variant === "clear" ? 0.6 : scheme === "dark" ? 0.9 : 0.85;
  return {
    backdropFilter: filter,
    WebkitBackdropFilter: filter,
    backgroundColor: `rgba(${veil.join(", ")})`,
    backgroundImage: tint ? tintLayer(tint, tintAlpha) : undefined,
    boxShadow: RIM[scheme],
  };
}

export function FallbackGlow({ layerRef, radius }: { layerRef: RefObject<HTMLDivElement | null>; radius: number }) {
  return (
    <div ref={layerRef} aria-hidden="true" className="glass-effect__highlight glass-effect__highlight--over" style={{ borderRadius: radius }}>
      <div className="glass-effect__glow" />
    </div>
  );
}
