export type TabBarFixtureParameters = {
  tabs: number;
  selected: number;
  search: boolean;
  badges: Record<number, string>;
  style: "automatic" | "sidebarAdaptable" | "tabBarOnly";
  sections: boolean;
  minimize: "automatic" | "onScrollDown" | "onScrollUp" | "never";
  accessory: boolean;
  backdrop: string;
  scheme: "light" | "dark";
  tintAmount: number;
  idiom: "auto" | "phone" | "pad" | "duo";
  placement: "automatic" | "sidebar" | "tabBar";
  safe: { top: number; left: number; bottom: number; right: number } | undefined;
  demo: "off" | "photos" | "auto";
  focus: boolean;
  customize: boolean;
  content: "backdrop" | "list";
  help: boolean;
};

export const TAB_BAR_PARAMETER_HELP: [string, string, string][] = [
  ["idiom", "auto | phone (iphone) | pad (ipad) | duo", "auto: an iPad window as wide as the page (compact < 668 pt)"],
  ["style", "automatic | sidebarAdaptable | tabBarOnly", "sidebarAdaptable"],
  ["customize", "1 | 0", "1: Edit mode, hold a tab to customize"],
  ["tabs", "1-8", "4"],
  ["selected", "tab index", "0"],
  ["search", "1 | 0", "0: a search tab"],
  ["badges", "index:text,...", "none (e.g. 0:3,2:New)"],
  ["sections", "1 | 0", "0: a TabSection in the sidebar"],
  ["minimize", "automatic | onScrollDown | onScrollUp | never", "automatic (iPhone)"],
  ["accessory", "1 | 0", "0: a bottom accessory (iPhone)"],
  ["placement", "automatic | sidebar | tabBar", "automatic (iPhone Duo)"],
  ["backdrop", "#RRGGBB | stripes | dots | lines | ...", "stripes"],
  ["scheme", "light | dark", "light"],
  ["tintAmount", "0-1", "0.5, iOS's default"],
  ["safe", "top,left,bottom,right (pt)", "the device's"],
  ["demo", "photos | off", "Tabs as Photos' sidebar has them; the default at iPad widths when no idiom, tabs or style are asked for"],
  ["focus", "1 | 0", "1: the selected sidebar row as with focus (blue); 0: without (gray)"],
  ["content", "backdrop | list", "backdrop (list: cards in the safe area, to see bars and sidebars inset content)"],
  ["help", "1", "this list"],
];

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
    tintAmount: number("tintAmount", 0.5),
    idiom,
    placement: query.get("placement") === "sidebar" ? "sidebar" : query.get("placement") === "tabBar" ? "tabBar" : "automatic",
    safe: parseInsets(query.get("safe")),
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
