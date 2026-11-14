import { useSyncExternalStore } from "react";
import { supportedOverride } from "./testing";

type NavigatorLike = {
  userAgent?: string;
  userAgentData?: { brands?: readonly { brand: string }[] } | null;
};

const CHROMIUM_BRANDS = new Set(["Chromium", "Google Chrome", "Microsoft Edge"]);

export function detectChromium(nav: NavigatorLike | undefined): boolean {
  if (!nav) return false;
  const brands = nav.userAgentData?.brands;
  if (brands?.length) return brands.some(({ brand }) => CHROMIUM_BRANDS.has(brand));
  // userAgentData is only exposed to secure contexts. Every browser on iOS is WebKit, whatever its name.
  const ua = nav.userAgent ?? "";
  if (/Firefox\/|FxiOS|CriOS|EdgiOS|OPiOS|iPhone|iPad|iPod/.test(ua)) return false;
  return /\b(?:Chrome|Chromium|HeadlessChrome)\/\d/.test(ua);
}

let detected: boolean | undefined;

export function isGlassSupported(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const forced = supportedOverride();
  if (forced !== null) return forced;
  return (detected ??= detectChromium(navigator as NavigatorLike));
}

const noSubscription = () => () => {};
const unknown = () => null;

/** Null on the server and while hydrating, so the first client render matches the server's. */
export const useGlassSupported = (): boolean | null => useSyncExternalStore(noSubscription, isGlassSupported, unknown);

type MediaStore = { subscribe: (changed: () => void) => () => void; matches: () => boolean };

const stores = new Map<string, MediaStore>();
let storesFor: typeof window.matchMedia | null = null;

function mediaStore(query: string): MediaStore {
  if (storesFor !== window.matchMedia) {
    stores.clear();
    storesFor = window.matchMedia;
  }
  let store = stores.get(query);
  if (!store) {
    const list = window.matchMedia(query);
    store = {
      subscribe(changed) {
        list.addEventListener("change", changed);
        return () => list.removeEventListener("change", changed);
      },
      matches: () => list.matches,
    };
    stores.set(query, store);
  }
  return store;
}

const serverStore: MediaStore = { subscribe: noSubscription, matches: () => false };

export function useMediaQuery(query: string): boolean | null {
  const store = typeof window === "undefined" || !window.matchMedia ? serverStore : mediaStore(query);
  return useSyncExternalStore(store.subscribe, store.matches, unknown);
}

export const PREFERS_DARK = "(prefers-color-scheme: dark)";

export const useReducedMotion = () => useMediaQuery("(prefers-reduced-motion: reduce)") === true;

export const useReducedTransparency = () => useMediaQuery("(prefers-reduced-transparency: reduce)") === true;
