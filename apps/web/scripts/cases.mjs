export const CASES = {
  capsule: "x=51&y=500&w=300&h=52",
  "capsule-dark": "x=51&y=500&w=300&h=52&scheme=dark",
  "capsule-clear": "x=51&y=500&w=300&h=52&variant=clear",
  "capsule-clear-lines": "x=51&y=500&w=300&h=52&variant=clear&backdrop=lines",
  "capsule-tint50": "x=51&y=500&w=300&h=52&tintAmount=0.5&backdrop=dots",
  "capsule-edge": "x=51&y=798&w=300&h=52",
  circle: "shape=circle&x=161&y=400&w=80&h=80",
  "circle-small-clear": "shape=circle&x=189&y=400&w=24&h=24&variant=clear&backdrop=grid-x",
  "circle-black": "shape=circle&x=161&y=400&w=80&h=80&backdrop=%23000000",
  "rect-tint": "shape=rect&radius=24&x=60&y=300&w=200&h=120&tint=%230088ff",
  "rect-big-checker": "shape=rect&radius=16&x=21&y=200&w=360&h=240&backdrop=checker-12",
  "rect-circular-clear": "shape=rect&radius=20&corner=circular&x=51&y=300&w=300&h=150&variant=clear&backdrop=bars",
  "lens-scaled": "shape=capsule&x=150&y=500&w=95&h=54&variant=clear&backdrop=stripes&margin=12&transform=scale(1.18,1.4)",
  "rect-tall": "shape=rect&radius=0&x=0&y=0&w=280&h=874&tintAmount=0.5",
  "rect-tall-dark": "shape=rect&radius=0&x=0&y=0&w=280&h=874&scheme=dark&backdrop=dots",
  "rect-big-dots": "shape=rect&radius=34&x=21&y=150&w=360&h=520&backdrop=dots",
};

export const SATURATED = Object.fromEntries(
  ["%23FF0000", "%2300FF00", "%230000FF", "%23FF8000", "stripes", "bars"].flatMap((backdrop) =>
    Object.entries({ light: "", dark: "&scheme=dark", clear: "&variant=clear", "clear-dark": "&variant=clear&scheme=dark", tint: "&tint=%230088ff", "tint-dark": "&tint=%23ff2d55&scheme=dark" }).map(([kind, query]) => [
      `${backdrop.replace("%23", "")}-${kind}`,
      `x=51&y=500&w=300&h=52&backdrop=${backdrop}${query}`,
    ]),
  ),
);
