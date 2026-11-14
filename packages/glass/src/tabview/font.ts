import { createContext, type RefObject, useContext, useLayoutEffect, useState } from "react";

export const DEFAULT_FONT_FAMILY = "Inter, system-ui, sans-serif";

export const TabFontContext = createContext(DEFAULT_FONT_FAMILY);

export const useTabFont = () => useContext(TabFontContext);

/** Canvas text takes a concrete family list, not `var(--glass-font)`: read what the element resolved it to. */
export function useResolvedFontFamily(ref: RefObject<HTMLElement | null>): string {
  const [family, setFamily] = useState(DEFAULT_FONT_FAMILY);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const resolved = getComputedStyle(element).fontFamily;
    if (resolved) setFamily(resolved);
  });
  return family;
}
