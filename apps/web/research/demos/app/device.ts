import { createContext, useContext } from "react";
import { duoMetrics, type Metrics, padMetrics, phoneMetrics } from "@adamexu/glass";
import type { Frame, Idiom as PresentationIdiom } from "@adamexu/glass";
import { DEFAULT_SYSTEM_UI, type Insets, type Pose, type SystemUI } from "@adamexu/glass";

export type DeviceName = "phone" | "pad" | "duoOuter" | "duoInner" | "duoPortrait";

/** What SwiftUI reads from the trait collection: which device this is, what its bars do at this window's size. */
export type Device = {
  /** `TabView`'s, `NavigationStack`'s and the controls' idiom. */
  tabs: "phone" | "pad" | "duo";
  presentation: PresentationIdiom;
  pose: Pose;
  metrics: Metrics;
  /** Where the TabView's bar is. */
  tabBar: "top" | "bottom";
  /** The window, in the page. */
  frame: Frame;
  tintAmount: number;
};

const FRAMES = { phone: [402, 874], duoOuter: [466, 678], duoInner: [951, 669], duoPortrait: [669, 951] } as const;

/**
 * A device's screen, in the middle of the browser window (on whole pixels: glass hates half ones), or all of the window if it's smaller. An iPad is the window.
 * `cut`: what a real device's `env(safe-area-inset-*)` takes past this layout's own insets (only when `fill`): the window's cut for it, so a camera can't cover anything.
 */
export function deviceFor(name: DeviceName, width: number, height: number, fill = false, ui: SystemUI = DEFAULT_SYSTEM_UI, cut: Omit<Insets, "top"> = { bottom: 0, leading: 0, trailing: 0 }): Device {
  if (name === "pad") {
    const regular = width >= 668;
    return { tabs: "pad", presentation: "pad", pose: "pad", metrics: padMetrics(true, ui), tabBar: regular ? "top" : "bottom", frame: { x: 0, y: 0, width, height }, tintAmount: 0.5 };
  }
  const [W, H] = FRAMES[name];
  const w = fill ? width - cut.leading - cut.trailing : Math.min(W, width);
  const h = fill ? height - cut.bottom : Math.min(H, height);
  const frame = { x: fill ? cut.leading : Math.round((width - w) / 2), y: fill ? 0 : Math.round((height - h) / 2), width: w, height: h };
  if (name === "phone") return { tabs: "phone", presentation: "phone", pose: "phone", metrics: phoneMetrics(ui), tabBar: "bottom", frame, tintAmount: 0.5 };
  const screen = name === "duoOuter" ? "outer" : name === "duoInner" ? "innerLandscape" : "innerPortrait";
  return {
    tabs: "duo",
    presentation: name === "duoOuter" ? "duoOuter" : "duoInner",
    pose: name === "duoOuter" ? "duoOuter" : name === "duoInner" ? "duoInnerLandscape" : "duoInnerPortrait",
    metrics: duoMetrics(screen, ui),
    tabBar: "bottom",
    frame,
    tintAmount: 0.5,
  };
}

export const DeviceContext = createContext<Device>(deviceFor("phone", 402, 874));
export const useDevice = () => useContext(DeviceContext);
