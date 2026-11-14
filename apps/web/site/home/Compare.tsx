"use client";

import { Glass, GlassSurface, SegmentedControl } from "@adamexu/glass";
import { useState } from "react";
import { SectionHead } from "../ui/SectionHead";

function Backdrop() {
  return (
    <div className="compare__art" aria-hidden="true">
      <span className="compare__disc" />
      <span className="compare__bars" />
      <span className="compare__word">Refract</span>
    </div>
  );
}

export function Compare() {
  const [variant, setVariant] = useState<"regular" | "clear">("regular");
  return (
    <section className="section" aria-labelledby="compare-title">
      <div className="wrap">
        <SectionHead id="compare-title" index="01" kicker="Refraction, not blur" title={<>A blur smears. Glass&nbsp;bends.</>}>
          <p>
            A CSS backdrop blur averages what is behind it. The glass displaces it: edges curve at the rim, light gathers along the top, the middle stays legible. Same
            backdrop, same shape, side by side.
          </p>
        </SectionHead>
        <GlassSurface rigid className="compare">
          <figure className="compare__panel">
            <div className="compare__stage">
              <Backdrop />
              <div className="compare__css" />
            </div>
            <figcaption>
              <span className="mono">backdrop-filter: blur(14px)</span>
              <span>CSS</span>
            </figcaption>
          </figure>
          <figure className="compare__panel">
            <div className="compare__stage">
              <Backdrop />
              <Glass className="compare__glass" variant={variant} />
            </div>
            <figcaption>
              <span className="mono">{variant === "clear" ? '<Glass variant="clear" />' : "<Glass />"}</span>
              <span>@adamexu/glass</span>
            </figcaption>
          </figure>
        </GlassSurface>
        <p className="compare__fallback">This browser draws the frosted fallback on both sides. Open the page in Chrome, Edge or Arc to see the refraction.</p>
        <div className="compare__switch">
          <SegmentedControl
            aria-label="Glass variant"
            hug
            items={[
              { value: "regular", label: "Regular" },
              { value: "clear", label: "Clear" },
            ]}
            value={variant}
            onValueChange={setVariant}
          />
        </div>
      </div>
    </section>
  );
}
