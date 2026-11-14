// Tab bar geometry measured on iOS and iPadOS. Lengths in pt; springs as SwiftUI's response (s) and damping fraction.

/** iPhone, regular height: icon over title. */
export const STACKED = {
  sideInset: 21,
  bottomInset: 21,
  height: 62,
  padding: 4,
  /** Up to `naturalTabs` buttons sit at a fixed pitch and the platter hugs them; more fill the screen less the side insets, overlapping by `fillOverlap[n]`, never narrower than their widest title + `titleMargin`. */
  naturalButton: 94,
  naturalPitch: 86,
  naturalTabs: 3,
  fillOverlap: { 4: 28 / 3, 5: 8.25 } as Record<number, number>,
  titleMargin: 34,
  buttonHeight: 54,
  iconTop: 8,
  iconSize: 24,
  titleSize: 10,
  titleBottom: 47,
  titleWeight: 500,
  selectedTitleWeight: 600,
};

/** iPhone, compact height: icon beside title, buttons sized to fit. */
export const INLINE = {
  bottomInset: 20,
  height: 44,
  padding: 4,
  gap: 4,
  buttonHeight: 36,
  iconLeading: 6,
  iconGap: 8,
  titleTrailing: 12,
  iconSize: 24,
  badgeOverhang: 4,
  titleSize: 12,
  titleWeight: 400,
  selectedTitleWeight: 600,
};

export const BADGE = {
  size: 13,
  weight: 400,
  paddingX: 4,
  paddingY: 2,
  iconOverlap: 5,
  top: 2,
  color: "#ff383c",
};

/** Selected ink is an affine function of the color under it. No CSS blend mode's luminance weighting matches it (light leans on red, dark on blue), so it runs as a backdrop-filter color matrix masked to the glyphs. Rows R, G, B as `r g b constant`, 0-1. */
export const INK = {
  light: {
    unselected: "#000",
    selected: [
      [0, 0, 0, 0],
      [0.1865, 0.0887, 0.0016, 0.2567],
      [0.2465, 0.1153, 0.0021, 0.6392],
    ],
  },
  dark: {
    unselected: "#fff",
    selected: [
      [-0.0003, 0.2173, 0.3767, -0.001],
      [0.0022, 0.2189, 0.3785, 0.5652],
      [0, 0, 0, 1],
    ],
  },
};

export function inkMatrix(scheme: "light" | "dark"): string {
  return `${INK[scheme].selected.map(([r, g, b, k]) => `${r} ${g} ${b} 0 ${k}`).join("  ")}  0 0 0 1 0`;
}

/** Inter's hhea ascender per point of size: the baseline's depth below the line box's top. */
export const INTER_ASCENT = 1984 / 2048;

/** The selection pill as a function of the glass under it. Light is affine; dark is a per-channel curve (glass level to pill level) because saturated channels stay saturated, which no affine map of the already-clipped glass reproduces. */
export const PILL = {
  light: [
    [1.1856, -0.0549, -0.0088, -0.198],
    [-0.0183, 1.1475, -0.0067, -0.1987],
    [-0.0142, -0.062, 1.2006, -0.2009],
  ],
  dark: [
    [0, 0],
    [32, 10],
    [89, 60],
    [166, 126],
    [185, 142],
    [197, 157],
    [235, 208],
    [255, 255],
  ],
};

/** The pill also blurs the glass under it: a Gaussian sigma in pt. */
export const PILL_BLUR = 2;

export function pillMatrix(): string {
  return `${PILL.light.map(([r, g, b, k]) => `${r} ${g} ${b} 0 ${k}`).join("  ")}  0 0 0 1 0`;
}

export function pillTable(): string {
  const points = PILL.dark;
  return Array.from({ length: 18 }, (_, i) => {
    const x = (i * 255) / 17;
    const j = Math.max(0, points.findIndex(([px]) => px >= x) - 1);
    const [x0, y0] = points[j];
    const [x1, y1] = points[j + 1] ?? points[j];
    const y = x1 === x0 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    return (y / 255).toFixed(4);
  }).join(" ");
}

/** UILabel draws Inter's baseline 2 device pixels above where Chrome puts it for the same line box. Applied as a translate because Chrome snaps text layout to whole CSS pixels. */
export const TITLE_NUDGE = 1 / 3;

/** iPad, 2x. iOS sizes cells with SF where these draw Inter, so its cells come out a little narrower. */
export const PAD = {
  regularWidth: 668,
  /** `.sidebarAdaptable` shows the sidebar by default only when the window is wider than this and wider than tall. */
  sidebarWidth: 1024,
};

export const PAD_TOP_BAR = {
  height: 44,
  padding: 4,
  cellHeight: 36,
  cellMargin: 31,
  /** iOS sizes cells for SF: a cell is `sfScale` x the Inter title's width + `sfMargin`, rounded up to the pixel. */
  sfScale: 0.9392,
  sfMargin: 32.673,
  titleSize: 17,
  titleWeight: 500,
  selectedTitleWeight: 600,
  titleTop: 7.75,
  toggleWidth: 56,
  searchWidth: 48,
  pageButtonWidth: 26.5,
  maxFraction: 0.65,
  maxInset: 17.9,
  maxCells: 517,
  tint: { light: "#0088ff", dark: "#0091ff" },
  badge: { size: 12, weight: 500, height: 19, paddingX: 4, overhang: 3, top: -2, color: "#ff383c" },
};

export const PAD_SIDEBAR = {
  width: 280,
  navHeight: 54,
  editX: 10,
  editWidth: 62.5,
  buttonHeight: 44,
  toggleInset: { docked: 10, overlay: 16 },
  rowsTop: 9,
  rowX: 20,
  rowTrailing: 16,
  rowHeight: 46,
  headerHeight: 43,
  sectionGap: 10,
  iconX: 16,
  titleX: 50,
  titleSize: 17,
  titleWeight: 400,
  selectedTitleWeight: 500,
  headerWeight: 500,
  chevronX: 214.25,
  badgeTrailing: 16,
  /** Vibrant ink on the sidebar's glass: not alpha blends but clamped offsets of the glass color under it. */
  selectedOffset: { light: -0.0784, dark: 0.0789 },
  secondaryOffset: { light: -0.4, dark: 0.3 },
  /** The selected row while the sidebar has focus; the vibrant offset above is its unfocused look. */
  focusFill: { light: "rgb(0, 120, 235)", dark: "rgb(51, 196, 255)" },
  /** Flat stand-ins where a backdrop filter cannot run (the morph's fading layers). */
  selectedFill: { light: "rgb(210, 214, 218)", dark: "rgb(143, 148, 151)" },
  secondary: { light: "rgb(128, 132, 136)", dark: "rgb(199, 205, 208)" },
  /** The sidebar's material as a correction over the bars' glass. Light: darker and cooler, affine (rows R, G, B as `r g b constant`). */
  glassLight: [
    [0.9572, -0.0587, -0.0639, 0.0755],
    [-0.036, 0.8911, -0.0132, 0.0811],
    [-0.0404, -0.1686, 1.0458, 0.1038],
  ],
  /** Dark: lower in contrast, not blurrier. iOS's dark sidebar also shifts with what lies behind it, which no single map of the glass fits on content and solids alike. */
  glassDark: [
    [0.677, 0.0124, 0.0028, 0.0006],
    [0.0004, 0.7329, -0.0125, -0.006],
    [-0.0386, 0.094, 0.6692, 0.0186],
  ],
  tint: { light: "#0088ff", dark: "#0091ff" },
};

/** The iPhone Duo's opt-in sidebar: the iPad's with a shorter navigation bar and wider insets. */
export const DUO_SIDEBAR = {
  navHeight: 48,
  buttonHeight: 48,
  editX: 20,
  editWidth: 62.33,
  toggleInset: { docked: 20, overlay: 20 },
};

/** iPad compact width: the iPhone's stacked bottom bar with its own spacing. */
export const PAD_COMPACT = {
  ...STACKED,
  sideInset: 10,
  naturalButton: 94,
  naturalPitch: 78,
  naturalTabs: Infinity,
  fillOverlap: { 4: 16, 5: 16 } as Record<number, number>,
  /** The bottom safe-area inset when that is the window's 10, 15 where it is the screen's 20 (home indicator). */
  bottomGap: (safeBottom: number) => (safeBottom + 10) / 2,
};

/** iPad Edit mode (`.tabViewCustomization`). Delays in ms from the click (the touch-up); every curve is a spring released from rest. */
export const PAD_EDIT = {
  enter: {
    nav: 70,
    rows: { delay: 91, response: 0.25, damping: 1 },
    bar: { delay: 105, response: 0.238, damping: 1.02 },
    indent: { delay: 136, response: 0.245, damping: 0.89 },
  },
  exit: {
    nav: 70,
    rows: { delay: 62, response: 0.25, damping: 1 },
    bar: { delay: 74, response: 0.251, damping: 1 },
    indent: { delay: 106, response: 0.249, damping: 0.885 },
  },
  barScale: 1.05,
  dim: { light: 0.2, dark: 0.48 },
  /** Each top bar item jiggles: a rotation and an x and y drift, near sines, with a random phase per item. */
  jiggle: { degrees: 1.718, hz: 3.905, shift: 0.4, xHz: 3.73, yHz: 3.52 },
  pillInset: 3,
  hint: { text: "Drag to customize items in the sidebar or tab bar.", size: 13, x: 16, top: 11, width: 190, height: 53.5, lineHeight: 15.75 },
  hintColor: { light: "rgba(60, 60, 67, 0.6)", dark: "rgba(235, 235, 245, 0.6)" },
  rowGap: 2,
  rowRadius: 23,
  sectionGap: 8,
  twoLineRow: 63.5,
  twoLineText: 41.5,
  lineStep: 20.5,
  /** Where a title wraps in its row: with a handle, with the lock in Edit mode, outside Edit mode, with the lock outside it. */
  titleLimit: { handle: 192, lockEdit: 162, rest: 228, lockRest: 205 },
  handle: { x: 203.5, width: 21, step: 6, color: { light: "rgba(60, 60, 67, 0.3)", dark: "rgba(235, 235, 245, 0.3)" } },
  lock: { edit: 177, rest: 212 },
  minus: { color: { light: "#ff383c", dark: "#ff4245" }, r: 10.75, bar: 11 },
  /** Shared by the list making room, closing up after a delete, and a section collapsing. */
  listSpring: { response: 0.3, damping: 1 },
  chevronMs: 120,
  deleteMs: 900,
  flashMs: 800,
  listBottom: 24,
  /** Drawn in the bar's 1.05 scale, and only outside the platter. */
  barShadow: { light: "0 9.2px 77px rgba(0, 0, 0, 0.418)", dark: "0 11px 86px 3.8px rgba(0, 0, 0, 0.885)" },
  /** Fixed items in the bar get no pill, jiggle or `cellExtra`; their title is an offset of the glass. */
  fixedBarOffset: { light: -0.335, dark: 0.16 },
  indent: 36,
  check: { x: 17, size: 26, from: 44 },
  checkOff: { light: "rgba(60, 60, 67, 0.3)", dark: "rgba(235, 235, 245, 0.3)" },
  doneSize: 44,
  doneTint: { light: "#0088ff", dark: "#0091ff" },
  /** iOS's dark prominent glass is a flat color; the tint table, fit on light glass, would darken it. */
  doneFill: { light: null, dark: "rgb(9, 148, 253)" },
  reset: { width: 76.5, trailing: 16 },
  customize: { slide: { delay: 44, response: 0.399, damping: 0.901 }, fade: { delay: 33, response: 0.3, damping: 1 } },
  /** A pressed glass button grows by `grow` pt on its longer side, uniformly. */
  press: { delay: 65, response: 0.245, damping: 0.78, grow: 17 },
  /** A top bar cell held this long (ms) puts the bar alone into Edit mode; a touch on the content ends it, `tapExitLead` ms sooner than `exit`. */
  hold: 570,
  tapExitLead: 24,
  /** The bar's sidebar toggle held this long (ms) opens the sidebar straight into Edit mode. */
  toggleHold: 800,
  /** Dragging an item: held `hold` ms it lifts, and once it moves `start` pt the system drag takes it over the whole window. */
  drag: {
    hold: 450,
    holdRow: 600,
    lift: 1.045,
    start: 4,
    barZone: 110,
    capsuleAfter: 60,
    rowCapsuleAbove: 18,
    rowScale: 1.05,
    landResponse: 0.3,
    landMs: 300,
    landFadeMs: 400,
    goneScale: 1.4,
    goneMs: 450,
    sourceAlpha: 0.5,
    pressedAlpha: 0.45,
    copy: { light: "rgba(255, 255, 255, 0.62)", dark: "rgba(22, 22, 24, 0.82)" },
    cellCopy: { light: "rgba(255, 255, 255, 0.05)", dark: "rgba(22, 22, 24, 0.82)" },
    copyShadow: "0 3px 14px rgba(0, 0, 0, 0.16)",
  },
  /** An Edit-mode bar's cells are this much wider than the bar's own. */
  cellExtra: 5.5,
  /** Leaving Edit mode, the selected row flashes between these sRGB colors before its blue returns. */
  doneFlash: { start: 90, end: 450, from: [3, 66, 60], to: [0, 11, 9] },
};

/** iPad top bar paging. A page button press swells the whole bar by `swell`; the cells scroll over as 1 - e^(-t/tau) after `delay` (UIScrollView's animated offset), and the platter's width follows. */
export const PAD_PAGING = {
  delay: 40,
  tau: 51.8,
  swell: 0.0325,
  press: { delay: 35, response: 0.28, damping: 0.8 },
  release: { delay: 20, response: 0.357, damping: 0.608 },
};

export const SIDEBAR_MORPH = {
  /** From the touch-down to the first frame that moves. */
  latency: 100,
  open: { slide: { response: 0.2014, damping: 1 }, grow: { delay: 117, response: 0.3992, damping: 0.9012 } },
  close: { shrink: { response: 0.2168, damping: 0.9645 }, slide: { delay: 103, response: 0.4498, damping: 1 } },
  /** A black scrim over the content in portrait, like Edit mode's dim. */
  scrim: { light: 0.2, dark: 0.478 },
};

/** iPhone `.tabBarMinimizeBehavior` and `.tabViewBottomAccessory`. Minimized, the bar becomes a circle holding the selected tab's icon, a search tab its own circle, the accessory between them. */
export const MINIMIZED = {
  circle: 48,
  inset: 28,
  gap: 14,
  accessoryHeight: 48,
  accessoryGap: 8,
  /** How far the content must scroll (pt) one way before the bar minimizes or expands. */
  scrollThreshold: 12,
  /** iOS minimizes after about 32 pt of scroll, but Chrome starts scrolling a touch later, so 12 lands at the same moment. */
  minimizeTravel: 12,
  /** Expanded this long (ms) after the content reaches its top: iOS starts at its bounce's turn, and Chrome's fling reaches the top about 70 ms after that. */
  expandAtTop: 20,
  /** A touch pulling content down this far (pt) while it is at its top also expands. */
  pullAtTop: 8,
  /** Delays in s. Minimizing, the accessory's y lags its x and width. */
  minimize: { y: { response: 0.438, damping: 0.752, delay: 0.111 }, x: { response: 0.403, damping: 0.709, delay: 0.067 } },
  expand: { y: { response: 0.299, damping: 0.72, delay: 0.028 }, x: { response: 0.36, damping: 0.72, delay: 0.066 } },
  bar: { response: 0.3, damping: 0.86, delay: 0.03 },
};
