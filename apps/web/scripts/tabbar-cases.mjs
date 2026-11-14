const PAD = [1376, 1032];

export const TABBAR_CASES = {
  tabbar: { query: "" },
  "tabbar-dark": { query: "scheme=dark" },
  "tabbar-search-badges": { query: "search=1&badges=0:3,2:New&backdrop=dots" },
  "tabbar-more": { query: "tabs=7&selected=1" },
  "tabbar-more-dark": { query: "tabs=7&selected=5&scheme=dark&backdrop=lines" },
  "tabbar-accessory": { query: "accessory=1" },
  "tabbar-accessory-dark": { query: "accessory=1&scheme=dark&backdrop=bars" },
  "tabbar-minimized": { query: "accessory=1&search=1&minimize=onScrollDown", scroll: 300 },
  "tabbar-inline": { query: "tabs=5&selected=3", size: [874, 402] },
  "tabbar-black": { query: "backdrop=%23000000&selected=2" },
  "pad-sidebar": { query: "idiom=pad&style=sidebarAdaptable", size: PAD },
  "pad-sidebar-dark": { query: "idiom=pad&style=sidebarAdaptable&scheme=dark", size: PAD },
  "pad-sections": { query: "idiom=pad&style=sidebarAdaptable&sections=1&tabs=6&badges=1:2", size: PAD },
  "pad-topbar": { query: "idiom=pad", size: PAD },
  "pad-topbar-dark": { query: "idiom=pad&scheme=dark&search=1&selected=2", size: PAD },
  "pad-topbar-portrait": { query: "idiom=pad&style=sidebarAdaptable&tabs=6", size: [1032, 1376] },
  "pad-compact": { query: "idiom=pad&tabs=5", size: [600, 900] },
  "duo-strip": { query: "idiom=duo&tabs=5", size: [466, 900] },
  "duo-sidebar": { query: "idiom=duo&style=sidebarAdaptable&placement=sidebar", size: [960, 669] },
};
