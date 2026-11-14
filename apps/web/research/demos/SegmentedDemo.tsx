"use client";

import { CalendarDays, CalendarRange, LayoutGrid, List, Moon, Rows3, Star, Sun } from "lucide-react";
import { useState } from "react";
import { GlassProvider } from "@adamexu/glass";
import { SegmentedPicker } from "@adamexu/glass";
import { Backdrop } from "./Backdrop";
import { DemoPanel, Segmented, useDemoSettings } from "./Controls";
import "./demo.css";

const WORDS = ["Day", "Week", "Month", "Year", "All", "Past", "Next", "Later"];
const TINTS = [
  { value: "", label: "Default" },
  { value: "#34C759", label: "Green" },
  { value: "#FF2D55", label: "Pink" },
];

/** The iPhone's and Duo's content width, an iPad column. */
const WIDTHS = { phone: 354, duo: 418, pad: 620 } as const;

const icon = (Icon: typeof Sun) => <Icon size={17} className="glass-segmented__icon" />;

/** SwiftUI's segmented Picker: a big one to press and drag, its variants, over a backdrop for the lens to refract. */
export function SegmentedDemo() {
  const [settings, setSettings] = useDemoSettings({ backdrop: "aurora" });
  const [tint, setTint] = useState("");
  const [idiom, setIdiom] = useState<"phone" | "pad" | "duo">("phone");
  const [count, setCount] = useState(3);
  const [choice, setChoice] = useState(1);
  const { scheme } = settings;
  const common = { tint: tint || undefined };
  const words = WORDS.slice(0, count).map((label, value) => ({ value, label }));
  return (
    <GlassProvider scheme={scheme} tintAmount={settings.tintAmount}>
      <main className="demo" data-scheme={scheme} style={{ colorScheme: scheme, minHeight: "100vh" }}>
        <Backdrop id={settings.backdrop} scheme={scheme} />
        <div style={{ position: "relative", padding: "24px 272px 40px 24px" }}>
          <header style={{ display: "grid", justifyItems: "start", gap: 12, marginBottom: 28 }}>
            <div className="demo-title">
              <h1>Segmented control</h1>
              <p>SwiftUI&apos;s segmented Picker. Press the selection to lift the droplet and drag it anywhere, even off the control; it takes the nearest segment on release. Press another segment and its label dims; it&apos;s chosen on release, and sliding off cancels. Arrow keys work too.</p>
            </div>
          </header>
          <div style={{ display: "grid", gap: 26, maxWidth: WIDTHS[idiom] }}>
            <SegmentedPicker id="main" aria-label="Main" segments={words} selection={Math.min(choice, count - 1)} onChange={setChoice} {...common} />
            <p className="demo-readout" style={{ margin: 0 }} aria-live="off">
              Selected: {words[Math.min(choice, count - 1)].label}
            </p>
            <SegmentedPicker id="own" aria-label="Keeps its own" segments={words} defaultSelection={0} {...common} />
            <SegmentedPicker
              aria-label="Theme"
              segments={[
                { value: "sun", icon: icon(Sun), "aria-label": "Light" },
                { value: "moon", icon: icon(Moon), "aria-label": "Dark" },
                { value: "star", icon: icon(Star), "aria-label": "Starred" },
              ]}
              defaultSelection="moon"
              {...common}
            />
            <SegmentedPicker
              aria-label="View"
              segments={[
                { value: "grid", icon: icon(LayoutGrid), "aria-label": "Grid" },
                { value: "list", icon: icon(List), "aria-label": "List" },
                { value: "rows", icon: icon(Rows3), "aria-label": "Rows" },
                { value: "day", icon: icon(CalendarDays), "aria-label": "Day" },
                { value: "range", icon: icon(CalendarRange), "aria-label": "Range" },
              ]}
              defaultSelection="list"
              {...common}
            />
            <SegmentedPicker aria-label="Two" segments={WORDS.slice(0, 2).map((label, value) => ({ value, label }))} defaultSelection={1} {...common} />
            <SegmentedPicker aria-label="Long" segments={["A", "A much longer label", "Three"].map((label, value) => ({ value, label }))} defaultSelection={0} {...common} />
            <SegmentedPicker aria-label="Second disabled" segments={WORDS.slice(0, 3).map((label, value) => ({ value, label, disabled: value === 1 }))} defaultSelection={0} {...common} />
            <SegmentedPicker aria-label="Fixed size" fixed segments={WORDS.slice(0, 3).map((label, value) => ({ value, label }))} defaultSelection={0} {...common} />
            <SegmentedPicker aria-label="Large" controlSize="large" segments={WORDS.slice(0, 3).map((label, value) => ({ value, label }))} defaultSelection={2} {...common} />
            <SegmentedPicker aria-label="Disabled" segments={WORDS.slice(0, 3).map((label, value) => ({ value, label }))} defaultSelection={1} disabled {...common} />
          </div>
        </div>
        <DemoPanel title="Segmented control" settings={settings} onChange={setSettings}>
          <Segmented label="Tint (none on iOS)" value={tint} options={TINTS} onChange={setTint} />
          <Segmented label="Device" value={idiom} options={[{ value: "phone", label: "iPhone" }, { value: "pad", label: "iPad" }, { value: "duo", label: "Duo" }]} onChange={setIdiom} />
          <Segmented label="Segments" value={String(count)} options={[2, 3, 4, 5, 8].map((n) => ({ value: String(n), label: String(n) }))} onChange={(n) => setCount(Number(n))} />
        </DemoPanel>
      </main>
    </GlassProvider>
  );
}
