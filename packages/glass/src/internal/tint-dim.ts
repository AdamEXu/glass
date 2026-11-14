import { useEffect, useSyncExternalStore } from "react";

let dimmers = 0;
const listeners = new Set<() => void>();

const changed = () => listeners.forEach((listener) => listener());

export const isTintDimmed = () => dimmers > 0;

export function subscribeTintDim(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useTintDimming(active: boolean) {
  useEffect(() => {
    if (!active) return;
    dimmers += 1;
    changed();
    return () => {
      dimmers -= 1;
      changed();
    };
  }, [active]);
}

export const useTintDimmed = () => useSyncExternalStore(subscribeTintDim, isTintDimmed, () => false);
