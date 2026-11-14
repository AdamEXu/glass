"use client";

import { createContext, type ReactNode, type RefObject, useContext, useMemo } from "react";

export type Rgb = readonly [number, number, number];

/**
 * What a text field needs from the view it sits in. A List row provides `surface` (its card colour, which the opaque
 * selection fill blends over); a NavigationStack page or a standalone List provides `scroller` (the keyboard inset goes on
 * it, and the edit menu is clamped to its frame and opens below the text near its top) and `keepFocus` (a press there
 * leaves the focused field focused, as a tap on a row margin, page or bar does on iOS).
 */
export type TextHost = {
  surface: Rgb | null;
  scroller: RefObject<HTMLElement | null> | null;
  keepFocus: readonly RefObject<HTMLElement | null>[];
};

const ROOT: TextHost = { surface: null, scroller: null, keepFocus: [] };

const TextHostContext = createContext<TextHost>(ROOT);

export const useTextHost = () => useContext(TextHostContext);

export function TextHostProvider({ surface, scroller, keepFocus, children }: { surface?: Rgb; scroller?: RefObject<HTMLElement | null>; keepFocus?: RefObject<HTMLElement | null>; children: ReactNode }) {
  const parent = useTextHost();
  const value = useMemo<TextHost>(
    () => ({
      surface: surface ?? parent.surface,
      scroller: scroller ?? parent.scroller,
      keepFocus: keepFocus ? [...parent.keepFocus, keepFocus] : parent.keepFocus,
    }),
    [parent, surface, scroller, keepFocus],
  );
  return <TextHostContext.Provider value={value}>{children}</TextHostContext.Provider>;
}
