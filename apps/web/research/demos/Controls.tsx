"use client";

import { ChevronLeft, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { BACKDROPS, type BackdropId } from "./Backdrop";

export type Scheme = "light" | "dark";

/** What every demo's panel sets: the GlassProvider's scheme and Tint Amount, and the backdrop. */
export type DemoSettings = { scheme: Scheme; tintAmount: number; backdrop: BackdropId };

export function useDemoSettings(initial: Partial<DemoSettings> = {}) {
  return useState<DemoSettings>({ scheme: "light", tintAmount: 0.5, backdrop: "aurora", ...initial });
}

/** The floating control panel: back home, scheme, Tint Amount, backdrop, then the page's own controls. */
export function DemoPanel({ title, settings, onChange, startCollapsed = false, children }: { title: string; settings: DemoSettings; onChange: (next: DemoSettings) => void; startCollapsed?: boolean; children?: ReactNode }) {
  const [collapsed, setCollapsed] = useState(startCollapsed);
  const set = (patch: Partial<DemoSettings>) => onChange({ ...settings, ...patch });
  return (
    <aside className="demo-panel" data-collapsed={collapsed}>
      <div className="demo-panel__head">
        <Link href="/">
          <ChevronLeft size={16} strokeWidth={2.25} />
          {title}
        </Link>
        <button type="button" className="demo-icon-button" aria-label={collapsed ? "Show controls" : "Hide controls"} onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? <Plus size={14} strokeWidth={2.5} /> : <Minus size={14} strokeWidth={2.5} />}
        </button>
      </div>
      <Segmented
        label="Appearance"
        value={settings.scheme}
        options={[
          { value: "light", label: "Light" },
          { value: "dark", label: "Dark" },
        ]}
        onChange={(scheme) => set({ scheme })}
      />
      <Slider
        label="Tint Amount"
        value={settings.tintAmount}
        min={0}
        max={1}
        step={0.05}
        format={(v) => `${Math.round(v * 100)}%`}
        onChange={(tintAmount) => set({ tintAmount })}
      />
      <Segmented label="Backdrop" value={settings.backdrop} options={BACKDROPS.map((b) => ({ value: b.id, label: b.label }))} onChange={(backdrop) => set({ backdrop })} />
      {children}
    </aside>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="demo-field" role="group" aria-label={label}>
      <span className="demo-field__label">{label}</span>
      <div className="demo-segmented">
        {options.map((option) => (
          <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  format = (v) => String(v),
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="demo-field">
      <span className="demo-field__label">
        {label}
        <output>{format(value)}</output>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export const TINTS = [
  { value: "", label: "None" },
  { value: "#0a84ff", label: "Blue" },
  { value: "#30d158", label: "Green" },
  { value: "#ff9f0a", label: "Orange" },
  { value: "#ff375f", label: "Pink" },
  { value: "#bf5af2", label: "Purple" },
];

/** A row of colour swatches (an empty value: no tint). */
export function Swatches({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="demo-field" role="group" aria-label={label}>
      <span className="demo-field__label">{label}</span>
      <div className="demo-swatches">
        {TINTS.map((tint) => (
          <button
            key={tint.label}
            type="button"
            aria-label={tint.label}
            title={tint.label}
            aria-pressed={tint.value === value}
            onClick={() => onChange(tint.value)}
            style={{ background: tint.value || "linear-gradient(135deg, #fff 45%, #ff375f 45% 55%, #fff 55%)" }}
          />
        ))}
      </div>
    </div>
  );
}
