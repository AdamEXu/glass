"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import { DEFAULT_TINT_AMOUNT, type GlassScheme, type Material, materialFor, materialsVersion, subscribeMaterials } from "../material";
import { PREFERS_DARK, useGlassSupported, useMediaQuery, useReducedTransparency } from "./media";

export type GlassIdiom = "auto" | "phone" | "pad";

export type GlassSettings = {
  scheme: GlassScheme;
  tintAmount: number;
  idiom: GlassIdiom;
  fallback: "frost" | "none";
};

export const DEFAULT_SETTINGS: GlassSettings = { scheme: "light", tintAmount: DEFAULT_TINT_AMOUNT, idiom: "auto", fallback: "frost" };

const DARK_DEFAULTS: GlassSettings = { ...DEFAULT_SETTINGS, scheme: "dark" };

export const GlassSettingsContext = createContext<GlassSettings | null>(null);

/** Outside a provider, the defaults: the scheme follows the system's. */
export function useGlassSettings(): GlassSettings {
  const dark = useMediaQuery(PREFERS_DARK);
  return useContext(GlassSettingsContext) ?? (dark ? DARK_DEFAULTS : DEFAULT_SETTINGS);
}

/**
 * How glass draws: "glass" in Chromium, "frost" (a CSS blur) or "none" elsewhere, "opaque" under reduced transparency.
 * "pending" on the server and while hydrating: the same box and content, nothing drawn yet.
 */
export type GlassRender = "pending" | "glass" | "frost" | "opaque" | "none";

export function useGlassRender(): GlassRender {
  const { fallback } = useGlassSettings();
  const supported = useGlassSupported();
  const reduced = useReducedTransparency();
  if (supported === null) return "pending";
  if (!supported && fallback === "none") return "none";
  if (reduced) return "opaque";
  return supported ? "glass" : "frost";
}

// Window width where iOS switches its bars from phone to pad layout.
const PAD_FROM = 668;

const subscribeResize = (changed: () => void) => {
  window.addEventListener("resize", changed);
  return () => window.removeEventListener("resize", changed);
};

export function useIdiom(): "phone" | "pad" {
  const { idiom } = useGlassSettings();
  const wide = useSyncExternalStore(
    subscribeResize,
    () => window.innerWidth >= PAD_FROM,
    () => false,
  );
  return idiom === "auto" ? (wide ? "pad" : "phone") : idiom;
}

export function useMaterial(variant: "regular" | "clear" | "identity", scheme: GlassScheme, tintAmount: number): Material | null {
  useSyncExternalStore(subscribeMaterials, materialsVersion, materialsVersion);
  return variant === "identity" ? null : materialFor(variant, scheme, tintAmount);
}

export const useMaterialsVersion = () => useSyncExternalStore(subscribeMaterials, materialsVersion, materialsVersion);
