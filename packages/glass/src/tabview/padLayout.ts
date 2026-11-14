import { ceilTo, type MeasureText, snapTo } from "./layout";
import { DUO_SIDEBAR, PAD, PAD_EDIT, PAD_SIDEBAR, PAD_TOP_BAR } from "./metrics";
import type { Rect } from "./tapAnimation";

const SCALE = 2;
const snap = (value: number) => snapTo(value, SCALE);
export const ceilPixel = (value: number) => ceilTo(value, SCALE);

const INTER_LINE = (1984 + 494) / 2048;
export const padLineHeight = (size: number) => ceilPixel(size * INTER_LINE);

export type Insets = { top: number; left: number; bottom: number; right: number };

export type PadMode = "compact" | "topBar" | "sidebar";

export function padMode(window: { width: number; height: number }, style: "automatic" | "sidebarAdaptable" | "tabBarOnly"): PadMode {
  if (window.width < PAD.regularWidth) return "compact";
  if (style === "sidebarAdaptable" && window.width > PAD.sidebarWidth && window.width > window.height) return "sidebar";
  return "topBar";
}

export type TopBarItem = { title: string; badge?: string };

export type TopBarCell = {
  index: number;
  frame: Rect;
  titleX: number;
  selectedTitleX: number;
  titleY: number;
  badge: (Rect & { text: string }) | null;
};

export type TopBarLayout = {
  platter: Rect;
  cells: TopBarCell[];
  overflow: number;
  toggle: Rect | null;
  search: Rect | null;
  pageButton: Rect | null;
  backButton: Rect | null;
  nextPage: number | null;
  previousPage: number | null;
  titleSize: number;
};

// Cells are sized from Inter, each within a point of iOS's SF width, and iPadOS fills maxCells exactly.
const CELL_SLACK = 2;

export function topBarLayout(
  items: TopBarItem[],
  options: { toggle: boolean; search: boolean },
  window: { width: number },
  safeTop: number,
  measure: MeasureText,
  firstVisible = 0,
  cellWidths?: number[],
): TopBarLayout {
  const m = PAD_TOP_BAR;
  const widths = items.map((item, i) => cellWidths?.[i] ?? ceilPixel(m.sfScale * measure(item.title, m.selectedTitleWeight, m.titleSize) + m.sfMargin));
  const base = m.padding + (options.toggle ? m.toggleWidth : 0);
  const trailing = (options.search ? m.searchWidth : 0) + m.padding;
  const maxPlatter = m.maxFraction * window.width - m.maxInset;
  const fitsFrom = (first: number, count: number) => {
    const cells = widths.slice(first, first + count).reduce((a, b) => a + b, 0);
    const pages = (first > 0 ? m.pageButtonWidth : 0) + (first + count < items.length ? m.pageButtonWidth : 0);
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
  lines?: { rest: string[]; edit: string[] };
};

export type SidebarRow =
  | { kind: "tab"; index: number; frame: Rect; titleY: number; lines?: string[]; alpha?: number; gone?: boolean }
  | { kind: "header"; title: string; frame: Rect; titleY: number; collapsed: boolean; turn?: number };

export type SidebarLayout = {
  variant: "pad" | "duo";
  panel: Rect;
  edit: Rect;
  toggle: Rect;
  rows: SidebarRow[];
  done: Rect;
  reset: Rect;
  hint: Rect;
};

export function sidebarLayout(
  items: SidebarItem[],
  window: { height: number },
  safeTop: number,
  docked: boolean,
  collapsed: ReadonlySet<string>,
  editing = false,
  hidden?: (index: number) => boolean,
  variant: "pad" | "duo" = "pad",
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
