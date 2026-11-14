"use client";

import { GlassEffect, SegmentedPicker } from "@adamexu/glass";
import { useRef, useState } from "react";
import { useBoxSize } from "../ui/useBoxSize";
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
  const [variant, setVariant] = useState<"regular" | "clear">("clear");
  const sizer = useRef<HTMLDivElement>(null);
  const size = useBoxSize(sizer);
  return (
    <section className="section" aria-labelledby="compare-title">
      <div className="wrap">
        <SectionHead id="compare-title" index="01" kicker="Refraction, not blur" title={<>A blur smears. Glass&nbsp;bends.</>}>
          <p>
            A CSS backdrop blur averages what is behind it. The glass displaces it: edges curve at the rim, light gathers along the top, the middle stays
            legible. Same backdrop, same shape, side by side.
          </p>
        </SectionHead>
        <div className="compare">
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
              <div ref={sizer} data-snap className="compare__glass">
                {size ? <GlassEffect glass={{ variant }} shape={{ type: "capsule" }} width={size.width} height={size.height} /> : null}
              </div>
            </div>
            <figcaption>
              <span className="mono">{variant === "clear" ? '<GlassEffect glass={{ variant: "clear" }} />' : "<GlassEffect />"}</span>
              <span>@adamexu/glass</span>
            </figcaption>
          </figure>
        </div>
        <p className="compare__fallback">This browser cannot draw the glass. Open the page in Chrome, Edge or Arc to see the refraction.</p>
        <div className="compare__switch">
          <SegmentedPicker
            aria-label="Glass variant"
            fixed
            segments={[
              { value: "clear", label: "Clear" },
              { value: "regular", label: "Regular" },
            ]}
            selection={variant}
            onChange={setVariant}
          />
        </div>
      </div>
    </section>
  );
}
