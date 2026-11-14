"use client";

import { GlassProvider } from "@adamexu/glass";
import { type ReactNode, useRef } from "react";
import { useTheme } from "../../theme";
import { useNear } from "../../ui/useNear";

export function Phone({ title, wide = false, idiom = "phone", children }: { title: string; wide?: boolean; idiom?: "phone" | "pad"; children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const near = useNear(frame);
  const { scheme, tintAmount } = useTheme();
  return (
    <div ref={frame} className={`doc-phone${wide ? " doc-phone--wide" : ""}`}>
      {near ? (
        <GlassProvider scheme={scheme} tintAmount={tintAmount} idiom={idiom}>
          {children}
        </GlassProvider>
      ) : (
        <div className="doc-phone__placeholder">{title}</div>
      )}
    </div>
  );
}

const TILES = ["#ff5a1f", "#2b55ff", "#ffcf33", "#18b56b", "#ff8fb1", "#121211", "#d9d7cf", "#2b55ff", "#ff5a1f", "#18b56b", "#ffcf33", "#ff8fb1"];

export function DemoPage({ title, offset = 0 }: { title: string; offset?: number }) {
  return (
    <div className="doc-page">
      <span className="doc-page__title">{title}</span>
      <div className="doc-page__grid">
        {TILES.map((_, i) => (
          <div key={i} className="doc-tile">
            <span className="doc-tile__art" style={{ background: TILES[(i + offset) % TILES.length] }} />
            <span>Item {i + 1}</span>
            <span className="doc-tile__sub">{title}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
