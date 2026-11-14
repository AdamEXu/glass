"use client";

import { Bell, Bluetooth, Plus, Star, Sun, SunDim, Trash2, Volume, Volume2, Wifi } from "lucide-react";
import { type ReactElement, useCallback, useMemo, useState } from "react";
import { Button } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import { Form, Label, LabeledContent, List, type ListStyle, NavigationLink, Section, SwipeActions, Text } from "@adamexu/glass";
import { duoMetrics, type Metrics, padMetrics, PHONE } from "@adamexu/glass";
import { NavigationPage, type NavigationPageProps, NavigationStack, ToolbarItem } from "@adamexu/glass";
import { SegmentedPicker } from "@adamexu/glass";
import { Slider } from "@adamexu/glass";
import { Toggle } from "@adamexu/glass";
import { DemoPanel, Segmented, useDemoSettings } from "./Controls";
import "./demo.css";

type Device = "phone" | "pad" | "duoOuter" | "duoLandscape";
type Kind = "all" | "toggles" | "links" | "swipe";
type Container = ListStyle | "form";

const SIZES: Record<Device, { width: number; height: number; radius: number }> = {
  phone: { width: 402, height: 874, radius: 62 },
  pad: { width: 1032, height: 1376, radius: 26 },
  duoOuter: { width: 466, height: 678, radius: 40 },
  duoLandscape: { width: 951, height: 669, radius: 40 },
};

const metricsOf = (device: Device): Metrics => (device === "phone" ? PHONE : device === "pad" ? padMetrics(true) : device === "duoOuter" ? duoMetrics("outer") : duoMetrics("innerLandscape"));

const SWATCHES = ["Vanilla", "Chocolate", "Strawberry"];
const initialRows = Array.from({ length: 12 }, (_, i) => ({ id: `row-${i}`, title: `Row ${i + 1}` }));

/** Every kind of row GlassDemo's screens use, in sections. */
function Everything({ volume, setVolume }: { volume: number; setVolume: (v: number) => void }) {
  return (
    <>
      <Section header="Toggle" footer="A footer under a section explains what the section does, and can run onto two lines of text.">
        <Toggle defaultOn>
          <Label title="Wi-Fi" icon={<Wifi size={20} />} />
        </Toggle>
        <Toggle>
          <Label title="Bluetooth" icon={<Bluetooth size={20} />} />
        </Toggle>
        <Toggle>
          <Text>Plain</Text>
        </Toggle>
      </Section>
      <Section header="Slider">
        <Slider value={volume} onChange={setVolume} aria-label="Volume" minimumValueLabel={<Volume size={20} />} maximumValueLabel={<Volume2 size={20} />} />
        <Slider defaultValue={5} in={[0, 10]} step={1} aria-label="Brightness" minimumValueLabel={<SunDim size={20} />} maximumValueLabel={<Sun size={20} />} />
      </Section>
      <Section header="Rows">
        <Text>Text</Text>
        <Text subtitle="A second line">Two lines</Text>
        <Label title="Label" icon={<Star size={20} />} />
        <LabeledContent title="Labeled" value="Value" />
        <NavigationLink value={0}>
          <Text>Link</Text>
        </NavigationLink>
        <NavigationLink value={0}>
          <Label title="Link icon" icon={<Bell size={20} />} />
        </NavigationLink>
        <NavigationLink value={0}>
          <LabeledContent title="Link value" value="Value" />
        </NavigationLink>
        <Button>Button</Button>
        <Button role="destructive">
          <Label title="Delete" icon={<Trash2 size={20} />} />
        </Button>
      </Section>
      <Section header="Buttons">
        <Button buttonStyle="plain">Plain</Button>
        <Button buttonStyle="bordered">Bordered</Button>
        <Button buttonStyle="glass">Glass</Button>
        <SegmentedPicker aria-label="Flavor" defaultSelection={SWATCHES[0]} segments={SWATCHES.map((s) => ({ value: s, label: s }))} />
      </Section>
    </>
  );
}

/** A real NavigationStack over a real List: large title, edge effect, rows that push. */
export function ListDemo() {
  const [settings, setSettings] = useDemoSettings({ backdrop: "aurora" });
  const { scheme } = settings;
  const [device, setDevice] = useState<Device>("phone");
  const [style, setStyle] = useState<Container>("automatic");
  const [kind, setKind] = useState<Kind>("all");
  const [editing, setEditing] = useState(false);
  const [search, setSearch] = useState(false);
  const [path, setPath] = useState<number[]>([]);
  const [rows, setRows] = useState(initialRows);
  const [volume, setVolume] = useState(0.6);
  const metrics = useMemo(() => metricsOf(device), [device]);

  const body = (() => {
    if (kind === "toggles")
      return Array.from({ length: 16 }, (_, s) => (
        <Section key={s} header={`Section ${s + 1}`}>
          {Array.from({ length: 6 }, (_, i) => (
            <Toggle key={i} defaultOn={i % 3 === 0}>
              <Label title={`Toggle ${s * 6 + i + 1}`} icon={<Wifi size={20} />} />
            </Toggle>
          ))}
        </Section>
      ));
    if (kind === "links")
      return (
        <Section header="Links">
          {Array.from({ length: 60 }, (_, i) => (
            <NavigationLink key={i} value={i}>
              <Text>Row {i + 1}</Text>
            </NavigationLink>
          ))}
        </Section>
      );
    if (kind === "swipe")
      return (
        <Section
          header="Swipe, or edit"
          footer="Swipe a row. Full swipe deletes. Edit: minus, reorder handles."
          onDelete={(i) => setRows((all) => all.filter((_, k) => k !== i))}
          onMove={(a, b) =>
            setRows((all) => {
              const next = [...all];
              const [x] = next.splice(a, 1);
              next.splice(a < b ? b - 1 : b, 0, x);
              return next;
            })
          }
        >
          {rows.map((r) => (
            <SwipeActions key={r.id} trailing={[{ title: "Delete", role: "destructive", onAction: () => setRows((all) => all.filter((x) => x.id !== r.id)) }, { title: "Pin", tint: "#FF9500" }]} leading={[{ title: "Mark", tint: "#34C759" }]}>
              <NavigationLink value={0}>
                <Text>{r.title}</Text>
              </NavigationLink>
            </SwipeActions>
          ))}
        </Section>
      );
    return <Everything volume={volume} setVolume={setVolume} />;
  })();

  const pageOf = useCallback(
    (depth: number): ReactElement<NavigationPageProps> => (
      <NavigationPage
        title={depth === 0 ? "Controls" : "Detail"}
        titleDisplayMode={depth === 0 ? "automatic" : "inline"}
        searchable={search && depth === 0}
        toolbar={depth === 0 ? <ToolbarItem title={editing ? "Done" : "Edit"} onAction={() => setEditing((e) => !e)} /> : <ToolbarItem title="Add" icon={Plus} />}
      >
        {depth === 0 ? (
          style === "form" ? (
            <Form editMode={editing ? "active" : "inactive"}>{body}</Form>
          ) : (
            <List listStyle={style} editMode={editing ? "active" : "inactive"}>
              {body}
            </List>
          )
        ) : (
          <List listStyle={style === "form" ? "automatic" : style}>
            {Array.from({ length: 30 }, (_, i) => (
              <Text key={i}>Row {i + 1}</Text>
            ))}
          </List>
        )}
      </NavigationPage>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [style, kind, editing, search, rows, volume],
  );
  const root = useMemo(() => pageOf(0), [pageOf]);
  const destination = useCallback(() => pageOf(1), [pageOf]);
  return (
    <GlassProvider scheme={scheme}>
      <main data-scheme={scheme} className="demo" style={{ position: "fixed", inset: 0, overflow: "auto", colorScheme: scheme, background: scheme === "dark" ? "#111" : "#d9d9de" }}>
        <div style={{ display: "flex", justifyContent: "center", padding: 24, minWidth: "min-content", minHeight: "min-content" }}>
          <div className="nav-device" style={{ ...SIZES[device], borderRadius: SIZES[device].radius, background: scheme === "dark" ? "#000" : "#fff" }}>
            <NavigationStack key={device} root={root} destination={destination as never} path={path} onPathChange={(p) => setPath(p as number[])} metrics={metrics} idiom={device === "phone" ? "phone" : device === "pad" ? "pad" : "duo"} />
          </div>
        </div>
        <DemoPanel title="List and Form" settings={settings} onChange={setSettings} startCollapsed>
          <Segmented label="Device" value={device} options={[{ value: "phone", label: "iPhone" }, { value: "pad", label: "iPad" }, { value: "duoOuter", label: "Duo out" }, { value: "duoLandscape", label: "Duo in" }]} onChange={(d) => { setDevice(d); setPath([]); }} />
          <Segmented label="Style" value={style} options={[{ value: "automatic", label: "Auto" }, { value: "form", label: "Form" }, { value: "grouped", label: "Grouped" }, { value: "inset", label: "Inset" }, { value: "plain", label: "Plain" }, { value: "sidebar", label: "Sidebar" }]} onChange={setStyle} />
          <Segmented label="Rows" value={kind} options={[{ value: "all", label: "Every kind" }, { value: "toggles", label: "96 toggles" }, { value: "links", label: "60 links" }, { value: "swipe", label: "Swipe" }]} onChange={setKind} />
          <Segmented label="Search" value={search ? "on" : "off"} options={[{ value: "off", label: "Off" }, { value: "on", label: "On" }]} onChange={(v) => setSearch(v === "on")} />
        </DemoPanel>
      </main>
    </GlassProvider>
  );
}
