"use client";

import { Star } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Button } from "@adamexu/glass";
import { Gauge, type GaugeStyle } from "@adamexu/glass";
import { Link } from "@adamexu/glass";
import type { ControlSize } from "@adamexu/glass";
import { ProgressView } from "@adamexu/glass";
import { Stepper } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import { Form, Label, List, Section, Text } from "@adamexu/glass";
import { duoMetrics, type Metrics, padMetrics, PHONE } from "@adamexu/glass";
import { NavigationPage, NavigationStack } from "@adamexu/glass";
import { DemoPanel, Segmented, useDemoSettings } from "./Controls";
import "./demo.css";

type Device = "phone" | "pad" | "duoOuter" | "duoLandscape";
type Layout = "list" | "form" | "alone" | "rows";

const SIZES: Record<Device, { width: number; height: number; radius: number }> = {
  phone: { width: 402, height: 874, radius: 62 },
  pad: { width: 1032, height: 1376, radius: 26 },
  duoOuter: { width: 466, height: 678, radius: 40 },
  duoLandscape: { width: 951, height: 669, radius: 40 },
};
const metricsOf = (device: Device): Metrics => (device === "phone" ? PHONE : device === "pad" ? padMetrics(true) : device === "duoOuter" ? duoMetrics("outer") : duoMetrics("innerLandscape"));
const TINTS = { none: undefined, pink: "#FF2D55", green: "#34C759", orange: "#FF9500" } as const;
type TintName = keyof typeof TINTS;

const DOCS = "https://developer.apple.com/documentation/technologyoverviews/liquid-glass";

/** The controls GlassDemo's screens use, and the rest of each one's variants. */
function useValues() {
  const [quantity, setQuantity] = useState(3);
  const [ten, setTen] = useState(20);
  const [progress, setProgress] = useState(0.4);
  const [gauge, setGauge] = useState(0.7);
  const [animated, setAnimated] = useState(false);
  return { quantity, setQuantity, ten, setTen, progress, gauge, animated, setProgress, setGauge, setAnimated };
}

/** (Sections directly, not a component: List reads its children for them.) */
function sections(v: ReturnType<typeof useValues>, { tint, size, gaugeStyle }: { tint?: string; size: ControlSize; gaugeStyle: GaugeStyle }) {
  return (
    <>
      <Section header="Stepper">
        <Stepper value={v.quantity} onChange={v.setQuantity} in={[0, 10]}>
          <Text>Quantity: {v.quantity}</Text>
        </Stepper>
        <Stepper value={v.ten} onChange={v.setTen} in={[0, 25]} step={10}>
          <Text>By tens: {v.ten}</Text>
        </Stepper>
        <Stepper defaultValue={3} disabled>
          <Text>Disabled</Text>
        </Stepper>
        <Stepper defaultValue={3} labelsHidden aria-label="Hidden label">
          Hidden label
        </Stepper>
      </Section>
      <Section header="Progress">
        <ProgressView controlSize={size} tint={tint} />
        <ProgressView controlSize={size} tint={tint}>Loading</ProgressView>
        <ProgressView value={v.progress} tint={tint} />
        <ProgressView value={v.progress} tint={tint} currentValueLabel={`${Math.round(v.progress * 100)}%`}>
          <Text>Downloading</Text>
        </ProgressView>
        <ProgressView progressViewStyle="linear" tint={tint} />
        <Button buttonStyle="plain" onClick={() => {
          v.setProgress((p) => (p > 0.5 ? 0.2 : 0.8));
        }}>
          Change the bar (a step)
        </Button>
      </Section>
      <Section header="Gauge">
        <Gauge value={v.gauge} tint={tint} animated={v.animated} gaugeStyle={gaugeStyle} currentValueLabel={gaugeStyle.startsWith("accessory") ? undefined : `${Math.round(v.gauge * 100)}%`} minimumValueLabel={gaugeStyle === "accessoryLinearCapacity" ? undefined : "0"} maximumValueLabel={gaugeStyle === "accessoryLinearCapacity" ? undefined : "1"}>
          <Text>Battery</Text>
        </Gauge>
        <Gauge value={v.gauge} tint={tint} animated={v.animated} gaugeStyle={gaugeStyle}>
          <Text>Battery</Text>
        </Gauge>
        <Gauge value={v.gauge} tint={["#FF2D55", "#34C759"]} animated={v.animated}>
          <Text>Gradient</Text>
        </Gauge>
        <Button buttonStyle="plain" onClick={() => {
          v.setAnimated(true);
          v.setGauge((g) => (g > 0.5 ? 0.2 : 0.9));
        }}>
          Change the gauge (withAnimation)
        </Button>
      </Section>
      <Section header="Link">
        <Link destination={DOCS} tint={tint}>
          <Text>Liquid Glass Documentation</Text>
        </Link>
        <Link destination={DOCS} tint={tint}>
          <Label title="With an icon" icon={<Star size={20} />} />
        </Link>
        <Link destination={DOCS} disabled>
          <Text>Disabled</Text>
        </Link>
      </Section>
      <Section header="Plain Button">
        <Button buttonStyle="plain">Plain</Button>
        <Button buttonStyle="plain">
          <Label title="With an icon" icon={<Star size={20} />} />
        </Button>
        <Button buttonStyle="plain" disabled>Disabled</Button>
      </Section>
    </>
  );
}

function Body({ layout, tint, size, gaugeStyle }: { layout: "list" | "form"; tint?: string; size: ControlSize; gaugeStyle: GaugeStyle }) {
  const v = useValues();
  const body = sections(v, { tint, size, gaugeStyle });
  return layout === "form" ? <Form>{body}</Form> : <List>{body}</List>;
}

function Alone({ tint, size, scheme }: { tint?: string; size: ControlSize; scheme: "light" | "dark" }) {
  const v = useValues();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20, padding: "116px 20px 20px", color: scheme === "dark" ? "#fff" : "#000", fontFamily: "Inter, sans-serif", fontSize: 17, background: scheme === "dark" ? "#000" : "#fff", minHeight: "100%", boxSizing: "border-box" }}>
      <Stepper value={v.quantity} onChange={v.setQuantity} in={[0, 10]}>Quantity: {v.quantity}</Stepper>
      <div><ProgressView controlSize={size} tint={tint} /></div>
      <div><ProgressView controlSize={size} tint={tint}>Loading</ProgressView></div>
      <ProgressView value={0.4} tint={tint} />
      <ProgressView value={0.4} tint={tint} currentValueLabel="40%">Label</ProgressView>
      <Gauge value={0.7} tint={tint}>Battery</Gauge>
      <div><Link destination={DOCS} tint={tint}>Link</Link></div>
      <div><Button buttonStyle="plain">Plain</Button></div>
    </div>
  );
}

export function ControlsDemo() {
  const [settings, setSettings] = useDemoSettings();
  const { scheme } = settings;
  const [device, setDevice] = useState<Device>("phone");
  const [layout, setLayout] = useState<Layout>("list");
  const [tintName, setTintName] = useState<TintName>("none");
  const [size, setSize] = useState<ControlSize>("regular");
  const [gaugeStyle, setGaugeStyle] = useState<GaugeStyle>("automatic");
  const many = layout === "rows";
  const tint = TINTS[tintName];
  const metrics = useMemo(() => metricsOf(device), [device]);
  const pageOf = useCallback(() => (
    <NavigationPage title="Controls">
      {layout === "alone" ? <Alone tint={tint} size={size} scheme={scheme} /> : many ? (
        <List>
          {Array.from({ length: 12 }, (_, s) => (
            <Section key={s} header={`Section ${s + 1}`}>
              <Stepper defaultValue={s} in={[0, 40]}>
                <Text>Stepper {s}</Text>
              </Stepper>
              <ProgressView tint={tint} />
              <ProgressView value={(s + 1) / 13} tint={tint} />
              <Gauge value={(s + 1) / 13} tint={tint}>
                <Text>Gauge</Text>
              </Gauge>
              <Link destination={DOCS} tint={tint}>
                <Text>Link</Text>
              </Link>
            </Section>
          ))}
        </List>
      ) : (
        <Body layout={layout === "form" ? "form" : "list"} tint={tint} size={size} gaugeStyle={gaugeStyle} />
      )}
    </NavigationPage>
  ), [layout, tint, size, scheme, gaugeStyle, many]);
  const root = useMemo(() => pageOf(), [pageOf]);
  const destination = useCallback(() => pageOf(), [pageOf]);
  return (
    <GlassProvider scheme={scheme}>
      <main data-scheme={scheme} className="demo" style={{ position: "fixed", inset: 0, overflow: "auto", colorScheme: scheme, background: scheme === "dark" ? "#111" : "#d9d9de" }}>
        <div style={{ display: "flex", justifyContent: "center", padding: 24, minWidth: "min-content", minHeight: "min-content" }}>
          <div className="nav-device" style={{ ...SIZES[device], borderRadius: SIZES[device].radius, background: scheme === "dark" ? "#000" : "#fff" }}>
            <NavigationStack key={device} root={root} destination={destination as never} metrics={metrics} idiom={device === "phone" ? "phone" : device === "pad" ? "pad" : "duo"} />
          </div>
        </div>
        <DemoPanel title="Small controls" settings={settings} onChange={setSettings} startCollapsed>
          <Segmented label="Device" value={device} options={[{ value: "phone", label: "iPhone" }, { value: "pad", label: "iPad" }, { value: "duoOuter", label: "Duo out" }, { value: "duoLandscape", label: "Duo in" }]} onChange={setDevice} />
          <Segmented label="Layout" value={layout} options={[{ value: "list", label: "List" }, { value: "form", label: "Form" }, { value: "alone", label: "Alone" }, { value: "rows", label: "60 rows" }]} onChange={setLayout} />
          <Segmented label="Tint" value={tintName} options={[{ value: "none", label: "None" }, { value: "pink", label: "Pink" }, { value: "green", label: "Green" }, { value: "orange", label: "Orange" }]} onChange={setTintName} />
          <Segmented label="Spinner" value={size} options={[{ value: "small", label: "14" }, { value: "regular", label: "20" }, { value: "large", label: "37" }]} onChange={setSize} />
          <Segmented label="Gauge" value={gaugeStyle} options={[{ value: "automatic", label: "Default" }, { value: "accessoryLinear", label: "Line" }, { value: "accessoryLinearCapacity", label: "Thin" }, { value: "accessoryCircular", label: "Ring" }, { value: "accessoryCircularCapacity", label: "Full" }]} onChange={setGaugeStyle} />
        </DemoPanel>
      </main>
    </GlassProvider>
  );
}
