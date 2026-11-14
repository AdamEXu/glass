"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import { DEFAULT_TINT_AMOUNT, type GlassScheme, type Material, materialFor, materialsVersion, subscribeMaterials } from "../material";

export type GlassIdiom = "auto" | "phone" | "pad";

export type GlassSettings = {
  scheme: GlassScheme;
  tintAmount: number;
  idiom: GlassIdiom;
  fallback: "frost" | "none";
};

export const DEFAULT_SETTINGS: GlassSettings = { scheme: "light", tintAmount: DEFAULT_TINT_AMOUNT, idiom: "auto", fallback: "frost" };

export const GlassSettingsContext = createContext<GlassSettings>(DEFAULT_SETTINGS);

export function useGlassSettings(): GlassSettings {
  return useContext(GlassSettingsContext);
}

const PAD_FROM = 668;

const subscribeResize = (changed: () => void) => {
  window.addEventListener("resize", changed);
  return () => window.removeEventListener("resize", changed);
};

/** "auto" is a phone under 668 px of window width, as iOS lays its bars out; on the server, a phone. */
export function useIdiom(): "phone" | "pad" {
  const { idiom } = useGlassSettings();
  const wide = useSyncExternalStore(
    subscribeResize,
    () => window.innerWidth >= PAD_FROM,
    () => false,
  );
  return idiom === "auto" ? (wide ? "pad" : "phone") : idiom;
}

/** The material for glass of `variant` under the current settings; null while its tables load. Re-renders when they arrive. */
export function useMaterial(variant: "regular" | "clear" | "identity", scheme: GlassScheme, tintAmount: number): Material | null {
  useSyncExternalStore(subscribeMaterials, materialsVersion, materialsVersion);
  return variant === "identity" ? null : materialFor(variant, scheme, tintAmount);
}

export const useMaterialsVersion = () => useSyncExternalStore(subscribeMaterials, materialsVersion, materialsVersion);
