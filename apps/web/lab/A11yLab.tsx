"use client";

import { Glass, GlassContainer, GlassProvider } from "@adamexu/glass";
import { useState } from "react";
import { Scene } from "./Scene";

export function A11yLab() {
  const [apart, setApart] = useState(false);
  return (
    <GlassProvider scheme="light">
      <main style={{ padding: 16, display: "grid", gap: 12, justifyContent: "start", font: "500 14px Inter, system-ui, sans-serif" }}>
        <p>Turn on Reduce Motion or Reduce Transparency in the system settings (or emulate them in DevTools, Rendering).</p>
        <button id="morph" type="button" onClick={() => setApart((a) => !a)} style={{ justifySelf: "start" }}>
          Move the pair
        </button>
        <Scene scheme="light">
          <Glass id="press" interactive width={220} height={56} style={{ position: "absolute", left: 91, top: 40 }}>
            Press and drag off
          </Glass>
          <GlassContainer spacing={24} style={{ position: "absolute", left: 51, top: 150, width: 300, height: 80 }}>
            <Glass id="left" glassId="left" shape="circle" width={64} height={64} interactive style={{ position: "absolute", top: 8, left: apart ? 0 : 90 }}>
              L
            </Glass>
            <Glass id="right" glassId="right" shape="circle" width={64} height={64} interactive style={{ position: "absolute", top: 8, left: apart ? 236 : 146 }}>
              R
            </Glass>
          </GlassContainer>
          <Glass id="card" shape={{ radius: 28 }} width={300} height={140} style={{ position: "absolute", left: 51, top: 300 }}>
            Card
          </Glass>
        </Scene>
      </main>
    </GlassProvider>
  );
}
