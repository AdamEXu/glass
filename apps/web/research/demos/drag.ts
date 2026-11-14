"use client";

import type { PointerEvent as ReactPointerEvent } from "react";

/**
 * Starts a drag from a pointerdown: `onMove` gets the pointer's travel (px)
 * since the press, until it lifts. Listens on the window, so the glass under
 * the finger keeps its own pointer capture (its press glow and stretch).
 */
export function startDrag(event: ReactPointerEvent, onMove: (dx: number, dy: number) => void, onEnd?: () => void) {
  if (event.button !== 0) return;
  event.stopPropagation();
  const id = event.pointerId;
  const x0 = event.clientX;
  const y0 = event.clientY;
  const move = (e: PointerEvent) => {
    if (e.pointerId === id) onMove(e.clientX - x0, e.clientY - y0);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    onEnd?.();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
}
