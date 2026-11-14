"use client";

import { GlassProvider as Provider, type GlassSettings } from "@adamexu/glass";
import { type ReactNode, useSyncExternalStore } from "react";

export { GlassEffect, GlassEffectContainer, type CornerStyle, type Glass, type GlassShape } from "@adamexu/glass";

export type GlassProviderProps = Partial<GlassSettings> & { children?: ReactNode };

type Scheme = GlassSettings["scheme"];

const DARK_QUERY = "(prefers-color-scheme: dark)";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  const media = matchMedia(DARK_QUERY);
  media.addEventListener("change", onChange);
  return () => {
    observer.disconnect();
    media.removeEventListener("change", onChange);
  };
}

function htmlScheme(): Scheme {
  const classes = document.documentElement.classList;
  if (classes.contains("dark")) return "dark";
  if (classes.contains("light")) return "light";
  return matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

export function useThemeScheme(): Scheme {
  return useSyncExternalStore(subscribe, htmlScheme, () => "light");
}

export function GlassProvider({ scheme, ...props }: GlassProviderProps) {
  const theme = useThemeScheme();
  return <Provider scheme={scheme ?? theme} {...props} />;
}
