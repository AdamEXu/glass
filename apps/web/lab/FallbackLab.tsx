"use client";

import { Glass, GlassContainer, GlassProvider, isGlassSupported } from "@adamexu/glass";
import { useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Scene } from "./Scene";

// ?force=fallback poses as Firefox before the library first asks, to see the fallback in Chrome. Needs a full page load.
if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("force") === "fallback") {
  Object.defineProperty(navigator, "userAgentData", { value: undefined, configurable: true });
  Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:144.0) Gecko/20100101 Firefox/144.0", configurable: true });
}

const at = (left: number, top: number) => ({ position: "absolute", left, top }) as const;

function Panel({ scheme }: { scheme: "light" | "dark" }) {
  return (
    <Scene scheme={scheme}>
      <Glass width={300} height={52} style={at(51, 24)}>
        Regular
      </Glass>
      <Glass variant="clear" width={300} height={52} style={at(51, 96)}>
        Clear
      </Glass>
      <Glass tint="#0088ff" width={140} height={52} style={at(51, 168)}>
        <span style={{ color: "#fff" }}>Tinted</span>
      </Glass>
      <Glass interactive shape="circle" width={60} height={60} style={at(211, 164)}>
        +
      </Glass>
      <Glass shape={{ radius: 24 }} width={200} height={120} style={at(51, 240)}>
        Card
      </Glass>
      <GlassContainer spacing={20} style={at(271, 250)}>
        <div style={{ display: "flex", gap: 12 }}>
          <Glass glassId="a" shape="circle" width={44} height={44}>
            A
          </Glass>
          <Glass glassId="b" shape="circle" width={44} height={44}>
            B
          </Glass>
        </div>
      </GlassContainer>
      <Glass interactive style={{ ...at(51, 390), padding: "14px 22px" }}>
        Sized by its label
      </Glass>
    </Scene>
  );
}

const subscribe = () => () => {};

export function FallbackLab() {
  const query = useSearchParams();
  const fallback = query.get("fallback") === "none" ? "none" : "frost";
  const supported = useSyncExternalStore(subscribe, isGlassSupported, () => null);
  return (
    <main style={{ padding: 16, display: "grid", gap: 12, justifyContent: "start" }}>
      <p id="status" style={{ font: "500 14px Inter, system-ui, sans-serif" }}>
        isGlassSupported: {String(supported)} · fallback: {fallback}
      </p>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        {(["light", "dark"] as const).map((scheme) => (
          <GlassProvider key={scheme} scheme={scheme} fallback={fallback}>
            <Panel scheme={scheme} />
          </GlassProvider>
        ))}
      </div>
    </main>
  );
}
