"use client";

import { Calendar, Layers, TextCursorInput, ToggleRight } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { GlassProvider } from "@adamexu/glass";
import { PresentationRoot } from "@adamexu/glass";
import { DEFAULT_SYSTEM_UI, setSystemUI, type CutoutMode, type SystemUI } from "@adamexu/glass";
import { CameraCutout, type Signal, StatusBar } from "@adamexu/glass";
import { useEnvInsets } from "@adamexu/glass";
import { Tab, TabView } from "@adamexu/glass";
import { ControlsView } from "./ControlsView";
import { DeviceContext, deviceFor, type DeviceName, useDevice } from "./device";
import { InputView } from "./InputView";
import { PickersView } from "./PickersView";
import { PresentationView } from "./PresentationView";

const never = () => () => {};

const windowSize = {
  subscribe(changed: () => void) {
    window.addEventListener("resize", changed);
    return () => window.removeEventListener("resize", changed);
  },
  get: () => `${window.innerWidth}x${window.innerHeight}`,
};

const systemScheme = {
  subscribe(changed: () => void) {
    const query = matchMedia("(prefers-color-scheme: dark)");
    query.addEventListener("change", changed);
    return () => query.removeEventListener("change", changed);
  },
  get: () => (matchMedia("(prefers-color-scheme: dark)").matches ? ("dark" as const) : ("light" as const)),
};

/**
 * GlassDemo's app (GlassDemo/GlassDemo/ContentView.swift, the tab view of its four screens) rebuilt from the library's components, screen for screen.
 * `?idiom=phone|duo` (`&screen=inner`) shows that device's frame, `auto` (the default) a browser window as an iPad window; `?scheme=light|dark`, else the system's.
 * `?idiom=duo&screen=auto` fills the window, a real foldable's: its width says which screen, so folding switches it, and height which way it's held. `&screen=portrait` is the inner screen held upright.
 * `&statusbar=0` hides the status bar and frees its room. `&cutout=on|hidden|0`: the camera hole and its room, its room alone, neither; `hidden` by default on `screen=auto`, whose device has a hole of its own.
 * `&time=9:41` stops the clock; `&signal=none` draws iOS's no-service dots, as the sim's stills have them.
 */
export function GlassDemoApp() {
  const params = useSearchParams();
  const mounted = useSyncExternalStore(never, () => true, () => false);
  const size = useSyncExternalStore(windowSize.subscribe, windowSize.get, () => "0x0");
  const system = useSyncExternalStore(systemScheme.subscribe, systemScheme.get, () => "light" as const);
  const asked = params.get("scheme");
  const scheme = asked === "dark" || asked === "light" ? asked : system;
  const idiom = params.get("idiom");
  const [width, height] = size.split("x").map(Number);
  const screen = params.get("screen");
  const fill = idiom === "duo" && screen === "auto";
  const env = useEnvInsets(fill);
  const inner = fill ? width >= 668 : screen === "inner" || screen === "portrait";
  const upright = fill ? height > width : screen === "portrait";
  const name: DeviceName = idiom === "phone" || idiom === "iphone" ? "phone" : idiom === "duo" ? (inner ? (upright ? "duoPortrait" : "duoInner") : "duoOuter") : "pad";
  const cutoutParam = params.get("cutout");
  const cutout: CutoutMode = cutoutParam === "0" || cutoutParam === "off" ? "off" : cutoutParam === "hidden" ? "hidden" : cutoutParam === "on" ? "on" : fill ? "hidden" : "on";
  const ui: SystemUI = { ...DEFAULT_SYSTEM_UI, statusBar: params.get("statusbar") !== "0", cutout, envTop: fill ? env.top : undefined };
  // (Before anything below reads it: the sheets, menus and alerts' room comes from here.)
  setSystemUI(ui);
  const hasColumn = name === "duoOuter" || name === "duoInner";
  const device = deviceFor(name, width, height, fill, ui, { bottom: Math.max(0, env.bottom - 24), leading: env.left, trailing: Math.max(0, env.right - (hasColumn ? 24 : 0)) });
  const page = scheme === "dark" ? "#000" : "#fff";
  return (
    <main data-scheme={scheme} style={{ position: "fixed", inset: 0, overflow: "hidden", colorScheme: scheme, background: fill ? (scheme === "dark" ? "#000" : "#f2f2f7") : page }}>
      {/* (On the root: sheets are portals.) The app swaps the system font for Inter, and rows are that body line + 30. */}
      <style>{":root { --list-row-min: 50.67px; --menu-text-y: -1px; } @media (min-resolution: 2.5dppx) { :root { --menu-text-y: -0.5px; } } .glass-segmented__text[data-medium] { font-weight: 400; }"}</style>
      {mounted ? (
        <div data-app-window style={{ position: "absolute", left: device.frame.x, top: device.frame.y, width: device.frame.width, height: device.frame.height, overflow: "hidden" }}>
          <GlassProvider scheme={scheme} tintAmount={params.get("tint") ? Number(params.get("tint")) : device.tintAmount} idiom={name === "phone" ? "phone" : name === "pad" ? "pad" : "duo"}>
            <DeviceContext.Provider value={device}>
              <PresentationRoot idiom={device.presentation} window={device.frame}>
                <ContentView />
              </PresentationRoot>
            </DeviceContext.Provider>
          </GlassProvider>
          {ui.statusBar ? <StatusBar pose={device.pose} scheme={scheme} cutout={cutout} time={params.get("time") ?? undefined} appName="Glass Demo" signal={params.get("signal") === "none" ? ("none" satisfies Signal) : "full"} width={device.frame.width} /> : null}
          <CameraCutout pose={device.pose} mode={cutout} width={device.frame.width} />
        </div>
      ) : null}
    </main>
  );
}

// Stable, so a selection change doesn't re-render the screens it doesn't show.
const CONTROLS = <ControlsView />;
const INPUT = <InputView />;
const PICKERS = <PickersView />;
const PRESENTATION = <PresentationView />;

/** ContentView.swift. */
function ContentView() {
  const [selection, setSelection] = useState("controls");
  const device = useDevice();
  return (
    <TabView selection={selection} onSelectionChange={setSelection} idiom={device.tabs}>
      <Tab value="controls" title="Controls" icon={<ToggleRight size={24} strokeWidth={2} />}>
        {CONTROLS}
      </Tab>
      <Tab value="input" title="Input" icon={<TextCursorInput size={24} strokeWidth={2} />}>
        {INPUT}
      </Tab>
      <Tab value="pickers" title="Pickers" icon={<Calendar size={24} strokeWidth={2} />}>
        {PICKERS}
      </Tab>
      <Tab value="presentation" title="Presentation" icon={<Layers size={24} strokeWidth={2} />}>
        {PRESENTATION}
      </Tab>
    </TabView>
  );
}
