"use client";

import { Glass, GlassProvider } from "@adamexu/glass";
import { useSyncExternalStore } from "react";

const DARK = "(prefers-color-scheme: dark)";
const subscribe = (changed: () => void) => {
  const list = window.matchMedia(DARK);
  list.addEventListener("change", changed);
  return () => list.removeEventListener("change", changed);
};

export function SchemeLab() {
  const dark = useSyncExternalStore(subscribe, () => window.matchMedia(DARK).matches, () => null);
  return (
    <main className="scheme-lab" style={{ position: "fixed", inset: 0, display: "grid", placeItems: "center", alignContent: "center", gap: 24, font: "500 14px Inter, system-ui, sans-serif" }}>
      <style>{`.scheme-lab { background: linear-gradient(135deg, #ff6a3d 0 33%, #f4f1ea 33% 66%, #1e5bff 66%); color: #000 } @media (prefers-color-scheme: dark) { .scheme-lab { background: linear-gradient(135deg, #a8321a 0 33%, #121214 33% 66%, #17327f 66%); color: #fff } }`}</style>
      <p id="system">system: {dark === null ? "unknown" : dark ? "dark" : "light"}</p>
      <GlassProvider scheme="system">
        <Glass id="system-glass" width={300} height={52}>
          scheme=&quot;system&quot;
        </Glass>
      </GlassProvider>
      <Glass id="default-glass" width={300} height={52}>
        No provider
      </Glass>
      <GlassProvider scheme="light">
        <Glass id="light-glass" width={300} height={52}>
          scheme=&quot;light&quot;
        </Glass>
      </GlassProvider>
    </main>
  );
}
