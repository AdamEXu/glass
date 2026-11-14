"use client";

import { X } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { GlassProvider } from "@adamexu/glass";
import { SecureField, TextEditor, TextField } from "@adamexu/glass";
import { Form, List, Section } from "@adamexu/glass";
import { duoMetrics, type Metrics, padMetrics, PHONE } from "@adamexu/glass";
import { NavigationPage, NavigationStack, ToolbarItem } from "@adamexu/glass";
import { DemoPanel, Segmented, useDemoSettings } from "./Controls";
import "./demo.css";

type Device = "phone" | "pad" | "duoOuter" | "duoLandscape";
type Layout = "tab" | "variants" | "alone" | "list" | "rows";

const SIZES: Record<Device, { width: number; height: number; radius: number }> = {
  phone: { width: 402, height: 874, radius: 62 },
  pad: { width: 1032, height: 1376, radius: 26 },
  duoOuter: { width: 466, height: 678, radius: 40 },
  duoLandscape: { width: 951, height: 669, radius: 40 },
};
const metricsOf = (device: Device): Metrics => (device === "phone" ? PHONE : device === "pad" ? padMetrics(true) : device === "duoOuter" ? duoMetrics("outer") : duoMetrics("innerLandscape"));
const TINTS = { none: undefined, pink: "#FF2D55", green: "#34C759", orange: "#FF9500" } as const;
type TintName = keyof typeof TINTS;

const EMPTY = { name: "", email: "", password: "", bio: "", notes: "" };

/** GlassDemo's Input tab, as it is (InputView.swift). */
function InputTab({ values, set, tint }: { values: typeof EMPTY; set: (patch: Partial<typeof EMPTY>) => void; tint?: string }) {
  return (
    <Form>
      <Section header="Text Field">
        <TextField title="Name" text={values.name} onTextChange={(name) => set({ name })} tint={tint} autoComplete="name" />
        <TextField title="Email" text={values.email} onTextChange={(email) => set({ email })} tint={tint} inputMode="email" autoComplete="email" autoCapitalize="none" />
      </Section>
      <Section header="Secure Field">
        <SecureField title="Password" text={values.password} onTextChange={(password) => set({ password })} tint={tint} autoComplete="current-password" />
      </Section>
      <Section header="Multiline Text Field">
        <TextField title="Bio" text={values.bio} onTextChange={(bio) => set({ bio })} axis="vertical" lineLimit={[3, 6]} tint={tint} />
      </Section>
      <Section header="Text Editor">
        <TextEditor text={values.notes} onTextChange={(notes) => set({ notes })} minHeight={120} tint={tint} aria-label="Notes" />
      </Section>
    </Form>
  );
}

const Variants = ({ tint }: { tint?: string }) => (
  <Form>
    <Section header="Styles">
      <TextField title="Automatic" defaultValue="" tint={tint} />
      <TextField title="Plain" textFieldStyle="plain" tint={tint} />
      <TextField title="Rounded" textFieldStyle="roundedBorder" tint={tint} />
      <TextField title="Rounded" defaultValue="With text" textFieldStyle="roundedBorder" tint={tint} />
      <SecureField title="Rounded secure" textFieldStyle="roundedBorder" tint={tint} />
      <TextField title="Rounded multiline" defaultValue={"Line 1\nLine 2"} axis="vertical" textFieldStyle="roundedBorder" tint={tint} />
    </Section>
    <Section header="Labeled">
      <TextField title="Name" label="Label" tint={tint} />
      <TextField title="Name" label="Label" defaultValue="Text" tint={tint} />
    </Section>
    <Section header="Disabled">
      <TextField title="Disabled" disabled />
      <TextField title="Disabled" defaultValue="Disabled text" disabled />
      <SecureField title="Disabled" defaultValue="abc" disabled />
      <TextField title="Disabled" defaultValue={"Line 1\nLine 2"} axis="vertical" disabled />
    </Section>
    <Section header="Lines">
      <TextField title="Grows" axis="vertical" tint={tint} />
      <TextField title="One to six" defaultValue={"Line 1\nLine 2\nLine 3\nLine 4\nLine 5\nLine 6\nLine 7"} axis="vertical" lineLimit={[1, 6]} tint={tint} />
      <TextField title="Limit" defaultValue={"Line 1\nLine 2\nLine 3"} axis="vertical" lineLimit={2} tint={tint} />
      <TextEditor defaultValue={Array.from({ length: 12 }, (_, i) => `Line ${i + 1}`).join("\n")} height={120} tint={tint} aria-label="Fixed height" />
    </Section>
  </Form>
);

const Alone = ({ tint, scheme }: { tint?: string; scheme: "light" | "dark" }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 20, padding: "116px 20px 20px", color: scheme === "dark" ? "#fff" : "#000", fontFamily: "Inter, sans-serif", fontSize: 17, background: scheme === "dark" ? "#000" : "#fff", minHeight: "100%", boxSizing: "border-box" }}>
    <TextField title="Name" tint={tint} />
    <TextField title="Rounded" textFieldStyle="roundedBorder" tint={tint} />
    <SecureField title="Password" tint={tint} />
    <TextField title="Multi" axis="vertical" tint={tint} />
    <TextEditor defaultValue={"Line 1\nLine 2"} height={100} tint={tint} aria-label="Notes" />
  </div>
);

export function InputDemo() {
  const [settings, setSettings] = useDemoSettings();
  const { scheme } = settings;
  const [device, setDevice] = useState<Device>("phone");
  const [layout, setLayout] = useState<Layout>("tab");
  const [tintName, setTintName] = useState<TintName>("none");
  const [values, setValues] = useState(EMPTY);
  const tint = TINTS[tintName];
  const metrics = useMemo(() => metricsOf(device), [device]);
  const set = useCallback((patch: Partial<typeof EMPTY>) => setValues((v) => ({ ...v, ...patch })), []);
  const clear = useCallback(() => setValues(EMPTY), []);
  const root = useMemo(() => (
    <NavigationPage title="Input" toolbar={<ToolbarItem title="Clear" icon={X} onAction={clear} />}>
      {layout === "tab" ? <InputTab values={values} set={set} tint={tint} /> : layout === "variants" ? <Variants tint={tint} /> : layout === "alone" ? <Alone tint={tint} scheme={scheme} /> : layout === "list" ? (
        <List>
          <Section header="List">
            <TextField title="Name" tint={tint} />
            <SecureField title="Password" tint={tint} />
            <TextField title="Bio" axis="vertical" tint={tint} />
            <TextEditor minHeight={60} tint={tint} aria-label="Notes" />
          </Section>
        </List>
      ) : (
        <Form>
          {Array.from({ length: 16 }, (_, s) => (
            <Section key={s} header={`Section ${s + 1}`}>
              <TextField title={`Field ${s}`} tint={tint} />
              <SecureField title="Password" tint={tint} />
              <TextField title="Bio" axis="vertical" lineLimit={[2, 4]} tint={tint} />
            </Section>
          ))}
        </Form>
      )}
    </NavigationPage>
  ), [layout, tint, values, set, clear, scheme]);
  const destination = useCallback(() => root, [root]);
  return (
    <GlassProvider scheme={scheme}>
      <main data-scheme={scheme} className="demo" style={{ position: "fixed", inset: 0, overflow: "auto", colorScheme: scheme, background: scheme === "dark" ? "#111" : "#d9d9de" }}>
        <div style={{ display: "flex", justifyContent: "center", padding: 24, minWidth: "min-content", minHeight: "min-content" }}>
          <div className="nav-device" style={{ ...SIZES[device], borderRadius: SIZES[device].radius, background: scheme === "dark" ? "#000" : "#fff" }}>
            <NavigationStack key={device} root={root} destination={destination as never} metrics={metrics} idiom={device === "phone" ? "phone" : device === "pad" ? "pad" : "duo"} />
          </div>
        </div>
        <DemoPanel title="Text input" settings={settings} onChange={setSettings} startCollapsed>
          <Segmented label="Device" value={device} options={[{ value: "phone", label: "iPhone" }, { value: "pad", label: "iPad" }, { value: "duoOuter", label: "Duo out" }, { value: "duoLandscape", label: "Duo in" }]} onChange={setDevice} />
          <Segmented label="Layout" value={layout} options={[{ value: "tab", label: "Input tab" }, { value: "variants", label: "Variants" }, { value: "alone", label: "Alone" }, { value: "list", label: "List" }, { value: "rows", label: "48 rows" }]} onChange={setLayout} />
          <Segmented label="Tint" value={tintName} options={[{ value: "none", label: "None" }, { value: "pink", label: "Pink" }, { value: "green", label: "Green" }, { value: "orange", label: "Orange" }]} onChange={setTintName} />
        </DemoPanel>
      </main>
    </GlassProvider>
  );
}
