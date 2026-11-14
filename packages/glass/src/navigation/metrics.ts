/**
 * The bars' layout and motion, measured on iOS 27.2 (GlassDemo -fixture navigation; tools/navigation; see the navigation-facts note).
 * iPhone numbers unless said so; IDIOMS holds what differs per device.
 */

import { contentBottom, DEFAULT_SYSTEM_UI, safeColumn, safeInsets, type SystemUI } from "../system/safeArea";

export type Idiom = "phone" | "pad" | "duo";

export type Placement = "topBarLeading" | "topBarTrailing" | "principal" | "bottomBar" | "status";

export type BarItem = {
  /** Stable across pages: a kept item moves with the morph instead of crossfading. */
  id: string;
  placement: Placement;
  kind: "button" | "spacer" | "fixedSpacer" | "title";
  /** Width of the title, measured in the font it is drawn in (0: icon only). */
  titleWidth?: number;
  hasIcon?: boolean;
  /** `.buttonStyle(.borderedProminent / .glassProminent)`: a capsule of its own. */
  prominent?: boolean;
  /** `.sharedBackgroundVisibility(.hidden)`. */
  bare?: boolean;
  /** The trailing overflow's ellipsis. */
  overflow?: boolean;
  /** `.searchable`: its field, a capsule of this width (an icon alone in the Duo's column). */
  search?: number;
};

export type GroupFrame = { x: number; y: number; width: number; height: number };

export type BarGroup = {
  id: string;
  placement: Placement;
  frame: GroupFrame;
  /** Drawn with no glass: `bare`, or anything in the principal placement. */
  bare: boolean;
  prominent: boolean;
  /** Each item's slot in the group's frame. */
  items: { item: BarItem; x: number; width: number }[];
};

export type Metrics = {
  /** The window's top safe area (ui/system/safeArea.ts): where the bar starts. */
  safeTop: number;
  /** What a scroll view keeps at its end with no bar at the bottom. */
  contentBottom: number;
  /** Bar content's height; glass sits at its top. */
  barHeight: number;
  itemHeight: number;
  side: number;
  /** Between capsules. */
  gap: number;
  /** First and last glyph from a capsule's ends, and between glyphs. */
  groupInset: number;
  slotGap: number;
  /** A lone title's padding. */
  textPad: number;
  largeTitleHeight: number;
  /** Bottom bar: bottom of the glass above the window's bottom, height, side margin, glyph inset. */
  bottomInset: number;
  bottomHeight: number;
  bottomSide: number;
  bottomGroupInset: number;
  /** Bottom pocket's height. */
  bottomPocket: number;
  pageCorner: number;
  /** Large title's x. */
  largeSide: number;
  /** A window on iPadOS: leading items start past the window controls. */
  leadingStart: number;
  /** `.searchable`'s field: in the bottom bar (iPhone: filling it; the Duo's column: an icon), or last in the bar (iPad). */
  searchPlacement: "bottomBar" | "topBarTrailing";
  searchWidth: number;
  /** Device pixel of the keyline. */
  keyline: number;
  /** The iPhone Duo's vertical controls: icon items in a column at the trailing edge (null: in the bar). */
  column: { right: number; width: number; top: number; bottom: number; pitch: number } | null;
  /** The large title stays in the bar and never hands over (Duo). */
  largeInBar: boolean;
  /** The bar's tints in a filter of their own (GlassEffectContainer `tintLayer`): a bar that moves, as in a sheet. */
  tintLayer?: boolean;
};

export const PHONE: Metrics = {
  safeTop: safeInsets("phone", DEFAULT_SYSTEM_UI).top,
  contentBottom: contentBottom("phone"),
  barHeight: 54,
  itemHeight: 44,
  side: 16,
  gap: 12,
  groupInset: 11,
  slotGap: 30,
  textPad: 16,
  largeTitleHeight: 52,
  bottomInset: 28,
  bottomHeight: 48,
  bottomSide: 28,
  bottomGroupInset: 13,
  bottomPocket: 86,
  pageCorner: 62,
  largeSide: 16,
  leadingStart: 16,
  searchPlacement: "bottomBar",
  searchWidth: 346,
  keyline: 1 / 3,
  column: null,
  largeInBar: false,
};

export const phoneMetrics = (ui: SystemUI = DEFAULT_SYSTEM_UI): Metrics => ({ ...PHONE, safeTop: safeInsets("phone", ui).top });

/** An iPad window: `safeTop`/`safeBottom` from its size (full screen 32/20, a window 10/10), past the window controls if it's one. */
export function padMetrics(fullScreen: boolean, ui: SystemUI = DEFAULT_SYSTEM_UI): Metrics {
  const { top: safeTop, bottom: safeBottom } = safeInsets(fullScreen ? "pad" : "padWindow", ui);
  return {
    ...PHONE,
    safeTop,
    side: 10,
    leadingStart: fullScreen ? 10 : 78,
    largeSide: 20,
    bottomHeight: 44,
    bottomSide: 10,
    bottomInset: safeBottom,
    bottomPocket: 114,
    bottomGroupInset: 11,
    pageCorner: 26,
    searchPlacement: "topBarTrailing",
    searchWidth: 240,
    keyline: 0.5,
  };
}

/** The iPhone Duo: screen `outer` (466 x 678), or the inner one in landscape (951 x 669) or portrait (669 x 951; the sim can't show it). */
export function duoMetrics(screen: "outer" | "innerLandscape" | "innerPortrait", ui: SystemUI = DEFAULT_SYSTEM_UI): Metrics {
  const pose = screen === "outer" ? "duoOuter" : screen === "innerLandscape" ? "duoInnerLandscape" : "duoInnerPortrait";
  const safe = safeInsets(pose, ui);
  const base: Metrics = { ...PHONE, safeTop: safe.top, barHeight: 58, itemHeight: 48, side: 20, leadingStart: 20, largeSide: 20, largeTitleHeight: 0, bottomHeight: 48, bottomSide: 20, bottomInset: safe.bottom, bottomPocket: 82, pageCorner: 40, largeInBar: true, searchWidth: 48 };
  const column = safeColumn(pose, ui);
  if (!column) return base;
  return { ...base, column: { right: column.right, width: column.width, top: column.top, bottom: column.bottom, pitch: 52 } };
}

const ICON = 24;

/** A capsule's glyphs and labels: a lone icon in a circle, a lone title with its pads; several, 30 apart and `inset` from the ends. */
function capsule(id: string, items: BarItem[], m: Metrics, bottom: boolean): { width: number; slots: { item: BarItem; x: number; width: number }[] } {
  const height = bottom ? m.bottomHeight : m.itemHeight;
  if (items.length === 1) {
    const it = items[0];
    const width = it.search ?? (it.hasIcon || it.overflow ? height : (it.titleWidth ?? 0) + 2 * m.textPad);
    return { width, slots: [{ item: it, x: 0, width }] };
  }
  const inset = bottom ? m.bottomGroupInset : m.groupInset;
  let x = inset;
  const slots = items.map((item) => {
    const w = item.hasIcon || item.overflow ? ICON : (item.titleWidth ?? 0);
    const slot = { item, x: x - m.slotGap / 2, width: w + m.slotGap };
    x += w + m.slotGap;
    return slot;
  });
  return { width: x - m.slotGap + inset, slots };
}

/** How an item's run breaks into capsules. */
function runs(items: BarItem[]): { items: BarItem[]; bare: boolean; prominent: boolean; flexible: boolean }[] {
  const out: { items: BarItem[]; bare: boolean; prominent: boolean; flexible: boolean }[] = [];
  let open: BarItem[] | null = null;
  let flexible = false;
  for (const it of items) {
    if (it.kind === "spacer" || it.kind === "fixedSpacer") {
      open = null;
      flexible ||= it.kind === "spacer";
      if (out.length) out[out.length - 1].flexible ||= it.kind === "spacer";
      continue;
    }
    if (it.bare || it.prominent || it.search) {
      out.push({ items: [it], bare: !!it.bare, prominent: !!it.prominent, flexible: false });
      open = null;
      continue;
    }
    if (open) open.push(it);
    else {
      open = [it];
      out.push({ items: open, bare: false, prominent: false, flexible: false });
    }
  }
  return out;
}

export type TitlePlace = { x: number; width: number; centered: boolean } | null;

export type BarLayout = { groups: BarGroup[]; title: TitlePlace; principal: BarGroup | null };

/** The Duo's column: icon items from `top` down in their capsules, 12 apart; titles stay in the bar. Bottom bar's items end at the column's bottom. */
function columnGroups(runsOf: ReturnType<typeof runs>, c: NonNullable<Metrics["column"]>, windowWidth: number, y0: number, placement: Placement, prefix: string) {
  const out: BarGroup[] = [];
  let y = y0;
  runsOf.forEach((run, i) => {
    const height = c.width + c.pitch * (run.items.length - 1);
    out.push({
      id: `${prefix}-${i}`,
      placement,
      frame: { x: windowWidth - c.right - c.width, y, width: c.width, height },
      bare: run.bare,
      prominent: run.prominent,
      items: run.items.map((item, k) => ({ item, x: k * c.pitch, width: c.width })),
    });
    y += height + 12;
  });
  return out;
}

/**
 * Lays a page's items out. Leading from the left; trailing from the right, their last at the margin; capsules 12 apart; a title centered in the
 * window when it clears both by `gap`, else at the leading side, truncated before the trailing items. Too many items for the bar: as many as fit, then an overflow.
 */
export function layoutBar(items: BarItem[], hasBack: boolean, windowWidth: number, titleWidth: number, m: Metrics): BarLayout {
  const y = m.safeTop;
  let leading = items.filter((i) => i.placement === "topBarLeading");
  if (hasBack) leading.unshift({ id: "__back", placement: "topBarLeading", kind: "button", hasIcon: true });
  let trailing = items.filter((i) => i.placement === "topBarTrailing");
  const groups: BarGroup[] = [];
  if (m.column) {
    // Icons leave for the column (leading first); titles stay in the bar, the trailing ones short of the column.
    const c = m.column;
    const iconRuns = [...runs(leading.filter((i) => i.hasIcon || i.kind !== "button")), ...runs(trailing.filter((i) => i.hasIcon || i.kind !== "button"))];
    groups.push(...columnGroups(iconRuns, c, windowWidth, c.top, "topBarTrailing", "column"));
    leading = leading.filter((i) => i.kind === "button" && !i.hasIcon);
    trailing = trailing.filter((i) => i.kind === "button" && !i.hasIcon);
  }
  const leftRuns = runs(leading);
  const rightRuns = runs(trailing);
  let left = m.leadingStart;
  const place = (run: ReturnType<typeof runs>[number], x: number, placement: Placement, index: number) => {
    const c = capsule("", run.items, m, false);
    groups.push({ id: `${placement}-${index}`, placement, frame: { x, y, width: c.width, height: m.itemHeight }, bare: run.bare, prominent: run.prominent, items: c.slots });
    return c.width;
  };
  leftRuns.forEach((run, i) => {
    left += place(run, left, "topBarLeading", i) + m.gap;
  });
  // Overflow: only a single run can overflow here (the common case); it keeps what fits, then the ellipsis.
  let right = windowWidth - (m.column ? m.column.right + m.column.width + m.gap : m.side);
  const room = right - left;
  const fitting = rightRuns.map((run) => ({ ...run }));
  if (fitting.length === 1) {
    const run = fitting[0];
    const widthOf = (its: BarItem[]) => capsule("", its, m, false).width;
    if (widthOf(run.items) > room) {
      const kept: BarItem[] = [...run.items];
      const more: BarItem = { id: "__overflow", placement: "topBarTrailing", kind: "button", overflow: true, hasIcon: true };
      while (kept.length && widthOf([...kept, more]) > room) kept.pop();
      run.items = [...kept, more];
    }
  }
  // (From the far end, so indices stay put as items come and go on the leading side of the run.)
  [...fitting].reverse().forEach((run, i) => {
    const c = capsule("", run.items, m, false);
    right -= c.width;
    groups.push({ id: `topBarTrailing-${i}`, placement: "topBarTrailing", frame: { x: right, y, width: c.width, height: m.itemHeight }, bare: run.bare, prominent: run.prominent, items: c.slots });
    right -= m.gap;
  });
  right += m.gap;
  const principalItems = items.filter((i) => i.placement === "principal");
  let principal: BarGroup | null = null;
  if (principalItems.length) {
    const c = capsule("", principalItems, m, false);
    principal = { id: "principal", placement: "principal", frame: { x: (windowWidth - c.width) / 2, y, width: c.width, height: m.itemHeight }, bare: true, prominent: false, items: c.slots };
    groups.push(principal);
  }
  let title: TitlePlace = null;
  if (titleWidth > 0 && !principal) {
    const lo = left;
    const hi = right - m.gap;
    const center = (windowWidth - titleWidth) / 2;
    // (With the Duo's column the title stays leading.)
    if (!m.column && center >= lo && center + titleWidth <= hi) title = { x: center, width: titleWidth, centered: true };
    else title = { x: lo, width: Math.max(0, Math.min(titleWidth, hi - lo)), centered: false };
  }
  return { groups, title, principal };
}

/** The bottom bar: flexible spacers push capsules apart, equally; the title-less glass sits above the home indicator. */
export function layoutBottom(items: BarItem[], windowWidth: number, windowHeight: number, m: Metrics): BarGroup[] {
  const bottom = items.filter((i) => i.placement === "bottomBar" || i.placement === "status");
  if (!bottom.length) return [];
  if (m.column) {
    const c = m.column;
    const made = runs(bottom);
    const total = made.reduce((s, r) => s + c.width + c.pitch * (r.items.length - 1), 0) + 12 * (made.length - 1);
    return columnGroups(made, c, windowWidth, windowHeight - c.bottom - total, "bottomBar", "bottomBar");
  }
  const y = windowHeight - m.bottomInset - m.bottomHeight;
  const made = runs(bottom).map((run, i) => {
    const c = capsule("", run.items, m, true);
    return { id: `bottomBar-${i}`, placement: "bottomBar" as const, width: c.width, slots: c.slots, bare: run.bare, prominent: run.prominent, flexible: run.flexible };
  });
  const free = windowWidth - 2 * m.bottomSide - made.reduce((s, r) => s + r.width, 0);
  const groups: BarGroup[] = [];
  const pushed = made.length > 1 && made.slice(0, -1).some((r) => r.flexible);
  const spaces = made.slice(0, -1).filter((r) => r.flexible).length;
  let x = pushed ? m.bottomSide : made.length === 1 ? (windowWidth - made[0].width) / 2 : (windowWidth - made.reduce((s, r) => s + r.width, 0) - m.gap * (made.length - 1)) / 2;
  for (const r of made) {
    groups.push({ id: r.id, placement: r.placement, frame: { x, y, width: r.width, height: m.bottomHeight }, bare: r.bare, prominent: r.prominent, items: r.slots });
    x += r.width + (pushed ? (r.flexible ? free / spaces : m.gap) : m.gap);
  }
  return groups;
}

/** Bar items coming in and going out with a push or pop, from its start (ms): scale of the glyph (0.2 is a dot). */
export const ICON_IN = [[0, 0.2], [70, 0.2], [100, 0.39], [134, 0.64], [167, 0.86], [200, 1.02], [233, 1.09], [267, 1.11], [300, 1.07], [333, 1.02], [367, 1], [400, 0.98], [470, 1]] as const;
export const ICON_OUT = [[0, 1], [70, 1], [100, 0.92], [134, 0.75], [167, 0.58], [200, 0.46], [233, 0.33], [267, 0.25], [300, 0.21], [333, 0.17]] as const;

/** A page's slide on push and pop: remaining fraction of the way, per 1/60 s from the start (filmed trace; one curve for both). */
export function slideLeft(ms: number): number {
  // Critically damped-like: fit to x(t)/402 at 33..333 ms (.754 .49 .30 .177 .102 .057 .032 .017 .01 .005).
  const t = ms / 1000;
  return Math.min(1, (1 + 14.5 * t) * Math.exp(-14.5 * t) * 0.62 + 0.38 * Math.exp(-t / 0.0617));
}

/** How far the page beneath travels: 30% of the width. */
export const PARALLAX = 0.3;

/** The dim over the page beneath: black at this alpha at most, both schemes (halfway through a held swipe, white text reads 241). */
export const DIM = { light: 0.11, dark: 0.11 };

/** A push or pop's glass: sets off this late (ms), on this spring (traced frames, x and width). */
export const MORPH_DELAY = 70;
export const MORPH_SPRING = { response: 0.36, dampingFraction: 0.78 };
/** Glass whose items change swells meanwhile, from the push or pop's start (ms): its scale. */
export const MORPH_SWELL = [[70, 1], [100, 1.09], [134, 1.16], [167, 1.205], [200, 1.215], [233, 1.16], [267, 1.09], [300, 1.045], [333, 1], [367, 0.978], [433, 0.978], [500, 1]] as const;

/**
 * Large title <-> inline title, by the time since the scroll crossed (not by the scroll): collapse fades the large view from ~100 ms, inline title
 * rises 15 pt and sharpens from 4 pt of blur (opacity, y and blur are one curve).
 */
export const TITLE_IN = [[0, 0], [17, 0.063], [50, 0.227], [84, 0.407], [117, 0.566], [151, 0.693], [216, 0.857], [283, 0.939], [350, 0.975], [433, 0.993], [533, 1]] as const;
export const LARGE_OUT = [[0, 1], [17, 0.919], [50, 0.72], [84, 0.446], [117, 0.187], [151, 0.034], [216, 0]] as const;
export const TITLE_RISE = 15;
export const TITLE_BLUR = 4;
export const lookup = (table: readonly (readonly [number, number])[], t: number) => {
  if (t <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i += 1) {
    if (t <= table[i][0]) {
      const [a, va] = table[i - 1];
      const [b, vb] = table[i];
      return va + ((vb - va) * (t - a)) / (b - a);
    }
  }
  return table[table.length - 1][1];
};

/** The scroll edge effect (ScrollEdgeEffectView v8), per style. Sigmas and masks fit to the black/white sweeps (tools/navigation/fit_blur.py), knots evenly over the pocket. */
export const EDGE = {
  hard: {
    sigmas: [2.7, 10.8, 34.8],
    masks: [
      [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.98, 0.62, 0.47],
      [1.0, 1.0, 0.53, 0.53, 0.53, 0.53, 0.37, 0.33, 0.33],
      [0.62, 0.62, 0.62, 0.48, 0.42, 0.41, 0.41, 0.41, 0.41],
    ],
    /** The page's background, over the blurred content (Replay layer). */
    replay: { light: 0.5, dark: 0.6 },
  },
  soft: {
    height: 128,
    sigmas: [1.4, 10.8, 38.7],
    masks: [
      [1.0, 1.0, 1.0, 1.0, 0.94, 0.65, 0.46, 0.03, 0.0],
      [1.0, 0.75, 0.24, 0.24, 0.15, 0.06, 0.0, 0.0, 0.0],
      [0.52, 0.52, 0.51, 0.33, 0.2, 0.11, 0.04, 0.0, 0.0],
    ],
    /** The background's alpha, every 4 pt from the top (solid backdrops). */
    replay: {
      light: [0.4614, 0.4588, 0.4562, 0.4484, 0.4379, 0.4301, 0.4183, 0.4078, 0.3948, 0.3804, 0.3595, 0.3412, 0.3176, 0.2954, 0.2719, 0.2497, 0.2248, 0.2, 0.1752, 0.1477, 0.1229, 0.1007, 0.0797, 0.0601, 0.0458, 0.0314, 0.0209, 0.0105, 0.0039, 0, 0],
      dark: [0.5621, 0.5608, 0.5582, 0.5503, 0.5425, 0.5307, 0.5163, 0.5007, 0.4824, 0.4601, 0.4379, 0.4118, 0.3869, 0.3582, 0.3281, 0.2954, 0.2654, 0.234, 0.2026, 0.1739, 0.1464, 0.119, 0.0941, 0.0732, 0.051, 0.0327, 0.0209, 0.0092, 0.0039, 0, 0],
    },
  },
  /** Saturation and lift in the hard pocket's color matrix (rows of the Pocket's colorMatrix filter). */
  matrix: [
    [1.1969, -0.1789, -0.018, 0.03],
    [-0.0531, 1.0712, -0.0181, 0.03],
    [-0.0532, -0.1787, 1.232, 0.03],
  ],
  /** What's left over after the model above, on every solid measured (levels / 255). */
  lift: 0.019,
  keyline: { light: "rgba(0, 0, 0, 0.1)", dark: "rgba(255, 255, 255, 0.1)", height: 1 / 3 },
} as const;
