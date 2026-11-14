"use client";

import { type ReactNode, useMemo } from "react";
import { configureWorker } from "./engine/pool";
import { PREFERS_DARK, useMediaQuery } from "./internal/media";
import { DEFAULT_SETTINGS, type GlassIdiom, GlassSettingsContext } from "./internal/settings";
import type { GlassScheme } from "./material";

export type GlassProviderProps = {
  scheme?: "system" | "light" | "dark";
  tintAmount?: number;
  idiom?: GlassIdiom;
  fallback?: "frost" | "none";
  workerUrl?: string;
  children?: ReactNode;
};

function useResolvedScheme(scheme: "system" | "light" | "dark"): GlassScheme {
  const dark = useMediaQuery(PREFERS_DARK);
  if (scheme !== "system") return scheme;
  return dark ? "dark" : "light";
}

export function GlassProvider({ scheme = "system", tintAmount = DEFAULT_SETTINGS.tintAmount, idiom = DEFAULT_SETTINGS.idiom, fallback = DEFAULT_SETTINGS.fallback, workerUrl, children }: GlassProviderProps) {
  // Children ask for maps in their own effects, which run before this component's: the worker must be set up during render.
  if (workerUrl !== undefined && typeof window !== "undefined") configureWorker({ url: workerUrl });
  const resolved = useResolvedScheme(scheme);
  const value = useMemo(() => ({ scheme: resolved, tintAmount, idiom, fallback }), [resolved, tintAmount, idiom, fallback]);
  return <GlassSettingsContext.Provider value={value}>{children}</GlassSettingsContext.Provider>;
}
