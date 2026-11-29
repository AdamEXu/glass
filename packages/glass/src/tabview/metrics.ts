/**
 * Tab bar geometry measured on iOS 27.2 from the view tree (GlassDemo
 * `-fixture tabbar -dump`, tools/tabbar_ios.py). All values in pt.
 */

/** iPhone, regular height (portrait): items stacked, icon over title. */
export const STACKED = {
  /** The glass platter: inset from the sides and bottom of the screen. */
  sideInset: 21,
  bottomInset: 21,
  height: 62,
  /** Buttons sit this far inside the platter; the selection pill is a button's frame. */
  padding: 4,
  /**
   * Buttons overlap: up to 3 tabs they are 94 wide at an 86 pitch and the
   * platter hugs them, on every phone; 4 or more fill the screen less the
   * side insets and share it, overlapping by `fillOverlap[n]` (4 tabs: 28/3,
   * e.g. 95 at 85.67 on a 402 pt screen, 104.5 at 95.17 on 440; 5: 8.25), but
   * never narrower than their widest title + 34 (5 tabs on 402: 78). Measured
   * on 375, 390, 402, 420 and 440 pt iPhones (iOS 27.2); on 375 and 390, 5
   * tabs come out ~2.5 pt wider than this, and don't span the platter.
   */
  naturalButton: 94,
  naturalPitch: 86,
  naturalTabs: 3,
  fillOverlap: { 4: 28 / 3, 5: 8.25 } as Record<number, number>,
  titleMargin: 34,
  buttonHeight: 54,
  /** Icon box top, from the button's top. */
  iconTop: 8,
  iconSize: 24,
  /** Title: 10pt, Medium (Semibold when selected), bottom of its line box from the button's top. */
  titleSize: 10,
  titleBottom: 47,
  titleWeight: 500,
  selectedTitleWeight: 600,
};

/** iPhone, compact height (landscape): icon beside title, items sized to fit. */
export const INLINE = {
  bottomInset: 20,
  height: 44,
  padding: 4,
  /** Between buttons. */
  gap: 4,
  buttonHeight: 36,
  /** Button = leading + icon + gap + title (Regular width) + trailing. */
  iconLeading: 6,
  iconGap: 8,
  titleTrailing: 12,
  iconSize: 24,
  /** Badges may run this far past the button's trailing edge. */
  badgeOverhang: 4,
  titleSize: 12,
  titleWeight: 400,
  selectedTitleWeight: 600,
};

/** `.badge(_:)`: 13pt Regular white on systemRed, hung off the icon's top-trailing corner. */
export const BADGE = {
  size: 13,
  weight: 400,
  paddingX: 4,
  paddingY: 2,
  /**
   * Left edge this far inside the icon's right edge (stacked) or the title's
   * (inline); top this far below the button's (stacked; inline: level with it).
   */
  iconOverlap: 5,
  top: 2,
  color: "#ff383c",
};

/**
 * Unselected ink is plain black (light) or white (dark). Selected ink is an
 * affine function of the color under it (the pill over the glass), fit by
 * least squares over ten solid backdrops (white, grays, black, red, green,
 * blue, yellow, orange; max error 0.3 / 1.3 levels in light / dark). It is
 * not a luminance of a fixed weighting CSS blend modes offer (light leans
 * on red, dark on blue), so it is applied as a backdrop-filter color matrix
 * masked to the glyphs. Rows: R, G, B, each `r g b constant` in 0-1.
 */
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

const matrixRows = (rows: readonly (readonly number[])[]) => `${rows.map(([r, g, b, k]) => `${r} ${g} ${b} 0 ${k}`).join("  ")}  0 0 0 1 0`;
const INK_MATRIX = { light: matrixRows(INK.light.selected), dark: matrixRows(INK.dark.selected) };

/** INK[scheme].selected as feColorMatrix values. */
export function inkMatrix(scheme: "light" | "dark"): string {
  return INK_MATRIX[scheme];
}

/** Inter's hhea ascender, per point of size: the baseline's depth below a line box's top. */
export const INTER_ASCENT = 1984 / 2048;

/**
 * The selection pill as a function of the glass under it, measured over
 * solid backdrops. Light: affine, fit by least squares (max error 0.9
 * levels), rows R, G, B as `r g b constant`. Dark: a per-channel curve
 * through measured points (glass level → pill level), steepening toward
 * 255; saturated channels stay saturated, which no affine map of the
 * already-clipped glass reproduces.
 */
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

/** The pill also blurs the glass under it (pt, Gaussian σ), fit on the stripes backdrop. */
export const PILL_BLUR = 2;

const PILL_MATRIX = matrixRows(PILL.light);

/** `PILL.light` as feColorMatrix values. */
export function pillMatrix(): string {
  return PILL_MATRIX;
}

const PILL_TABLE = Array.from({ length: 18 }, (_, i) => {
  const points = PILL.dark;
  const x = (i * 255) / 17;
  const j = Math.max(0, points.findIndex(([px]) => px >= x) - 1);
  const [x0, y0] = points[j];
  const [x1, y1] = points[j + 1] ?? points[j];
  const y = x1 === x0 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  return (y / 255).toFixed(4);
}).join(" ");

/** `PILL.dark` as an feComponentTransfer table (17 even steps). */
export function pillTable(): string {
  return PILL_TABLE;
}

/**
 * UILabel draws Inter's baseline 2 device pixels (⅔ pt at 3x) above where
 * Chrome puts it for the same line box, at every size measured (10, 12pt).
 * Applied as a translate: Chrome snaps text layout to whole CSS pixels.
 */
export const TITLE_NUDGE = 1 / 3;

/**
 * iPad (iPadOS 27.2, 13-inch, 2x), measured from the view tree at many window
 * sizes (GlassDemo `-fixture tabbar -dump`, tools/ipad_window.py). Titles are
 * Inter where iOS has SF; UIKit's own cell widths come from SF, so iOS cells
 * are a little narrower than these (same rule, other font).
 */
export const PAD = {
  /** Window width at which the horizontal size class becomes regular. Below it: the iPhone-style bottom bar. */
  regularWidth: 668,
  /**
   * `.sidebarAdaptable` shows the sidebar by default when the window is wider
   * than this and wider than tall (landscape full screen; never in portrait).
   */
  sidebarWidth: 1024,
};

/** The floating tab bar at the top of a regular-width window: text-only cells in a glass capsule. */
export const PAD_TOP_BAR = {
  /** Its top is the window's top safe-area inset (status bar 32, or 10 in a window). */
  height: 44,
  padding: 4,
  cellHeight: 36,
  /** A cell is its title in the selected (Semibold) weight plus this (in SF, which iOS sizes cells with). */
  cellMargin: 31,
  /**
   * iOS sizes the cells for SF even where the fixture draws Inter: a cell is
   * `sfScale` × the Inter title's width + `sfMargin`, rounded up to the pixel
   * (fit to the iOS dumps' cells for nine titles: within 1 pt; Inter's own
   * width + cellMargin was up to 4 pt wider).
   */
  sfScale: 0.9392,
  sfMargin: 32.673,
  titleSize: 17,
  titleWeight: 500,
  selectedTitleWeight: 600,
  /** UILabel's frame top, from the cell's top (Inter's 21 pt line box, centered and rounded to a pixel). */
  titleTop: 7.75,
  /** `.sidebarAdaptable`: the sidebar toggle at the leading end, 56 × 36 with a 24 × 18.5 glyph. */
  toggleWidth: 56,
  /** A pinned search tab at the trailing end: 48 wide, its 24 pt icon 12 in. */
  searchWidth: 48,
  /**
   * More cells than fit: whole cells only, then a 26.5 pt page button
   * (chevron) flush with the platter's trailing edge, 4 after the cells.
   */
  pageButtonWidth: 26.5,
  /**
   * The platter may be at most `maxFraction` × window width − `maxInset`
   * wide (fit to the widths where a 4th, 5th, 6th cell appears, ±0.1 pt), and
   * its cells together at most `maxCells`.
   */
  maxFraction: 0.65,
  maxInset: 17.9,
  maxCells: 517,
  /** Selected title: the tint (systemBlue). */
  tint: { light: "#0088ff", dark: "#0091ff" },
  /** Badges: 12 pt Medium white on red, right edge 3 past the cell's, top 2 above it. */
  badge: { size: 12, weight: 500, height: 19, paddingX: 4, overhang: 3, top: -2, color: "#ff383c" },
};

/** The sidebar of `.sidebarAdaptable`: a glass panel the window's height, flush with its leading edge. */
export const PAD_SIDEBAR = {
  width: 280,
  /** Navigation bar under the top safe area: Edit (62.5 × 44 glass capsule) and the hide toggle (44 circle). */
  navHeight: 54,
  editX: 10,
  editWidth: 62.5,
  buttonHeight: 44,
  /** The toggle's trailing inset: docked (window wide enough) / over the content (opened from the top bar). */
  toggleInset: { docked: 10, overlay: 16 },
  /** Rows start this far below the navigation bar. */
  rowsTop: 9,
  rowX: 20,
  rowTrailing: 16,
  rowHeight: 46,
  headerHeight: 43,
  /** Space above a section header. */
  sectionGap: 10,
  iconX: 16,
  titleX: 50,
  titleSize: 17,
  titleWeight: 400,
  selectedTitleWeight: 500,
  headerWeight: 500,
  /** Section header: secondary label, its disclosure chevron 14 × 10.5, 214.25 in. */
  chevronX: 214.25,
  /** Sidebar badges are plain secondary text, right-aligned 16 in from the row's end. */
  badgeTrailing: 16,
  /**
   * Vibrant ink on the sidebar's glass (tools/fit_pad_sidebar.py, six solid
   * backdrops): not alpha blends but offsets of the glass color under them,
   * clamped. The selected row's fill: −20 / +20 levels (max error 0.1 / 0.4).
   * Secondary text (section headers, badges, the disclosure chevron): −0.4 /
   * +0.3 (max error 6 / 3 levels).
   */
  selectedOffset: { light: -0.0784, dark: 0.0789 },
  secondaryOffset: { light: -0.4, dark: 0.3 },
  /** The selected row of a sidebar with focus (a fresh launch; the vibrant offset above is its unfocused look): white ink. */
  focusFill: { light: "rgb(0, 120, 235)", dark: "rgb(51, 196, 255)" },
  /** Flat stand-ins (over white glass) where a backdrop filter cannot run (the morph's fading layers). */
  selectedFill: { light: "rgb(210, 214, 218)", dark: "rgb(143, 148, 151)" },
  secondary: { light: "rgb(128, 132, 136)", dark: "rgb(199, 205, 208)" },
  /**
   * The sidebar's material, as a correction over the web's glass (the bars'
   * material). Light: a darker, cooler material (over white: 230 234 238
   * against the bar glass's 254), affine (rows R, G, B: r g b constant); max
   * error 1.8 levels on solids, mean 4.2 on content.
   */
  glassLight: [
    [0.9572, -0.0587, -0.0639, 0.0755],
    [-0.036, 0.8911, -0.0132, 0.0811],
    [-0.0404, -0.1686, 1.0458, 0.1038],
  ],
  /**
   * Dark: lower in contrast than the bars' glass, not blurrier (on content:
   * luma contrast 0.48 ×, chroma 0.63 ×), affine (tools/fit_sidebar_material.py,
   * the stripes backdrop and six solids weighed equally). iOS's dark sidebar
   * also darkens or lightens with what lies behind it, which no single map of
   * the glass fits on content and solids alike: mean error 5.9 levels on
   * content (13.4 with the solids-only fit before), the worst solid 24 (white).
   */
  glassDark: [
    [0.677, 0.0124, 0.0028, 0.0006],
    [0.0004, 0.7329, -0.0125, -0.006],
    [-0.0386, 0.094, 0.6692, 0.0186],
  ],
  tint: { light: "#0088ff", dark: "#0091ff" },
};

/** iPad compact width (a narrow window): the iPhone's stacked bottom bar with its own spacing. */
/**
 * The iPhone Duo's opt-in sidebar (iOS 27.2 dump, inner screen): the iPad's,
 * but its navigation bar is 48 pt tall from 24 down, with 48 pt buttons 20
 * in from either side (Edit 62.33 wide), and its toggle draws `sidebar.left`
 * (the iPad top bar's glyph), not the iPad sidebar's window glyph.
 */
export const DUO_SIDEBAR = {
  navHeight: 48,
  buttonHeight: 48,
  editX: 20,
  editWidth: 62.33,
  toggleInset: { docked: 20, overlay: 20 },
  // Its material is the iPad's: an older fit of its own (light) was made against the web's Tint Amount 0 glass, while the Duo sim was
  // at iOS's default 50% (tab bar regress open-sidebar: 1.78 on main, 2.87 with that map over the 50% glass, 1.79 with the iPad's).
};

export const PAD_COMPACT = {
  ...STACKED,
  sideInset: 10,
  /** Buttons 94 at a 78 pitch; filling the width keeps the 16 pt overlap. */
  naturalButton: 94,
  naturalPitch: 78,
  naturalTabs: Infinity,
  fillOverlap: { 4: 16, 5: 16 } as Record<number, number>,
  /**
   * Bottom gap: the bottom safe-area inset when that is the window's 10, 15
   * where it is the screen's 20 (home indicator).
   */
  bottomGap: (safeBottom: number) => (safeBottom + 10) / 2,
};

/** The morph between the top bar and the sidebar (tools/fit_sidebar_morph.py). Springs: SwiftUI response (s) / damping. */
/**
 * iPad Edit mode (`.tabViewCustomization`), from the sidebar's Edit button
 * (iPadOS 27.2 dumps and -trace, 13" iPad, tools: TabBarFixture `-trace`).
 * Delays are from the click (the touch-up); every curve is a spring released
 * from rest (response s, damping fraction), fit to the traced frames with an
 * rms under 0.011.
 */
export const PAD_EDIT = {
  /** Entering: Edit swaps for Done and Reset; rows make room for the hint and checkmarks; the top bar and the dim fade in. */
  enter: {
    nav: 70,
    rows: { delay: 91, response: 0.25, damping: 1 },
    bar: { delay: 105, response: 0.238, damping: 1.02 },
    indent: { delay: 136, response: 0.245, damping: 0.89 },
  },
  /** Leaving (Done): the same, sooner. */
  exit: {
    nav: 70,
    rows: { delay: 62, response: 0.25, damping: 1 },
    bar: { delay: 74, response: 0.251, damping: 1 },
    indent: { delay: 106, response: 0.249, damping: 0.885 },
  },
  /** The top bar (no sidebar toggle, centered on the window) at this scale about its center; the content under black at `dim` (measured 0.198 / 0.48). */
  barScale: 1.05,
  dim: { light: 0.2, dark: 0.48 },
  /**
   * Each top bar item (its pill and title) jiggles: a rotation and a drift
   * in x and y, near sines, with a random phase per item (trace: rms 0.04°).
   */
  jiggle: { degrees: 1.718, hz: 3.905, shift: 0.4, xHz: 3.73, yHz: 3.52 },
  /** Every top bar item gets the selection's gray pill, 3 pt in from its cell. */
  pillInset: 3,
  /** The hint, a list cell 53.5 tall above the rows: 13 pt Regular secondary label, 190 wide, 16 in, 11 down. */
  hint: { text: "Drag to customize items in the sidebar or tab bar.", size: 13, x: 16, top: 11, width: 190, height: 53.5, lineHeight: 15.75 },
  hintColor: { light: "rgba(60, 60, 67, 0.6)", dark: "rgba(235, 235, 245, 0.6)" },
  /**
   * Rows: 2 pt apart, each shown tab on a capsule of the selected row's
   * vibrant fill (PAD_SIDEBAR.selectedOffset: −20 levels on the glass, as
   * measured); contents 36 pt in for the checkmark (26 pt box 17 in, slides
   * in from 44 pt left).
   */
  rowGap: 2,
  /** A capsule's corners (23 at 46 pt; a two-line row keeps them). */
  rowRadius: 23,
  /** Before a section's header in Edit mode (its row gap and this; outside it, PAD_SIDEBAR.sectionGap alone). */
  sectionGap: 8,
  /** A row with a two-line title: 63.5 tall, its text 41.5, lines 20.5 apart (`numberOfLines = 2`). */
  twoLineRow: 63.5,
  twoLineText: 41.5,
  lineStep: 20.5,
  /** A title wraps at this x in its row (with a handle, with the lock, outside Edit mode). */
  titleLimit: { handle: 192, lockEdit: 162, rest: 228, lockRest: 205 },
  /** The reorder control, three lines 27 wide; the lock's center; the minus, in the checkmark's place. */
  handle: { x: 203.5, width: 21, step: 6, color: { light: "rgba(60, 60, 67, 0.3)", dark: "rgba(235, 235, 245, 0.3)" } },
  lock: { edit: 177, rest: 212 },
  minus: { color: { light: "#ff383c", dark: "#ff4245" }, r: 10.75, bar: 11 },
  /** The list making room, closing up after a delete, a section collapsing. */
  listSpring: { response: 0.3, damping: 1 },
  chevronMs: 120,
  deleteMs: 900,
  /** The dark flash of a row landing. */
  flashMs: 800,
  /** The list's end, past the last row. */
  listBottom: 24,
  /** The customizing bar's own wide shadow, in its 1.05 scale (fit over white: 0.2 / 0.4 levels rms). Only outside the platter. */
  barShadow: { light: "0 9.2px 77px rgba(0, 0, 0, 0.418)", dark: "0 11px 86px 3.8px rgba(0, 0, 0, 0.885)" },
  /** Fixed items in the bar: no pill, no jiggle, no `cellExtra`; the title an offset of the glass (−85 / +41 levels, over stripes). */
  fixedBarOffset: { light: -0.335, dark: 0.16 },
  indent: 36,
  check: { x: 17, size: 26, from: 44 },
  /** checkmark.circle.fill (systemBlue disc, 21.5 across) and circle (tertiary label ring). */
  checkOff: { light: "rgba(60, 60, 67, 0.3)", dark: "rgba(235, 235, 245, 0.3)" },
  /** Done: a 44 pt prominent (blue) glass circle at Edit's place; Reset: a 76.5 × 44 glass capsule 16 from the trailing edge. */
  doneSize: 44,
  doneTint: { light: "#0088ff", dark: "#0091ff" },
  /** Dark: iOS's prominent glass is a flat rgb(9, 148, 253) (the measured tint table, fit on light glass, darkens it to 0 100 187). */
  doneFill: { light: null, dark: "rgb(9, 148, 253)" },
  reset: { width: 76.5, trailing: 16 },
  /** Checking or unchecking a tab: the bar's cells slide over and its width follows; the cell fades. From the click. */
  customize: { slide: { delay: 44, response: 0.399, damping: 0.901 }, fade: { delay: 33, response: 0.3, damping: 1 } },
  /** A glass button pressed grows by `grow` pt on its longer side (uniformly), from the touch-down. */
  press: { delay: 65, response: 0.245, damping: 0.78, grow: 17 },
  /**
   * A top bar cell held still this long (ms, from the touch-down) puts the
   * bar alone into Edit mode, with the bar and dim on the `enter.bar` spring
   * from then; a touch on the content ends it, on the `exit` curves sooner
   * by `tapExitLead` ms.
   */
  hold: 570,
  tapExitLead: 24,
  /** The bar's sidebar toggle held this long (ms) opens the sidebar straight into Edit mode. */
  toggleHold: 800,
  /**
   * Dragging an item (film, frames/ipad-audit/strips/e2): held `hold` ms it lifts and the bar grows by `lift` more until
   * it moves (`start` pt); then iOS's system drag has it, over the whole window. A finger above `barZone` keeps a gap in
   * the bar; a row's copy turns into a capsule `capsuleAfter` past the sidebar, sitting `rowCapsuleAbove` above the
   * finger. Dropped on the bar it flies to its slot (`landResponse`), pale, fading out from `landMs` over `landFadeMs`.
   * A cell dropped off the bar grows to `goneScale` and fades (`goneMs`).
   */
  drag: {
    hold: 450,
    /** A row's body, held still (it dims under the finger till then). */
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
    /** A row's copy (234 over 204: white at 0.6); a bar cell's is hardly lighter than what's under it (202 over 199). */
    copy: { light: "rgba(255, 255, 255, 0.62)", dark: "rgba(22, 22, 24, 0.82)" },
    cellCopy: { light: "rgba(255, 255, 255, 0.05)", dark: "rgba(22, 22, 24, 0.82)" },
    copyShadow: "0 3px 14px rgba(0, 0, 0, 0.16)",
  },
  /** An Edit-mode bar's cells are wider than the bar's own (iOS: 84.5, 93, 82.5, 109 against 79, 87.5, 77, 103.5). */
  cellExtra: 5.5,
  /** Leaving: the selected row between these (sRGB), from the click, then its blue again (filmed twice). */
  doneFlash: { start: 90, end: 450, from: [3, 66, 60], to: [0, 11, 9] },
};

/**
 * iPad top bar paging (iPadOS 27.2 -trace, 8 tabs on a 13" iPad in
 * portrait). Pressing a page button swells the whole bar (platter, cells and
 * glyphs) by `swell`, a spring from `press.delay` after the touch-down and
 * back from `release.delay` after the touch-up. From the click the cells
 * scroll over as 1 − e^(−t/τ) after `delay` (UIScrollView's animated offset:
 * an exponential, rms 0.002), and the platter's width follows the same curve.
 */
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
  /** Opening: the capsule slides to the sidebar's x and width, then grows to its height. */
  open: { slide: { response: 0.2014, damping: 1 }, grow: { delay: 117, response: 0.3992, damping: 0.9012 } },
  /** Closing: the panel shrinks back to a capsule, then slides to the bar. */
  close: { shrink: { response: 0.2168, damping: 0.9645 }, slide: { delay: 103, response: 0.4498, damping: 1 } },
  /** Over the content (portrait): a black scrim at this opacity, as Edit mode's dim (over white: light 255 -> 204, dark -> 133). */
  scrim: { light: 0.2, dark: 0.478 },
};

/**
 * iPhone `.tabBarMinimizeBehavior` and `.tabViewBottomAccessory` (iOS 27.2,
 * traced with `-trace`, 402 × 874 portrait). Minimized, the bar becomes a
 * circle holding the selected tab's icon, a search tab its own circle at the
 * trailing edge, and the accessory sits between them on the same line.
 */
export const MINIMIZED = {
  /** The circles: 48 pt, 28 from the screen's sides and bottom. */
  circle: 48,
  inset: 28,
  /** Between the circles and the accessory. */
  gap: 14,
  /** The accessory: 48 high; expanded, as wide as the bar and 8 above it. */
  accessoryHeight: 48,
  accessoryGap: 8,
  /** How far the content must scroll (pt) one way before the bar minimizes or expands. */
  scrollThreshold: 12,
  /**
   * `.onScrollDown`: minimized after this much scrolling down (pt). iOS 27.2 is at 31-33 pt when it
   * starts, 105-124 ms after touch-down; Chrome starts scrolling a touch later, so 12 lands at the same time.
   */
  minimizeTravel: 12,
  /**
   * ... and expanded this long (ms) after the content reaches its top moving up: iOS starts at its bounce's
   * turn, 569-587 ms into a 250 ms fling; Chrome's fling reaches the top ~70 ms after iOS's would turn.
   */
  expandAtTop: 20,
  /** A touch pulling content down this far (pt) while it is at its top also expands. */
  pullAtTop: 8,
  /**
   * Springs (response s, damping, delay s), fit to the accessory's traced
   * frames: minimizing, its y lags its x and width; expanding is quicker.
   */
  minimize: { y: { response: 0.438, damping: 0.752, delay: 0.111 }, x: { response: 0.403, damping: 0.709, delay: 0.067 } },
  expand: { y: { response: 0.299, damping: 0.72, delay: 0.028 }, x: { response: 0.36, damping: 0.72, delay: 0.066 } },
  /** The bar's glass shrinking into the circle (and back): about 0.15 s in a 30 fps recording. */
  bar: { response: 0.3, damping: 0.86, delay: 0.03 },
};
