import { act } from "react";

/** A matchMedia whose answers the test sets, and which notifies like the real one. */
export function fakeMedia(initial: Record<string, boolean> = {}) {
  const state = { ...initial };
  const lists = new Map<string, Set<() => void>>();
  const original = window.matchMedia;
  window.matchMedia = (query: string) => {
    if (!lists.has(query)) lists.set(query, new Set());
    const listeners = lists.get(query)!;
    return {
      media: query,
      get matches() {
        return !!state[query];
      },
      onchange: null,
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    } as unknown as MediaQueryList;
  };
  return {
    set(query: string, matches: boolean) {
      state[query] = matches;
      act(() => lists.get(query)?.forEach((listener) => listener()));
    },
    restore: () => (window.matchMedia = original),
  };
}

