"use client";

import { Glass, GlassProvider } from "@adamexu/glass";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Scene } from "./Scene";

export function AutoSizeLab() {
  const query = useSearchParams();
  const scheme = query.get("scheme") === "dark" ? "dark" : "light";
  const [width, setWidth] = useState(Number(query.get("w")) || 360);
  const [animated, setAnimated] = useState(false);
  return (
    <GlassProvider scheme={scheme}>
      <main style={{ padding: 16, display: "grid", gap: 12, justifyContent: "start", font: "500 14px Inter, system-ui, sans-serif" }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <input id="width" type="range" min={120} max={402} value={width} onChange={(e) => setWidth(Number(e.target.value))} />
          <span id="width-value">{width}px</span>
          <button id="animate" type="button" onClick={() => (setAnimated(true), setWidth((w) => (w > 260 ? 180 : 380)))}>
            Animate
          </button>
        </div>
        <Scene scheme={scheme}>
          <div id="frame" style={{ position: "absolute", left: 0, top: 24, width, display: "grid", gap: 16, padding: "0 16px", transition: animated ? "width 0.8s ease-in-out" : undefined }}>
            <Glass id="auto-both" shape={{ radius: 20 }} style={{ padding: 16 }}>
              <span style={{ fontWeight: 500, fontSize: 15, textAlign: "center" }}>Both sizes from layout: this card is as wide as the frame and as tall as its text.</span>
            </Glass>
            <div style={{ display: "flex", gap: 12 }}>
              <Glass id="auto-label" interactive style={{ padding: "12px 20px" }}>
                Label
              </Glass>
              <Glass id="auto-flex" interactive style={{ flex: 1, padding: "12px 0" }}>
                Grows
              </Glass>
            </div>
            <Glass id="auto-height" width={120} variant="clear" style={{ padding: "10px 0" }}>
              Fixed width
            </Glass>
          </div>
        </Scene>
      </main>
    </GlassProvider>
  );
}
