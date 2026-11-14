"use client";

import { Bell, Ellipsis, Funnel, Heart, House, Library, Pencil, Plus, Radio, Share, Star } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useMemo, useState } from "react";
import { GlassProvider } from "@adamexu/glass";
import { duoMetrics, type Metrics, padMetrics, PHONE } from "@adamexu/glass";
import { Tab, TabView } from "@adamexu/glass";
import { NavigationStackLink as NavigationLink, NavigationPage, type NavigationPageProps, NavigationStack, type ScrollEdgeEffectStyle, type TitleDisplayMode, ToolbarItem, ToolbarSpacer } from "@adamexu/glass";
import type { BackdropId } from "./Backdrop";
import { DemoPanel, Segmented, useDemoSettings } from "./Controls";
import "./demo.css";

type Device = "window" | "phone" | "pad" | "duoOuter" | "duoLandscape" | "duoPortrait";
type Tools = "icons" | "text" | "prominent" | "spacers" | "many" | "bottom" | "none";

const DEVICES: { value: Device; label: string }[] = [
  { value: "window", label: "Window" },
  { value: "phone", label: "iPhone" },
  { value: "pad", label: "iPad" },
  { value: "duoOuter", label: "Duo out" },
  { value: "duoLandscape", label: "Duo in" },
  { value: "duoPortrait", label: "Duo tall" },
];

const SIZES: Record<Exclude<Device, "window">, { width: number; height: number; radius: number }> = {
  phone: { width: 402, height: 874, radius: 62 },
  pad: { width: 1032, height: 1376, radius: 26 },
  duoOuter: { width: 466, height: 678, radius: 40 },
  duoLandscape: { width: 951, height: 669, radius: 40 },
  duoPortrait: { width: 669, height: 951, radius: 40 },
};

const metricsOf = (device: Device): Metrics => {
  switch (device) {
    case "phone":
      return PHONE;
    case "pad":
      return padMetrics(true);
    case "duoOuter":
      return duoMetrics("outer");
    case "duoLandscape":
      return duoMetrics("innerLandscape");
    case "duoPortrait":
      return duoMetrics("innerPortrait");
    default:
      // A browser window is an iPad window, less the window controls.
      return { ...padMetrics(false), leadingStart: 10 };
  }
};

const PALETTE = ["#FF3B30", "#FF9500", "#FFCC00", "#34C759", "#00C7BE", "#32ADE6", "#007AFF", "#5856D6", "#AF52DE", "#FF2D55"];
const WORDS = ["The quick brown fox jumps", "Over the lazy dog", "Liquid glass bends light", "Scrolls under the bar", "Soft and hard edges"];

function toolbar(kind: Tools, push: () => void) {
  switch (kind) {
    case "text":
      return (
        <>
          <ToolbarItem placement="topBarLeading" title="Cancel" />
          <ToolbarItem title="Done" onAction={push} />
        </>
      );
    case "prominent":
      return (
        <>
          <ToolbarItem title="Add" icon={Plus} prominent onAction={push} />
          <ToolbarItem title="Save" prominent />
        </>
      );
    case "spacers":
      return (
        <>
          <ToolbarItem title="Add" icon={Plus} onAction={push} />
          <ToolbarSpacer sizing="fixed" />
          <ToolbarItem title="Share" icon={Share} />
          <ToolbarItem title="More" icon={Ellipsis} />
        </>
      );
    case "many":
      return (
        <>
          {[Plus, Share, Ellipsis, Star, Heart, Bell, Pencil, Funnel].map((Icon, i) => (
            <ToolbarItem key={i} title={["Add", "Share", "More", "Star", "Heart", "Bell", "Edit", "Filter"][i]} icon={Icon} onAction={i === 0 ? push : undefined} />
          ))}
        </>
      );
    case "bottom":
      return (
        <>
          <ToolbarItem title="Add" icon={Plus} onAction={push} />
          <ToolbarItem placement="bottomBar" title="Star" icon={Star} />
          <ToolbarSpacer placement="bottomBar" />
          <ToolbarItem placement="bottomBar" title="Share" icon={Share} />
          <ToolbarItem placement="bottomBar" title="More" icon={Ellipsis} />
        </>
      );
    case "none":
      return null;
    default:
      return (
        <>
          <ToolbarItem placement="topBarLeading" title="Star" icon={Star} />
          <ToolbarItem title="Add" icon={Plus} onAction={push} />
          <ToolbarItem title="Share" icon={Share} />
          <ToolbarItem title="More" icon={Ellipsis} />
        </>
      );
  }
}

/** SwiftUI's NavigationStack on a long page: scroll it under the bars, press the bar's buttons, a row to push, swipe from the leading edge to go back. */
export function NavigationDemo() {
  // (iPad windows read 50% in Settings; the iPhone and Duo 0.)
  const [settings, setSettings] = useDemoSettings({ backdrop: "aurora" });
  const { scheme } = settings;
  const [device, setDevice] = useState<Device>("window");
  const [mode, setMode] = useState<TitleDisplayMode>("large");
  const [tools, setTools] = useState<Tools>("icons");
  const [edge, setEdge] = useState<ScrollEdgeEffectStyle>("automatic");
  const [path, setPath] = useState<number[]>([]);
  const secondary = scheme === "dark" ? "rgba(235, 235, 245, 0.6)" : "rgba(60, 60, 67, 0.6)";
  const metrics = useMemo(() => metricsOf(device), [device]);
  const backdrop = settings.backdrop;

  const pageOf = useCallback(
    (depth: number): ReactElement<NavigationPageProps> => (
      <NavigationPage
        title={depth === 0 ? "Title" : `Detail ${depth}`}
        titleDisplayMode={depth === 0 ? mode : "inline"}
        scrollEdgeEffectStyle={edge}
        toolbar={depth === 0 ? toolbar(tools, () => setPath((p) => [...p, p.length])) : <ToolbarItem title="Add" icon={Plus} onAction={() => setPath((p) => [...p, p.length])} />}
      >
        <LongContent depth={depth} backdrop={backdrop} secondary={secondary} scheme={scheme} />
      </NavigationPage>
    ),
    [mode, edge, tools, backdrop, secondary, scheme],
  );
  const root = useMemo(() => pageOf(0), [pageOf]);
  const destination = useCallback((value: never) => pageOf((value as number) + 1), [pageOf]);

  const [tabs, setTabs] = useState(false);
  const [windowWidth, setWindowWidth] = useState(1200);
  useEffect(() => {
    const update = () => setWindowWidth(window.innerWidth);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  const padLike = device === "pad" || (device === "window" && windowWidth >= 668);
  const stack = <NavigationStack key={device} tabBar={tabs ? (padLike ? "top" : "bottom") : undefined} root={root} destination={destination} path={path} onPathChange={(p) => setPath(p as number[])} metrics={metrics} idiom={device === "phone" ? "phone" : device.startsWith("duo") ? "duo" : "pad"} />;
  const content = tabs ? (
    <TabView selection={0} onSelectionChange={() => {}} tabViewStyle="automatic" idiom={device === "window" ? "auto" : device === "phone" ? "phone" : device === "pad" ? "pad" : "duo"}>
      {["Home", "Radio", "Library"].map((title, i) => (
        <Tab key={title} value={i} title={title} icon={i === 0 ? <House size={24} /> : i === 1 ? <Radio size={24} /> : <Library size={24} />}>
          {stack}
        </Tab>
      ))}
    </TabView>
  ) : (
    stack
  );
  return (
    <GlassProvider scheme={scheme} tintAmount={settings.tintAmount}>
      <main data-scheme={scheme} className="demo" style={{ position: "fixed", inset: 0, overflow: "auto", colorScheme: scheme, background: scheme === "dark" ? "#111" : "#d9d9de" }}>
        {device === "window" ? (
          <div style={{ position: "absolute", inset: 0 }}>{content}</div>
        ) : (
          <div style={{ display: "flex", justifyContent: "center", padding: 24, minWidth: "min-content", minHeight: "min-content" }}>
            <div className="nav-device" style={{ ...SIZES[device], borderRadius: SIZES[device].radius, background: scheme === "dark" ? "#000" : "#fff" }}>
              {content}
            </div>
          </div>
        )}
        <DemoPanel title="Navigation bar" settings={settings} onChange={setSettings} startCollapsed>
          <Segmented label="Device" value={device} options={DEVICES} onChange={(d) => { setDevice(d); setPath([]); setSettings({ ...settings, tintAmount: d === "window" || d === "pad" ? 0.5 : 0 }); }} />
          <Segmented
            label="In a TabView"
            value={tabs ? "on" : "off"}
            options={[
              { value: "off", label: "Off" },
              { value: "on", label: "On" },
            ]}
            onChange={(v) => setTabs(v === "on")}
          />
          <Segmented
            label="Title"
            value={mode}
            options={[
              { value: "large", label: "Large" },
              { value: "inline", label: "Inline" },
              { value: "automatic", label: "Auto" },
            ]}
            onChange={setMode}
          />
          <Segmented
            label="Toolbar"
            value={tools}
            options={[
              { value: "icons", label: "Icons" },
              { value: "text", label: "Text" },
              { value: "prominent", label: "Tinted" },
              { value: "spacers", label: "Spacer" },
              { value: "many", label: "Many" },
              { value: "bottom", label: "Bottom" },
              { value: "none", label: "None" },
            ]}
            onChange={setTools}
          />
          <Segmented
            label="Scroll edge"
            value={edge}
            options={[
              { value: "automatic", label: "Auto" },
              { value: "soft", label: "Soft" },
              { value: "hard", label: "Hard" },
            ]}
            onChange={setEdge}
          />
        </DemoPanel>
      </main>
    </GlassProvider>
  );
}

/** A long page: rows over the backdrop, which scrolls with them, so everything the bar's glass and edge effect do shows. */
function LongContent({ depth, backdrop, secondary, scheme }: { depth: number; backdrop: BackdropId; secondary: string; scheme: "light" | "dark" }) {
  const image = backdrop === "mosaic" || backdrop === "sunset" || backdrop === "type" ? null : `url(/backdrops/${backdrop}.png)`;
  return (
    <div style={{ position: "relative" }}>
      {image ? <div aria-hidden="true" style={{ position: "absolute", inset: 0, backgroundImage: image, backgroundSize: "100% 874px" }} /> : null}
      <div style={{ position: "relative" }}>
        {Array.from({ length: 60 }, (_, i) => (
          <NavigationLink key={i} value={depth}>
            <span style={{ width: 48, height: 48, borderRadius: 10, background: PALETTE[(i + depth) % PALETTE.length], flex: "none" }} />
            <span style={{ display: "grid", gap: 2, color: image ? "#fff" : undefined, textShadow: image ? "0 1px 3px rgba(0,0,0,.5)" : undefined }}>
              <span style={{ fontSize: 17, fontWeight: 500, lineHeight: "20px", color: scheme === "dark" || image ? "#fff" : "#000" }}>Row {i + 1}</span>
              <span style={{ fontSize: 13, lineHeight: "16px", color: image ? "rgba(255,255,255,.85)" : secondary }}>{WORDS[i % WORDS.length]}</span>
            </span>
          </NavigationLink>
        ))}
      </div>
    </div>
  );
}
