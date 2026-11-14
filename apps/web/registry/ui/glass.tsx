"use client";

import "@adamexu/glass/styles.css";
import { GlassProvider as Provider, type GlassProviderProps } from "@adamexu/glass";
import { useEffect, useState, useSyncExternalStore } from "react";

export { Glass, GlassContainer, GlassSurface, isGlassSupported } from "@adamexu/glass";

type ThemeScheme = "light" | "dark" | "system";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
  return () => observer.disconnect();
}

function htmlScheme(): ThemeScheme {
  const classes = document.documentElement.classList;
  return classes.contains("dark") ? "dark" : classes.contains("light") ? "light" : "system";
}

/** The `.dark` / `.light` class next-themes and shadcn put on <html>; "system" without one. */
export function useThemeScheme(): ThemeScheme {
  return useSyncExternalStore(subscribe, htmlScheme, () => "system");
}

/**
 * A theme token (`--primary`) as an rgba() string the glass can tint with. Tokens are usually oklch(), which the
 * package does not parse, so a canvas converts them to sRGB.
 */
export function useThemeColor(token: string): string | undefined {
  const scheme = useThemeScheme();
  const [color, setColor] = useState<string>();
  useEffect(() => {
    const value = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
    const context = value ? document.createElement("canvas").getContext("2d", { willReadFrequently: true }) : null;
    if (!context) return setColor(undefined);
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    setColor(`rgba(${r}, ${g}, ${b}, ${Math.round((a / 255) * 1000) / 1000})`);
  }, [token, scheme]);
  return color;
}

/** A theme length (`--radius`) in px. */
export function useThemeLength(token: string, fallback: number): number {
  const scheme = useThemeScheme();
  const [length, setLength] = useState(fallback);
  useEffect(() => {
    const probe = document.createElement("div");
    probe.style.cssText = `position:absolute;visibility:hidden;width:var(${token})`;
    document.body.appendChild(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    setLength(width || fallback);
  }, [token, fallback, scheme]);
  return length;
}

export function GlassProvider({ scheme, ...props }: GlassProviderProps) {
  const theme = useThemeScheme();
  return <Provider scheme={scheme ?? theme} {...props} />;
}
