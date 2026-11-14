"use client";

import { createContext, useContext } from "react";
import type { Metrics } from "./metrics";

/**
 * What a NavigationStack's container tells it: a sheet its bar metrics, a tab bar where it sits (at the `top` on an iPad: a root page's
 * title goes and content scrolls under with no edge effect; at the `bottom`: its inset off the page's scroll view).
 */
export type NavigationHost = {
  metrics?: Metrics;
  tabBar?: "top" | "bottom";
  /** An app that swaps the system font has its inline title this much off. */
  inlineTitleOffset?: number;
  /** A stack in this host: what a drag in it scrolls (its top page). Returns the unregister. */
  register?: (scroller: () => HTMLElement | null) => () => void;
};

export const NavigationHostContext = createContext<NavigationHost | null>(null);

export const useNavigationHost = () => useContext(NavigationHostContext);
