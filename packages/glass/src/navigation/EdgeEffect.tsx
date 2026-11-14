"use client";

import { type CSSProperties, useId, useMemo } from "react";
import { parseColor } from "../engine/color";
import { globalId } from "../internal/ids";
import { useGlassRender } from "../internal/settings";
import { SrgbFilter } from "../internal/srgb";
import { EDGE } from "./metrics";

export type EdgeStyle = "hard" | "soft" | "blur";

function gradient(stops: readonly number[], flipped: boolean) {
  const list = stops.map((v, i) => `rgba(0,0,0,${v}) ${((i / (stops.length - 1)) * 100).toFixed(2)}%`);
  return `linear-gradient(${flipped ? "to top" : "to bottom"}, ${list.join(", ")})`;
}

/**
 * Content under a bar: a variable blur (three masked blurs), then the page's background over it in sRGB: at a constant alpha with a keyline and
 * a little extra saturation for `hard`, by a gradient for `soft`. `blur`: the variable blur alone over the status bar.
 *
 * Everything is backdrop filters on siblings, so nothing here may become a backdrop root (no opacity, mask or filter on this box).
 */
export function EdgeEffect({ edge = "top", style, height, background, scheme }: { edge?: "top" | "bottom"; style: EdgeStyle; height: number; background: string; scheme: "light" | "dark" }) {
  const render = useGlassRender();
  const id = globalId(`glass-nav-edge-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`);
  const flipped = edge === "bottom";
  const spec = style === "hard" ? EDGE.hard : EDGE.soft;
  const box = useMemo<CSSProperties>(() => ({ position: "absolute", left: 0, right: 0, height, ...(flipped ? { bottom: 0 } : { top: 0 }), pointerEvents: "none" }), [height, flipped]);
  const bg = parseColor(background) ?? { r: 1, g: 1, b: 1, a: 1 };
  const matrix = useMemo(() => {
    const row = (i: number, c: number) => {
      if (style === "hard") {
        const a = EDGE.hard.replay[scheme];
        const m = EDGE.matrix[i];
        return [m[0] * (1 - a), m[1] * (1 - a), m[2] * (1 - a), 0, m[3] * (1 - a) + a * c + EDGE.lift].join(" ");
      }
      const a = EDGE.soft.replay[scheme][0];
      return [i === 0 ? 1 - a : 0, i === 1 ? 1 - a : 0, i === 2 ? 1 - a : 0, 0, a * c].join(" ");
    };
    return `${row(0, bg.r)} ${row(1, bg.g)} ${row(2, bg.b)} 0 0 0 1 0`;
  }, [style, scheme, bg.r, bg.g, bg.b]);
  const replayMask = style === "soft" ? gradient(EDGE.soft.replay[scheme].map((v) => v / EDGE.soft.replay[scheme][0]), flipped) : undefined;
  if (render === "pending") return null;
  const keyline = style === "hard" ? <span className="glass-nav-edge__keyline" data-edge={edge} style={{ background: EDGE.keyline[scheme] }} /> : null;
  if (render === "opaque" || render === "none") {
    if (style === "blur") return null;
    const solid = style === "soft" ? gradient(EDGE.soft.replay[scheme].map((v) => Math.min(1, (2 * v) / EDGE.soft.replay[scheme][0])), flipped) : undefined;
    return (
      <div aria-hidden="true" className="glass-nav-edge" data-style={style} style={box}>
        <span className="glass-nav-edge__layer" style={{ background, ...(solid ? { maskImage: solid, WebkitMaskImage: solid } : null) }} />
        {keyline}
      </div>
    );
  }
  const frost = render === "frost";
  const veil = `rgba(${Math.round(bg.r * 255)}, ${Math.round(bg.g * 255)}, ${Math.round(bg.b * 255)}, ${style === "hard" ? EDGE.hard.replay[scheme] : EDGE.soft.replay[scheme][0]})`;
  return (
    <div aria-hidden="true" className="glass-nav-edge" data-style={style} style={box}>
      {spec.sigmas.map((sigma, i) => {
        const mask = gradient(spec.masks[i], flipped);
        return <span key={i} className="glass-nav-edge__layer" style={{ backdropFilter: `blur(${sigma}px)`, WebkitBackdropFilter: `blur(${sigma}px)`, maskImage: mask, WebkitMaskImage: mask }} />;
      })}
      {style === "blur" ? null : frost ? (
        <span className="glass-nav-edge__layer" style={{ background: veil, ...(replayMask ? { maskImage: replayMask, WebkitMaskImage: replayMask } : null) }} />
      ) : (
        <>
          <svg width="0" height="0" style={{ position: "absolute" }}>
            <SrgbFilter id={id} x="0" y="0" width="100%" height="100%">
              <feColorMatrix type="matrix" values={matrix} />
            </SrgbFilter>
          </svg>
          <span className="glass-nav-edge__layer" style={{ backdropFilter: `url(#${id})`, WebkitBackdropFilter: `url(#${id})`, ...(replayMask ? { maskImage: replayMask, WebkitMaskImage: replayMask } : null) }} />
        </>
      )}
      {keyline}
    </div>
  );
}
