"use client";

import { Button, GlassEffect, GlassProvider, SegmentedPicker, Slider, Tab, TabView, Toggle } from "@adamexu/glass";
import { House, Settings, Sparkles } from "lucide-react";
import { type CSSProperties, useState } from "react";

type Tint = "clear" | "default" | "tinted";
const TINT_AMOUNT: Record<Tint, number> = { clear: 0, default: 0.5, tinted: 1 };

const swatches = ["#ff3b30", "#ff9500", "#ffcc00", "#34c759", "#00c7be", "#007aff", "#5856d6", "#af52de", "#ff2d55"];

const page: CSSProperties = { position: "absolute", inset: 0, overflowY: "auto", padding: "72px 20px 120px", boxSizing: "border-box", display: "grid", gap: 20, alignContent: "start" };
const row: CSSProperties = { display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" };
const title: CSSProperties = { margin: 0, font: "700 34px/1.1 Inter, system-ui, sans-serif" };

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
      <h1 style={title}>Glass</h1>
      <SegmentedPicker<Tint>
        aria-label="Tint amount"
        segments={[
          { value: "clear", label: "Clear" },
          { value: "default", label: "Default" },
          { value: "tinted", label: "Tinted" },
        ]}
        selection={tint}
        onChange={setTint}
      />
      <Toggle isOn={dark} onChange={setDark} idiom="phone">
        Dark
      </Toggle>
      <Slider aria-label="Level" label="Level" value={level} onChange={setLevel} idiom="phone" />
      <div style={row}>
        <Button buttonStyle="glassProminent">Continue</Button>
        <Button buttonStyle="glass">Cancel</Button>
        <Button buttonStyle="glass" borderShape="circle" icon={Sparkles} labelStyle="iconOnly" aria-label="Favorite" />
      </div>
      <div style={{ position: "relative", height: 160, borderRadius: 24, background: "linear-gradient(135deg, #007aff, #af52de 50%, #ff9500)" }}>
        <div data-demo="capsule" style={{ position: "absolute", left: 40, top: 50 }}>
          <GlassEffect glass={{ variant: "regular", interactive: true }} shape={{ type: "capsule" }} width={220} height={60}>
            <span style={{ font: "600 17px Inter, system-ui, sans-serif", whiteSpace: "nowrap" }}>Read it through the glass</span>
          </GlassEffect>
        </div>
      </div>
      <Backdrop />
      <Backdrop />
    </div>
  );
}

function Placeholder({ name }: { name: string }) {
  return (
    <div style={page}>
      <h1 style={title}>{name}</h1>
      <Backdrop />
      <Backdrop />
    </div>
  );
}

export function GlassDemo() {
  const [tint, setTint] = useState<Tint>("default");
  const [dark, setDark] = useState(false);
  const [tab, setTab] = useState("home");
  const scheme = dark ? "dark" : "light";
  return (
    <GlassProvider scheme={scheme} tintAmount={TINT_AMOUNT[tint]} idiom="phone">
      <main data-scheme={scheme} style={{ minHeight: "100vh", display: "grid", placeItems: "center", colorScheme: scheme, background: dark ? "#000" : "#f2f2f7", color: dark ? "#fff" : "#000" }}>
        <div data-demo="device" style={{ position: "relative", width: 390, height: 760, borderRadius: 40, overflow: "hidden", background: dark ? "#1c1c1e" : "#fff", boxShadow: "0 20px 60px rgba(0, 0, 0, 0.25)" }}>
          <TabView selection={tab} onSelectionChange={setTab} idiom="phone">
            <Tab value="home" title="Home" icon={<House size={24} strokeWidth={2} />}>
              <Controls tint={tint} setTint={setTint} dark={dark} setDark={setDark} />
            </Tab>
            <Tab value="explore" title="Explore" icon={<Sparkles size={24} strokeWidth={2} />}>
              <Placeholder name="Explore" />
            </Tab>
            <Tab value="settings" title="Settings" icon={<Settings size={24} strokeWidth={2} />}>
              <Placeholder name="Settings" />
            </Tab>
          </TabView>
        </div>
      </main>
    </GlassProvider>
  );
}
