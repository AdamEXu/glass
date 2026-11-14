"use client";

import { useState } from "react";
import { GlassProvider } from "@adamexu/glass";
import { Toggle } from "@adamexu/glass";
import { Backdrop } from "./Backdrop";
import { DemoPanel, Segmented, useDemoSettings } from "./Controls";
import "./demo.css";

const TINTS = [
  { value: "", label: "Default" },
  { value: "#007AFF", label: "Blue" },
  { value: "#FF2D55", label: "Pink" },
  { value: "#FF9500", label: "Orange" },
  { value: "#AF52DE", label: "Purple" },
];

const ROWS = ["Wi-Fi", "Bluetooth", "Airplane Mode", "Personal Hotspot", "Do Not Disturb", "Low Power Mode"];

/** SwiftUI's Toggle, a big one to press, labelled rows, and a page of them over a backdrop: the thumb's a droplet under the finger. */
export function SwitchDemo() {
  const [settings, setSettings] = useDemoSettings({ backdrop: "aurora" });
  const [tint, setTint] = useState("");
  const [count, setCount] = useState(36);
  const [wifi, setWifi] = useState(true);
  const [idiom, setIdiom] = useState<"phone" | "pad" | "duo">("phone");
  const { scheme } = settings;
  return (
    <GlassProvider scheme={scheme} tintAmount={settings.tintAmount}>
      <main className="demo" data-scheme={scheme} style={{ colorScheme: scheme, minHeight: "100vh" }}>
        <Backdrop id={settings.backdrop} scheme={scheme} />
        <div style={{ position: "relative", padding: "24px 272px 40px 24px" }}>
          <header style={{ display: "grid", justifyItems: "start", gap: 12, marginBottom: 28 }}>
            <div className="demo-title">
              <h1>Switch</h1>
              <p>SwiftUI&apos;s Toggle. Press and hold a thumb to lift the droplet, drag it across or off the switch, and let go: the value changes on release. Tab and Space work too.</p>
            </div>
          </header>
          <section style={{ display: "flex", gap: 44, alignItems: "center", marginBottom: 36 }} aria-label="Switches">
            <Toggle aria-label="Off" tint={tint || undefined} idiom={idiom} />
            <Toggle aria-label="On" defaultOn tint={tint || undefined} idiom={idiom} />
            <Toggle aria-label="Disabled off" disabled tint={tint || undefined} idiom={idiom} />
            <Toggle aria-label="Disabled on" defaultOn disabled tint={tint || undefined} idiom={idiom} />
          </section>
          <section style={{ display: "grid", gap: 18, maxWidth: 360, marginBottom: 36 }} aria-label="Labelled">
            {ROWS.map((row, i) =>
              i === 0 ? (
                <Toggle key={row} isOn={wifi} onChange={setWifi} tint={tint || undefined} idiom={idiom}>
                  {`${row}: ${wifi ? "on" : "off"}`}
                </Toggle>
              ) : (
                <Toggle key={row} defaultOn={i % 2 === 0} tint={tint || undefined} idiom={idiom}>
                  {row}
                </Toggle>
              ),
            )}
          </section>
          <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(84px, 1fr))", gap: 20, maxWidth: 800 }} aria-label="A page of switches">
            {Array.from({ length: count }, (_, i) => (
              <Toggle key={i} aria-label={`Switch ${i + 1}`} defaultOn={i % 3 === 0} tint={tint || undefined} idiom={idiom} />
            ))}
          </section>
        </div>
        <DemoPanel title="Switch" settings={settings} onChange={setSettings}>
          <div className="demo-field" role="group" aria-label="Tint">
            <span className="demo-field__label">Tint</span>
            <div className="demo-segmented">
              {TINTS.map((t) => (
                <button key={t.label} type="button" aria-pressed={tint === t.value} onClick={() => setTint(t.value)}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <Segmented label="Device" value={idiom} options={[{ value: "phone", label: "iPhone" }, { value: "pad", label: "iPad" }, { value: "duo", label: "Duo" }]} onChange={setIdiom} />
          <div className="demo-field" role="group" aria-label="Page">
            <span className="demo-field__label">Switches on the page</span>
            <div className="demo-segmented">
              {[12, 36, 120].map((n) => (
                <button key={n} type="button" aria-pressed={count === n} onClick={() => setCount(n)}>
                  {n}
                </button>
              ))}
            </div>
          </div>
        </DemoPanel>
      </main>
    </GlassProvider>
  );
}
