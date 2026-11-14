/**
 * Query parameters of the `/tabbar` fixture. Same names and units as
 * `TabBarParameters` in GlassDemo/Fixtures/TabBarFixture.swift (launch
 * arguments). Three defaults are the demo page's, not the Swift fixture's:
 * `idiom=auto` (a browser window is an iPad window), `style=sidebarAdaptable`
 * and `customize=1`; captures pin them (web/scripts/fixture-url.mjs).
 */
export type TabBarFixtureParameters = {
  tabs: number;
  selected: number;
  search: boolean;
  badges: Record<number, string>;
  style: "automatic" | "sidebarAdaptable" | "tabBarOnly";
  sections: boolean;
  minimize: "automatic" | "onScrollDown" | "onScrollUp" | "never";
  accessory: boolean;
  /** `#RRGGBB`, or the name of a PNG in public/backdrops, tiled 1:1 from the top-left. */
  backdrop: string;
  scheme: "light" | "dark";
  /** Web only: the Liquid Glass Tint Amount (0-1); on iOS the system setting (iPhone 0, iPad 0.5 by default). */
  tintAmount: number;
  /** Web only: the device emulated (iOS: the simulator it runs on); `auto`, an iPad window as wide as the page. */
  idiom: "auto" | "phone" | "pad" | "duo";
  /** `.defaultTabBarPlacement` (iPhone Duo). */
  placement: "automatic" | "sidebar" | "tabBar";
  /**
   * Web only: the window's safe-area insets "top,left,bottom,right" (iOS: the
   * system's; the iPad capture tools pass what the iOS dump reports).
   */
  safe: { top: number; left: number; bottom: number; right: number } | undefined;
  /** Web only, for comparisons: the iPad top bar's cell widths as iOS laid them out (with SF). */
  cells: number[] | undefined;
  /** Web only, for comparisons: start in Edit mode (iOS: tap the sidebar's Edit). */
  editing: boolean;
  /** Tabs as Photos has them, sections and all. `auto`: on iPad layouts, when the page asks for nothing else. */
  demo: "off" | "photos" | "auto";
  focus: boolean;
  /** `.tabViewCustomization($customization)`: Edit mode and hold-to-customize (iOS: `-customize NO` leaves it off). */
  customize: boolean;
  /** `list`: content laid out in the TabView's safe area (magenta cards) over white; default the backdrop. */
  content: "backdrop" | "list";
  /** Web only: show the parameter list over the page. */
  help: boolean;
};

/** Every parameter, its values, and the demo's default, for `?help=1`. */
export const TAB_BAR_PARAMETER_HELP: [string, string, string][] = [
  ["idiom", "auto | phone (iphone) | pad (ipad) | duo", "auto: an iPad window as wide as the page (compact < 668 pt)"],
  ["style", "automatic | sidebarAdaptable | tabBarOnly", "sidebarAdaptable"],
  ["customize", "1 | 0", "1: Edit mode, hold a tab to customize"],
  ["tabs", "1-8", "4"],
  ["selected", "tab index", "0"],
  ["search", "1 | 0", "0: a search tab"],
  ["badges", "index:text,…", "none (e.g. 0:3,2:New)"],
  ["sections", "1 | 0", "0: a TabSection in the sidebar"],
  ["minimize", "automatic | onScrollDown | onScrollUp | never", "automatic (iPhone)"],
  ["accessory", "1 | 0", "0: a bottom accessory (iPhone)"],
  ["placement", "automatic | sidebar | tabBar", "automatic (iPhone Duo)"],
  ["backdrop", "#RRGGBB | stripes | dots | lines | …", "stripes"],
  ["scheme", "light | dark", "light"],
  ["tintAmount", "0-1", "0.5, iOS's default"],
  ["safe", "top,left,bottom,right (pt)", "the device's"],
  ["cells", "w,w,… (pt)", "Inter-sized (comparisons only)"],
  ["demo", "photos | off", "Tabs as Photos' sidebar has them; the default at iPad widths when no idiom, tabs or style are asked for"],
  ["editing", "1 | 0", "0: start in Edit mode (comparisons only)"],
  ["focus", "1 | 0", "1: the selected sidebar row as with focus (blue); 0: without (gray)"],
  ["content", "backdrop | list", "backdrop (list: cards in the safe area, to see bars and sidebars inset content)"],
  ["help", "1", "this list"],
];

/** The tabs every fixture draws from, in order. Same list as `TabSpec.all` in the Swift fixture. */
export const TAB_SPECS = [
  { title: "Home", icon: "house" },
  { title: "Library", icon: "library" },
  { title: "Radio", icon: "radio" },
  { title: "Favorites", icon: "star" },
  { title: "Inbox", icon: "inbox" },
  { title: "Music", icon: "music" },
  { title: "Photos", icon: "image" },
  { title: "Settings", icon: "settings" },
] as const;

export function parseTabBarParameters(query: URLSearchParams): TabBarFixtureParameters {
  const number = (key: string, fallback: number) => {
    const value = Number.parseFloat(query.get(key) ?? "");
    return Number.isFinite(value) ? value : fallback;
  };
  const on = (key: string) => ["1", "true", "YES"].includes(query.get(key) ?? "");
  const badges: Record<number, string> = {};
  for (const entry of (query.get("badges") ?? "").split(",")) {
    const at = entry.indexOf(":");
    if (at > 0) badges[Number.parseInt(entry.slice(0, at), 10)] = entry.slice(at + 1);
  }
  const style = query.get("style");
  const minimize = query.get("minimize");
  const idiomName = query.get("idiom");
  const idiom = idiomName === "phone" || idiomName === "iphone" ? "phone" : idiomName === "pad" || idiomName === "ipad" ? "pad" : idiomName === "duo" ? "duo" : "auto";
  return {
    tabs: Math.min(TAB_SPECS.length, number("tabs", 4)),
    selected: number("selected", 0),
    search: on("search"),
    badges,
    style: style === "automatic" || style === "tabBarOnly" ? style : "sidebarAdaptable",
    sections: on("sections"),
    minimize: minimize === "onScrollDown" || minimize === "onScrollUp" || minimize === "never" ? minimize : "automatic",
    accessory: on("accessory"),
    backdrop: query.get("backdrop") ?? "stripes",
    scheme: query.get("scheme") === "dark" ? "dark" : "light",
    // The iPad simulator's Liquid Glass setting reads "Default" with Tint Amount at 50% (iPadOS 27.2).
    tintAmount: number("tintAmount", 0.5),
    idiom,
    placement: query.get("placement") === "sidebar" ? "sidebar" : query.get("placement") === "tabBar" ? "tabBar" : "automatic",
    safe: parseInsets(query.get("safe")),
    cells: query.get("cells")?.split(",").map(Number),
    editing: on("editing"),
    demo: query.get("demo") === "photos" ? "photos" : query.has("demo") || query.has("idiom") || query.has("tabs") || query.has("style") || query.has("sections") ? "off" : "auto",
    focus: query.get("focus") !== "0",
    customize: query.get("customize") !== "0" && query.get("customize") !== "false" && query.get("customize") !== "NO",
    content: query.get("content") === "list" ? "list" : "backdrop",
    help: on("help"),
  };
}

function parseInsets(value: string | null) {
  const parts = (value ?? "").split(",").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) return undefined;
  const [top, left, bottom, right] = parts;
  return { top, left, bottom, right };
}
