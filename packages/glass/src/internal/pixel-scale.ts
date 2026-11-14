import { useLayoutEffect, useState } from "react";

/** Whole device pixels per CSS px, as iOS's display scale. */
export function usePixelScale(): number {
  const [scale, setScale] = useState(3);
  useLayoutEffect(() => {
    const update = () => setScale(Math.max(1, Math.round(window.devicePixelRatio || 1)));
    update();
    const query = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return scale;
}
