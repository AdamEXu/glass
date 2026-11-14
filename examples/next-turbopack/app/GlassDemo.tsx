"use client";

import { Button, Glass, GlassProvider, SegmentedControl, Slider, Switch, Tab, TabView } from "@adamexu/glass";
import { House, Settings, Sparkles } from "lucide-react";
import { type CSSProperties, useState } from "react";

type Tint = "clear" | "default" | "tinted";
const TINT_AMOUNT: Record<Tint, number> = { clear: 0, default: 0.5, tinted: 1 };

const swatches = ["#ff3b30", "#ff9500", "#ffcc00", "#34c759", "#00c7be", "#007aff", "#5856d6", "#af52de", "#ff2d55"];

const page: CSSProperties = { height: "100%", overflowY: "auto", padding: "72px 20px 120px", boxSizing: "border-box", display: "grid", gap: 20, alignContent: "start" };
const row: CSSProperties = { display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" };

function Backdrop() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
      {swatches.map((color, i) => (
        <div key={color} style={{ background: color, height: 90, borderRadius: i % 2 ? 45 : 12 }} />
      ))}
    </div>
  );
}

function Controls({ tint, setTint, dark, setDark }: { tint: Tint; setTint: (tint: Tint) => void; dark: boolean; setDark: (dark: boolean) => void }) {
  const [level, setLevel] = useState(0.4);
  return (
    <div style={page}>
      <h1 style={{ margin: 0, font: "700 34px/1.1 system-ui, sans-serif" }}>Glass</h1>
      <SegmentedControl<Tint>
        aria-label="Tint amount"
        items={[
          { value: "clear", label: "Clear" },
          { value: "default", label: "Default" },
          { value: "tinted", label: "Tinted" },
        ]}
        value={tint}
        onValueChange={setTint}
      />
      <Switch checked={dark} onCheckedChange={setDark}>
        Dark
      </Switch>
      <Slider aria-label="Level" value={level} onValueChange={setLevel} />
      <div style={row}>
        <Button variant="glassProminent">Continue</Button>
        <Button>Cancel</Button>
        <Button aria-label="Favorite" icon={<Sparkles size={20} />} shape="circle" />
      </div>
      <div style={{ position: "relative", height: 160, borderRadius: 24, background: "linear-gradient(135deg, #007aff, #af52de 50%, #ff9500)" }}>
        <Glass data-demo="capsule" style={{ position: "absolute", left: 40, top: 50, width: 220, height: 60, display: "grid", placeItems: "center", font: "600 17px system-ui, sans-serif" }}>
          Read it through the glass
        </Glass>
      </div>
      <Backdrop />
      <Backdrop />
    </div>
  );
}

function Placeholder({ title }: { title: string }) {
  return (
    <div style={page}>
      <h1 style={{ margin: 0, font: "700 34px/1.1 system-ui, sans-serif" }}>{title}</h1>
      <Backdrop />
      <Backdrop />
    </div>
  );
}

export function GlassDemo({ workerUrl }: { workerUrl?: string }) {
  const [tint, setTint] = useState<Tint>("default");
  const [dark, setDark] = useState(false);
  return (
    <GlassProvider scheme={dark ? "dark" : "light"} tintAmount={TINT_AMOUNT[tint]} idiom="phone" workerUrl={workerUrl}>
      <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: dark ? "#000" : "#f2f2f7", color: dark ? "#fff" : "#000" }}>
        <div data-demo="device" style={{ width: 390, height: 760, borderRadius: 40, overflow: "hidden", background: dark ? "#1c1c1e" : "#fff", boxShadow: "0 20px 60px rgba(0, 0, 0, 0.25)" }}>
          <TabView aria-label="Demo tabs" defaultValue="home">
            <Tab value="home" label="Home" icon={<House />}>
              <Controls tint={tint} setTint={setTint} dark={dark} setDark={setDark} />
            </Tab>
            <Tab value="explore" label="Explore" icon={<Sparkles />}>
              <Placeholder title="Explore" />
            </Tab>
            <Tab value="settings" label="Settings" icon={<Settings />}>
              <Placeholder title="Settings" />
            </Tab>
          </TabView>
        </div>
      </main>
    </GlassProvider>
  );
}
