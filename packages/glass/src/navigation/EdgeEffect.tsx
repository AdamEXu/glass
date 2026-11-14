"use client";

import { type CSSProperties, useId, useMemo } from "react";
import { SrgbFilter } from "../SrgbFilter";
import { parseColor } from "../engine/color";
import { EDGE } from "./metrics";

export type EdgeStyle = "hard" | "soft" | "blur";

/** A mask's stops, evenly over the height, flipped for the bottom edge. */
function gradient(stops: readonly number[], flipped: boolean) {
  const list = stops.map((v, i) => `rgba(0,0,0,${v}) ${((i / (stops.length - 1)) * 100).toFixed(2)}%`);
  return `linear-gradient(${flipped ? "to top" : "to bottom"}, ${list.join(", ")})`;
}

/**
 * `.scrollEdgeEffectStyle`: content under a bar. A variable blur (three masked blurs, cheap against the bar's glass), then the page's background
 * laid over it in sRGB: at a constant alpha with a keyline and a little extra saturation for `hard`, by a gradient for `soft`. `blur`: the variable blur alone
 * over the status bar (large titles at the top).
 *
 * Everything is backdrop filters on siblings, so nothing here may become a backdrop root (no opacity, mask or filter on this box).
 */
export function EdgeEffect({ edge = "top", style, height, background, scheme }: { edge?: "top" | "bottom"; style: EdgeStyle; height: number; background: string; scheme: "light" | "dark" }) {
  const id = `nav-edge-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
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
  return (
    <div aria-hidden="true" className="nav-edge" data-style={style} style={box}>
      {spec.sigmas.map((sigma, i) => {
        const mask = gradient(spec.masks[i], flipped);
        return <span key={i} className="nav-edge__layer" style={{ backdropFilter: `blur(${sigma}px)`, WebkitBackdropFilter: `blur(${sigma}px)`, maskImage: mask, WebkitMaskImage: mask }} />;
      })}
      {style === "blur" ? null : (
        <>
          <svg width="0" height="0" style={{ position: "absolute" }}>
            <SrgbFilter id={id} x="0" y="0" width="100%" height="100%">
              <feColorMatrix type="matrix" values={matrix} />
            </SrgbFilter>
          </svg>
          <span className="nav-edge__layer" style={{ backdropFilter: `url(#${id})`, WebkitBackdropFilter: `url(#${id})`, ...(replayMask ? { maskImage: replayMask, WebkitMaskImage: replayMask } : null) }} />
        </>
      )}
      {style === "hard" ? <span className="nav-edge__keyline" data-edge={edge} style={{ background: EDGE.keyline[scheme] }} /> : null}
    </div>
  );
}
