"use client";

import { useSearchParams } from "next/navigation";
import { GlassEffect } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import { parseFixtureParameters } from "./params";

/** Web side of the iOS `FixtureView`: one piece of glass over a backdrop. */
export function GlassFixture() {
  const parameters = parseFixtureParameters(useSearchParams());
  const { frame, backdrop } = parameters;
  const isColor = backdrop.startsWith("#");

  return (
    <main
      data-scheme={parameters.scheme}
      style={{
        position: "fixed",
        inset: 0,
        overflow: "hidden",
        background: isColor ? backdrop : "red",
        colorScheme: parameters.scheme,
      }}
    >
      {isColor ? null : (
        // eslint-disable-next-line @next/next/no-img-element -- drawn 1:1, never resized
        <img
          alt=""
          src={`/backdrops/${backdrop}.png`}
          width={402}
          height={874}
          style={{ position: "absolute", left: 0, top: 0 }}
        />
      )}
      <GlassProvider scheme={parameters.scheme} tintAmount={parameters.tintAmount}>
        <GlassEffect
          glass={parameters.glass}
          shape={parameters.shape}
          width={frame.width}
          height={frame.height}
          margin={parameters.margin}
          style={{ position: "absolute", left: frame.x, top: frame.y }}
        >
          {parameters.label}
        </GlassEffect>
      </GlassProvider>
    </main>
  );
}
