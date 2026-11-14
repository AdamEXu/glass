import { useGlassRender } from "../internal/settings";

/** The bars' own SVG backdrop filters (pill, selected ink, lens, glow) run only where glass does; elsewhere they draw flat stand-ins. */
export const useTabFilters = () => useGlassRender() === "glass";

/** The selection pill without its filter: about what it gives over the bar's own glass. */
export const PILL_FILL = { light: "rgba(0, 0, 0, 0.07)", dark: "rgba(255, 255, 255, 0.12)" };
