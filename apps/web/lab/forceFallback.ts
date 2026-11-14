// ?force=fallback poses as Firefox before the library first asks, to see the fallback in Chrome. Needs a full page load.
if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("force") === "fallback") {
  Object.defineProperty(navigator, "userAgentData", { value: undefined, configurable: true });
  Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:144.0) Gecko/20100101 Firefox/144.0", configurable: true });
}

/** ?material=none: the provider's `fallback="none"`. */
export const fallbackMode = (): "frost" | "none" => (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("material") === "none" ? "none" : "frost");
