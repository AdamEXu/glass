"use client";

import { Glass, GlassProvider } from "@adamexu/glass";
import { useSearchParams } from "next/navigation";
import { parseFixtureParameters } from "./params";

export function GlassFixture() {
  const p = parseFixtureParameters(useSearchParams());
  const { frame, backdrop } = p;
  const isColor = backdrop.startsWith("#");
  const position = { position: "absolute", left: frame.x, top: frame.y } as const;

  return (
    <main
      data-scheme={p.scheme}
      style={{ position: "fixed", inset: 0, overflow: "hidden", background: isColor ? backdrop : "red", colorScheme: p.scheme }}
    >
      {isColor ? null : (
        // eslint-disable-next-line @next/next/no-img-element
        <img alt="" src={`/backdrops/${backdrop}.png`} width={402} height={874} style={{ position: "absolute", left: 0, top: 0 }} />
      )}
      <GlassProvider scheme={p.scheme} tintAmount={p.tintAmount}>
        {p.variant === "identity" ? (
          <div className="glass-effect" data-ready="true" style={{ ...position, width: frame.width, height: frame.height }}>
            {p.label}
          </div>
        ) : (
          <Glass variant={p.variant} tint={p.tint} interactive={p.interactive} shape={p.shape} width={frame.width} height={frame.height} moving={p.moving} style={position}>
            {p.label}
          </Glass>
        )}
      </GlassProvider>
    </main>
  );
}
