"use client";

import { useEffect } from "react";

function snapAll() {
  const dpr = window.devicePixelRatio || 1;
  for (const element of document.querySelectorAll<HTMLElement>("[data-snap]")) {
    const box = element.getBoundingClientRect();
    const left = Number(element.dataset.snapX ?? 0);
    const top = Number(element.dataset.snapY ?? 0);
    const x = box.left - left;
    const y = box.top - top;
    const dx = Math.round(x * dpr) / dpr - x;
    const dy = Math.round(y * dpr) / dpr - y;
    if (Math.abs(dx - left) < 0.01 && Math.abs(dy - top) < 0.01) continue;
    element.dataset.snapX = String(dx);
    element.dataset.snapY = String(dy);
    element.style.left = dx ? `${dx}px` : "";
    element.style.top = dy ? `${dy}px` : "";
  }
}

// Glass draws its maps on the device-pixel grid: a frame half a pixel off it blurs every map. Text above a demo leaves
// fractional offsets, so each glass host marked data-snap is nudged onto the grid with a relative offset (never a transform).
export function PixelSnap() {
  useEffect(() => {
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(snapAll);
    };
    snapAll();
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    window.addEventListener("resize", schedule);
    document.fonts?.ready.then(schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return null;
}
