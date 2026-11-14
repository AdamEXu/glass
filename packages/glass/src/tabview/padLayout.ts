import { ceilTo, type MeasureText, snapTo } from "./layout";
import { DUO_SIDEBAR, PAD, PAD_EDIT, PAD_SIDEBAR, PAD_TOP_BAR } from "./metrics";
import type { Rect } from "./tapAnimation";

/** iPad: 2x. */
const SCALE = 2;
const snap = (value: number) => snapTo(value, SCALE);
export const ceilPixel = (value: number) => ceilTo(value, SCALE);

/** Inter's hhea ascender + descender per point of size: a UILabel's height before rounding. */
const INTER_LINE = (1984 + 494) / 2048;
export const padLineHeight = (size: number) => ceilPixel(size * INTER_LINE);

export type Insets = { top: number; left: number; bottom: number; right: number };

/**
 * What an iPad TabView shows at a window size (verified on iPadOS 27.2 by
 * resizing windows continuously and relaunching at fixed sizes):
 *
 * - narrower than 668 pt (compact width): the iPhone-style floating bar at the bottom;
 * - `.sidebarAdaptable`, wider than 1024 and wider than tall: the sidebar;
 * - otherwise: the floating bar at the top (with a sidebar toggle when sidebarAdaptable).
 *
 * The switch is immediate (no animation), live as a window is resized.
 */
export type PadMode = "compact" | "topBar" | "sidebar";

export function padMode(window: { width: number; height: number }, style: "automatic" | "sidebarAdaptable" | "tabBarOnly"): PadMode {
  if (window.width < PAD.regularWidth) return "compact";
  if (style === "sidebarAdaptable" && window.width > PAD.sidebarWidth && window.width > window.height) return "sidebar";
  return "topBar";
}

export type TopBarItem = { title: string; badge?: string };

export type TopBarCell = {
  /** Index into the items passed in. */
  index: number;
  frame: Rect;
  /** Title's left edge in the unselected (Medium) and selected (Semibold) weights; its box top. */
  titleX: number;
  selectedTitleX: number;
  titleY: number;
  badge: (Rect & { text: string }) | null;
};

export type TopBarLayout = {
  platter: Rect;
  cells: TopBarCell[];
  /** Items past the visible cells (the bar pages to them). */
  overflow: number;
  toggle: Rect | null;
  search: Rect | null;
  /** The trailing page button, when cells overflow. */
  pageButton: Rect | null;
  /** The leading page button (back to the cells before), once paged past the first. */
  backButton: Rect | null;
  /** Where the next and the previous page start (indices into the items), when there are such pages. */
  nextPage: number | null;
  previousPage: number | null;
  titleSize: number;
};

/**
 * The floating tab bar of a regular-width iPad window: a glass capsule
 * centered at the top safe-area inset, holding the sidebar toggle (when
 * `.sidebarAdaptable`), text-only cells side by side, and a pinned search tab.
 * As many whole cells as fit (see PAD_TOP_BAR.maxFraction); the rest page.
 */
/** Slack (pt) on PAD_TOP_BAR.maxCells for the Inter-derived cell widths' error. */
const CELL_SLACK = 2;

export function topBarLayout(
  items: TopBarItem[],
  options: { toggle: boolean; search: boolean },
  window: { width: number },
  safeTop: number,
  measure: MeasureText,
  firstVisible = 0,
  /** Cell widths to use instead (comparisons with iOS, which sizes cells with SF). */
  cellWidths?: number[],
): TopBarLayout {
  const m = PAD_TOP_BAR;
  const widths = items.map((item, i) => cellWidths?.[i] ?? ceilPixel(m.sfScale * measure(item.title, m.selectedTitleWeight, m.titleSize) + m.sfMargin));
  const base = m.padding + (options.toggle ? m.toggleWidth : 0);
  const trailing = (options.search ? m.searchWidth : 0) + m.padding;
  const maxPlatter = m.maxFraction * window.width - m.maxInset;
  // Cells first..first+count-1 fit, with a page button at either end that has cells past it.
  const fitsFrom = (first: number, count: number) => {
    const cells = widths.slice(first, first + count).reduce((a, b) => a + b, 0);
    const pages = (first > 0 ? m.pageButtonWidth : 0) + (first + count < items.length ? m.pageButtonWidth : 0);
    // The cap with a little slack: cells sized from Inter (sfScale) are within a point of iOS's each, and
    // iPadOS fills it exactly (8 tabs, portrait: the second page's six cells are 517).
    return base + cells + trailing + pages <= maxPlatter && cells <= m.maxCells + CELL_SLACK;
  };
  const visibleFrom = (first: number) => {
    let count = items.length - first;
    while (count > 1 && !fitsFrom(first, count)) count--;
    return count;
  };
  const leading = base + (firstVisible > 0 ? m.pageButtonWidth : 0);
  const total = (count: number) => widths.slice(firstVisible, firstVisible + count).reduce((a, b) => a + b, 0);
  const available = items.length - firstVisible;
  const visible = visibleFrom(firstVisible);
  const overflow = available - visible;
  const cellsWidth = total(visible);
  const pageWidth = overflow > 0 ? m.pageButtonWidth : 0;
  const width = leading + cellsWidth + trailing + pageWidth;
  const platter = { x: snap((window.width - width) / 2), y: safeTop, width, height: m.height };
  const cellY = platter.y + m.padding;
  const titleHeight = padLineHeight(m.titleSize);
  let x = platter.x + leading;
  const cells: TopBarCell[] = [];
  for (let i = firstVisible; i < firstVisible + visible; i++) {
    const w = widths[i];
    const regular = ceilPixel(measure(items[i].title, m.titleWeight, m.titleSize));
    const selected = ceilPixel(measure(items[i].title, m.selectedTitleWeight, m.titleSize));
    const frame = { x, y: cellY, width: w, height: m.cellHeight };
    cells.push({
      index: i,
      frame,
      // UILabel frames are centered exactly (quarter points at 2x), not pixel-snapped.
      titleX: x + (w - regular) / 2,
      selectedTitleX: x + (w - selected) / 2,
      titleY: cellY + m.titleTop + (padLineHeight(m.titleSize) - titleHeight),
      badge: badgeFrame(items[i].badge, frame, measure),
    });
    x += w;
  }
  return {
    platter,
    cells,
    overflow,
    toggle: options.toggle ? { x: platter.x + m.padding, y: cellY, width: m.toggleWidth, height: m.cellHeight } : null,
    search: options.search
      ? { x: platter.x + width - m.padding - m.searchWidth, y: platter.y, width: m.searchWidth, height: m.height }
      : null,
    pageButton: overflow > 0 ? { x: platter.x + width - m.pageButtonWidth, y: cellY, width: m.pageButtonWidth, height: m.cellHeight } : null,
    backButton: firstVisible > 0 ? { x: platter.x + base - m.padding + 0.5, y: cellY, width: m.pageButtonWidth, height: m.cellHeight } : null,
    // iPadOS pages forward to the last cells that fit (ending at the last item), back to where they began.
    nextPage: overflow > 0 ? (() => {
      let last = items.length - 1;
      while (last > firstVisible + 1 && fitsFrom(last - 1, items.length - last + 1)) last--;
      return Math.min(firstVisible + visible, last);
    })() : null,
    previousPage: firstVisible > 0 ? (() => {
      let start = firstVisible - 1;
      while (start > 0 && fitsFrom(start - 1, firstVisible - start + 1)) start--;
      return start;
    })() : null,
    titleSize: m.titleSize,
  };
}

function badgeFrame(badge: string | undefined, cell: Rect, measure: MeasureText) {
  if (!badge) return null;
  const b = PAD_TOP_BAR.badge;
  const width = Math.max(b.height, ceilPixel(measure(badge, b.weight, b.size)) + b.paddingX * 2);
  const right = cell.x + cell.width + b.overhang;
  return { x: right - width, y: cell.y + b.top, width, height: b.height, text: badge };
}

export type SidebarItem = {
  title: string;
  badge?: string;
  section?: string;
  /** The title's lines, as wrapped for the row's width (`UITabSidebarItem`'s two-line titles). */
  lines?: { rest: string[]; edit: string[] };
};

export type SidebarRow =
  | { kind: "tab"; index: number; frame: Rect; titleY: number; lines?: string[]; /** Fading in or out (Edit mode's unchecked rows). */ alpha?: number; /** Leaving the list: drawn, not touchable. */ gone?: boolean }
  | { kind: "header"; title: string; frame: Rect; titleY: number; collapsed: boolean; /** The chevron's turn to pointing sideways, 0-1. */ turn?: number };

export type SidebarLayout = {
  /** The iPad's sidebar, or the iPhone Duo's (DUO_SIDEBAR). */
  variant: "pad" | "duo";
  panel: Rect;
  edit: Rect;
  toggle: Rect;
  rows: SidebarRow[];
  /** Edit mode: Done (where Edit is), Reset (trailing), and the hint's first line box. */
  done: Rect;
  reset: Rect;
  hint: Rect;
};

/**
 * The sidebar: a glass panel the window's height at its leading edge; under
 * the top safe area a navigation bar with Edit and the hide toggle; then a
 * row per tab (icon, title), each section under a collapsible header.
 */
export function sidebarLayout(
  items: SidebarItem[],
  window: { height: number },
  safeTop: number,
  docked: boolean,
  collapsed: ReadonlySet<string>,
  /** Edit mode: the hint above the rows, rows 2 pt apart; every item listed. */
  editing = false,
  /** Items left out (unchecked in Edit mode), outside Edit mode. Indices stay those of `items`. */
  hidden?: (index: number) => boolean,
  variant: "pad" | "duo" = "pad",
  /** The items in the order they're listed (a section's rows reordered, deleted ones left out). */
  order?: number[],
): SidebarLayout {
  const m = variant === "duo" ? { ...PAD_SIDEBAR, ...DUO_SIDEBAR } : PAD_SIDEBAR;
  const e = PAD_EDIT;
  const navY = safeTop;
  const toggleInset = docked ? m.toggleInset.docked : m.toggleInset.overlay;
  const rows: SidebarRow[] = [];
  const rowsTop = navY + m.navHeight + m.rowsTop;
  let y = rowsTop + (editing ? e.hint.height : 0);
  const rowWidth = m.width - m.rowX - m.rowTrailing;
  const titleHeight = padLineHeight(m.titleSize);
  let section: string | undefined;
  (order ?? items.map((_, i) => i)).forEach((index) => {
    const item = items[index];
    if (item.section && item.section !== section) {
      y += editing ? e.sectionGap : m.sectionGap;
      rows.push({
        kind: "header",
        title: item.section,
        frame: { x: m.rowX, y, width: rowWidth, height: m.headerHeight },
        titleY: snap(y + (m.headerHeight - titleHeight) / 2),
        collapsed: collapsed.has(item.section),
      });
      y += m.headerHeight + (editing ? e.rowGap : 0);
    }
    section = item.section;
    if (item.section && collapsed.has(item.section)) return;
    if (!editing && hidden?.(index)) return;
    const lines = editing ? item.lines?.edit : item.lines?.rest;
    const height = lines && lines.length > 1 ? e.twoLineRow : m.rowHeight;
    const textHeight = lines && lines.length > 1 ? e.twoLineText : titleHeight;
    rows.push({ kind: "tab", index, frame: { x: m.rowX, y, width: rowWidth, height }, titleY: snap(y + (height - textHeight) / 2), lines });
    y += height + (editing ? e.rowGap : 0);
  });
  return {
    variant,
    panel: { x: 0, y: 0, width: m.width, height: window.height },
    edit: { x: m.editX, y: navY, width: m.editWidth, height: m.buttonHeight },
    toggle: { x: m.width - toggleInset - m.buttonHeight, y: navY, width: m.buttonHeight, height: m.buttonHeight },
    rows,
    done: { x: m.editX, y: navY, width: e.doneSize, height: m.buttonHeight },
    reset: { x: m.width - e.reset.trailing - e.reset.width, y: navY, width: e.reset.width, height: m.buttonHeight },
    hint: { x: m.rowX + e.hint.x, y: rowsTop + e.hint.top, width: e.hint.width, height: e.hint.lineHeight },
  };
}
