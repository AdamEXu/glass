"use client";

import { GlassProvider } from "@adamexu/glass";
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState, useSyncExternalStore } from "react";
import { THEME_KEY as KEY } from "./theme-script";

export type ThemeMode = "system" | "light" | "dark";
export type Scheme = "light" | "dark";

const DARK = "(prefers-color-scheme: dark)";

const listeners = new Set<() => void>();

function readMode(): ThemeMode {
  try {
    const stored = localStorage.getItem(KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

function subscribeMode(changed: () => void) {
  listeners.add(changed);
  const storage = (event: StorageEvent) => event.key === KEY && changed();
  window.addEventListener("storage", storage);
  return () => {
    listeners.delete(changed);
    window.removeEventListener("storage", storage);
  };
}

function writeMode(mode: ThemeMode) {
  try {
    if (mode === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, mode);
  } catch {}
  const root = document.documentElement;
  if (mode === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", mode);
  for (const changed of listeners) changed();
}

function subscribeDark(changed: () => void) {
  const query = matchMedia(DARK);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

type ThemeApi = {
  mode: ThemeMode;
  scheme: Scheme;
  setMode: (mode: ThemeMode) => void;
  tintAmount: number;
  setTintAmount: (value: number) => void;
};

const ThemeContext = createContext<ThemeApi | null>(null);

export function useTheme(): ThemeApi {
  const api = useContext(ThemeContext);
  if (!api) throw new Error("useTheme outside SiteTheme");
  return api;
}

export function SiteTheme({ children }: { children: ReactNode }) {
  const mode = useSyncExternalStore(subscribeMode, readMode, () => "system" as ThemeMode);
  const systemDark = useSyncExternalStore(subscribeDark, () => matchMedia(DARK).matches, () => false);
  const scheme: Scheme = mode === "system" ? (systemDark ? "dark" : "light") : mode;
  const [tintAmount, setTintAmount] = useState(0.5);
  const setMode = useCallback((next: ThemeMode) => writeMode(next), []);
  const api = useMemo(() => ({ mode, scheme, setMode, tintAmount, setTintAmount }), [mode, scheme, setMode, tintAmount]);
  return (
    <ThemeContext.Provider value={api}>
      <GlassProvider scheme={scheme} tintAmount={tintAmount}>
        {children}
      </GlassProvider>
    </ThemeContext.Provider>
  );
}
