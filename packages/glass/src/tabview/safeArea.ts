import { useEffect, useState } from "react";

const NONE = { top: 0, left: 0, bottom: 0, right: 0 };

/** `env(safe-area-inset-*)` in px. Nothing exposes it to script, so it is read off a probe element. */
export function useEnvInsets() {
  const [insets, setInsets] = useState(NONE);
  useEffect(() => {
    const probe = document.createElement("div");
    probe.style.cssText =
      "position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
    document.body.append(probe);
    const read = () => {
      const style = getComputedStyle(probe);
      const next = { top: parseFloat(style.paddingTop) || 0, left: parseFloat(style.paddingLeft) || 0, bottom: parseFloat(style.paddingBottom) || 0, right: parseFloat(style.paddingRight) || 0 };
      setInsets((last) => (last.top === next.top && last.left === next.left && last.bottom === next.bottom && last.right === next.right ? last : next));
    };
    read();
    window.addEventListener("resize", read);
    return () => {
      window.removeEventListener("resize", read);
      probe.remove();
    };
  }, []);
  return insets;
}
