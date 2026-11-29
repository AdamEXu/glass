"use client";

import { createContext, type ReactNode, useContext, useMemo } from "react";
import { DEFAULT_TINT_AMOUNT, type GlassScheme } from "./material";

/** System-wide inputs to every piece of glass, which SwiftUI reads from the environment and Settings. */
export type GlassSettings = {
  /** The color scheme (`.preferredColorScheme`). */
  scheme: GlassScheme;
  /**
   * Settings › Appearance › Liquid Glass › Tint Amount, 0 (most clear) through
   * 1 (most tinted). iOS's default is the middle.
   */
  tintAmount: number;
  /** The device, for what differs by it (a press's reach, container/motion.ts). "auto": a window under 668 pt wide is a phone, as TabView's bars lay out; else an iPad. */
  idiom: "auto" | "phone" | "pad" | "duo";
};

const DEFAULT_SETTINGS: GlassSettings = { scheme: "light", tintAmount: DEFAULT_TINT_AMOUNT, idiom: "auto" };

const GlassSettingsContext = createContext<GlassSettings>(DEFAULT_SETTINGS);

/** Provides the color scheme and Liquid Glass Tint Amount to the `GlassEffect`s inside. */
export function GlassProvider({
  scheme = DEFAULT_SETTINGS.scheme,
  tintAmount = DEFAULT_SETTINGS.tintAmount,
  idiom = DEFAULT_SETTINGS.idiom,
  children,
}: Partial<GlassSettings> & { children?: ReactNode }) {
  const value = useMemo(() => ({ scheme, tintAmount, idiom }), [scheme, tintAmount, idiom]);
  return <GlassSettingsContext.Provider value={value}>{children}</GlassSettingsContext.Provider>;
}

export function useGlassSettings(): GlassSettings {
  return useContext(GlassSettingsContext);
}
