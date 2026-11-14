"use client";

import { useEffect, useState } from "react";

const NONE = { top: 0, left: 0, bottom: 0, right: 0 };

/** The browser's `env(safe-area-inset-*)`, in pt: a real device's cutouts. It's read off an element, since nothing else exposes it. */
export function useEnvInsets(enabled: boolean) {
  const [insets, setInsets] = useState(NONE);
  useEffect(() => {
    if (!enabled) return;
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
    document.body.append(probe);
    const read = () => {
      const style = getComputedStyle(probe);
      const next = { top: parseFloat(style.paddingTop), left: parseFloat(style.paddingLeft), bottom: parseFloat(style.paddingBottom), right: parseFloat(style.paddingRight) };
      setInsets((last) => (last.top === next.top && last.left === next.left && last.bottom === next.bottom && last.right === next.right ? last : next));
    };
    read();
    window.addEventListener("resize", read);
    return () => {
      window.removeEventListener("resize", read);
      probe.remove();
    };
  }, [enabled]);
  return insets;
}
