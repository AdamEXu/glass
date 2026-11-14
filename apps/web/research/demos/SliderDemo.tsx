"use client";

import { Sun, SunDim, Volume, Volume2 } from "lucide-react";
import { useState } from "react";
import { GlassProvider } from "@adamexu/glass";
import { Slider } from "@adamexu/glass";
import { Backdrop } from "./Backdrop";
import { DemoPanel, Segmented, useDemoSettings } from "./Controls";
import "./demo.css";

const TINTS = [
  { value: "", label: "Default" },
  { value: "#34C759", label: "Green" },
  { value: "#FF2D55", label: "Pink" },
  { value: "#FF9500", label: "Orange" },
  { value: "#AF52DE", label: "Purple" },
];

const STEPS = [
  { value: "", label: "None" },
  { value: "0.25", label: "1/4" },
  { value: "0.1", label: "1/10" },
  { value: "0.05", label: "1/20" },
];

/** The iPhone's and Duo's content width, an iPad column, or the page's. */
const WIDTHS = { phone: 354, duo: 418, pad: 620 } as const;

/** SwiftUI's Slider: a big one to press, its variants, and a list of them over a backdrop: under a finger the thumb's a droplet. */
export function SliderDemo() {
  const [settings, setSettings] = useDemoSettings({ backdrop: "aurora" });
  const [tint, setTint] = useState("");
  const [step, setStep] = useState("");
  const [idiom, setIdiom] = useState<"phone" | "pad" | "duo">("phone");
  const [count, setCount] = useState(8);
  const [volume, setVolume] = useState(0.4);
  const [editing, setEditing] = useState(false);
  const { scheme } = settings;
  const common = { tint: tint || undefined, idiom };
  const stepNumber = step ? Number(step) : undefined;
  return (
    <GlassProvider scheme={scheme} tintAmount={settings.tintAmount}>
      <main className="demo" data-scheme={scheme} style={{ colorScheme: scheme, minHeight: "100vh" }}>
        <Backdrop id={settings.backdrop} scheme={scheme} />
        <div style={{ position: "relative", padding: "24px 272px 40px 24px" }}>
          <header style={{ display: "grid", justifyItems: "start", gap: 12, marginBottom: 28 }}>
            <div className="demo-title">
              <h1>Slider</h1>
              <p>SwiftUI&apos;s Slider. Press the thumb to lift the droplet and drag it, past the ends or off the track; let go moving and it runs on. The track itself takes no touch. Arrow keys, Page Up and Down, Home and End work too.</p>
            </div>
          </header>
          <div style={{ display: "grid", gap: 26, maxWidth: WIDTHS[idiom] }}>
            <Slider id="main" aria-label="Main" defaultValue={0.5} step={stepNumber} {...common} />
            <Slider
              aria-label="Volume"
              value={volume}
              onChange={setVolume}
              onEditingChanged={setEditing}
              step={stepNumber}
              minimumValueLabel={<Volume size={22} className="glass-slider__icon" />}
              maximumValueLabel={<Volume2 size={22} className="glass-slider__icon" />}
              {...common}
            />
            <p className="demo-readout" style={{ margin: 0, fontVariantNumeric: "tabular-nums" }} aria-live="off">
              Volume {Math.round(volume * 100)}%{editing ? " (editing)" : ""}
            </p>
            <Slider aria-label="Range" in={[0, 100]} defaultValue={30} minimumValueLabel="0" maximumValueLabel="100" step={stepNumber ? stepNumber * 100 : undefined} {...common} />
            <Slider aria-label="Balance" defaultValue={0.7} neutralValue={0.5} step={stepNumber} {...common} />
            <Slider aria-label="With ticks" defaultValue={0.5} ticks={[0, 0.25, 0.5, 0.75, 1]} {...common} />
            <Slider aria-label="Disabled" defaultValue={0.3} disabled {...common} />
            <Slider aria-label="No thumb" defaultValue={0.6} thumbHidden {...common} />
            {Array.from({ length: count }, (_, i) => (
              <Slider key={i} aria-label={`Slider ${i + 1}`} defaultValue={(i + 1) / (count + 1)} step={stepNumber} minimumValueLabel={<SunDim size={22} className="glass-slider__icon" />} maximumValueLabel={<Sun size={22} className="glass-slider__icon" />} {...common} />
            ))}
          </div>
        </div>
        <DemoPanel title="Slider" settings={settings} onChange={setSettings}>
          <Pick label="Tint" value={tint} options={TINTS} onChange={setTint} />
          <Pick label="Step" value={step} options={STEPS} onChange={setStep} />
          <Segmented label="Device" value={idiom} options={[{ value: "phone", label: "iPhone" }, { value: "pad", label: "iPad" }, { value: "duo", label: "Duo" }]} onChange={setIdiom} />
          <Pick label="Sliders on the page" value={String(count)} options={[2, 8, 24].map((n) => ({ value: String(n), label: String(n) }))} onChange={(n) => setCount(Number(n))} />
        </DemoPanel>
      </main>
    </GlassProvider>
  );
}

function Pick({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  return (
    <div className="demo-field" role="group" aria-label={label}>
      <span className="demo-field__label">{label}</span>
      <div className="demo-segmented">
        {options.map((o) => (
          <button key={o.label} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
