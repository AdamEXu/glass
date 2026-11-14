import { BADGE, INLINE, STACKED } from "./metrics";

export type ItemFrame = {
  x: number;
  y: number;
  width: number;
  height: number;
  icon: { x: number; y: number; size: number };
  title: { x: number; y: number; width: number; height: number };
  selectedTitle: { x: number; width: number };
  badge: { x: number; y: number; width: number; height: number } | null;
};

export type BarLayout = {
  kind: "stacked" | "inline" | "vertical";
  platter: { x: number; y: number; width: number; height: number };
  items: ItemFrame[];
  titleSize: number;
  titleWeight: number;
  selectedTitleWeight: number;
};

export type MeasureText = (text: string, weight: number, size: number) => number;

// UIKit snaps frames to device pixels: a third of a point at 3x.
const PIXEL = 1 / 3;
const snap = (value: number) => Math.round(value / PIXEL) * PIXEL;
const ceilPixel = (value: number) => Math.ceil(value / PIXEL - 1e-6) * PIXEL;

export const snapTo = (value: number, scale: number) => Math.round(value * scale) / scale;
export const ceilTo = (value: number, scale: number) => Math.ceil(value * scale - 1e-6) / scale;

export const lineHeight = (size: number) => ceilPixel(size * INTER_LINE);
// Inter's hhea ascender + descender over unitsPerEm: UILabel's line box has no line gap.
const INTER_LINE = (1984 + 494) / 2048;

export type BarItemInput = { title: string; badge?: string; iconWidth?: number };

export function phoneBarLayout(
  kind: "stacked" | "inline",
  items: BarItemInput[],
  screen: { width: number; height: number },
  measure: MeasureText,
): BarLayout {
  return kind === "stacked" ? stackedLayout(items, screen, measure) : inlineLayout(items, screen, measure);
}

export type StackedMetrics = typeof STACKED;

export function padCompactLayout(
  items: BarItemInput[],
  window: { width: number; height: number },
  metrics: StackedMetrics,
  measure: MeasureText,
): BarLayout {
  return stackedLayout(items, window, measure, metrics, 2);
}

function stackedLayout(
  items: BarItemInput[],
  screen: { width: number; height: number },
  measure: MeasureText,
  m: StackedMetrics = STACKED,
  scale = 3,
): BarLayout {
  const snap = (value: number) => snapTo(value, scale);
  const ceilPixel = (value: number) => ceilTo(value, scale);
  const n = items.length;
  const titleWidths = items.map((item) => ceilPixel(measure(item.title, m.titleWeight, m.titleSize)));
  const selectedWidths = items.map((item) => ceilPixel(measure(item.title, m.selectedTitleWeight, m.titleSize)));
  const natural = m.padding * 2 + m.naturalButton + m.naturalPitch * (n - 1);
  const maxWidth = screen.width - m.sideInset * 2;
  let platterWidth: number;
  let buttonWidth: number;
  let pitch: number;
  if (n === 1 || (n <= m.naturalTabs && natural < maxWidth)) {
    platterWidth = natural;
    buttonWidth = m.naturalButton;
    pitch = m.naturalPitch;
  } else {
    platterWidth = maxWidth;
    const inner = maxWidth - m.padding * 2;
    const overlap = m.fillOverlap[Math.min(n, 5)] ?? m.fillOverlap[5];
    // UIKit sizes the title floor with SF, not the Inter drawn here, so the phone's floor is a fit to measured widths.
    const widest = Math.max(...titleWidths);
    const floor = m === STACKED ? widest * 1.345 + 18.8 : widest + m.titleMargin;
    buttonWidth = snap(Math.max((inner - overlap) / n + overlap, floor));
    pitch = (inner - buttonWidth) / (n - 1);
  }
  const platter = {
    x: snap((screen.width - platterWidth) / 2),
    y: screen.height - m.bottomInset - m.height,
    width: platterWidth,
    height: m.height,
  };
  const titleHeight = lineHeight(m.titleSize);
  const frames = items.map((item, i): ItemFrame => {
    // Contents center on the unsnapped button; their left edges round up to a pixel.
    const left = platter.x + m.padding + pitch * i;
    const center = left + buttonWidth / 2;
    const y = platter.y + m.padding;
    const iconX = ceilPixel(center - m.iconSize / 2);
    const iconY = y + m.iconTop;
    return {
      x: snap(left),
      y,
      width: buttonWidth,
      height: m.buttonHeight,
      icon: { x: iconX, y: iconY, size: m.iconSize },
      title: {
        x: ceilPixel(center - titleWidths[i] / 2),
        y: y + m.titleBottom - titleHeight,
        width: titleWidths[i],
        height: titleHeight,
      },
      selectedTitle: { x: ceilPixel(center - selectedWidths[i] / 2), width: selectedWidths[i] },
      badge: badgeFrame(item.badge, iconX + m.iconSize, y, measure),
    };
  });
  return {
    kind: "stacked",
    platter,
    items: frames,
    titleSize: m.titleSize,
    titleWeight: m.titleWeight,
    selectedTitleWeight: m.selectedTitleWeight,
  };
}

function inlineLayout(items: BarItemInput[], screen: { width: number; height: number }, measure: MeasureText): BarLayout {
  const m = INLINE;
  const titleWidths = items.map((item) => ceilPixel(measure(item.title, m.titleWeight, m.titleSize)));
  const iconWidths = items.map((item) => item.iconWidth ?? m.iconSize);
  const widths = titleWidths.map((w, i) => m.iconLeading + iconWidths[i] + m.iconGap + w + m.titleTrailing);
  const platterWidth = m.padding * 2 + widths.reduce((a, b) => a + b, 0) + m.gap * (items.length - 1);
  const platter = {
    x: snap((screen.width - platterWidth) / 2),
    y: screen.height - m.bottomInset - m.height,
    width: platterWidth,
    height: m.height,
  };
  const titleHeight = lineHeight(m.titleSize);
  let x = platter.x + m.padding;
  const frames = items.map((item, i): ItemFrame => {
    const y = platter.y + m.padding;
    const titleX = snap(x + m.iconLeading + iconWidths[i] + m.iconGap);
    const iconCenter = x + m.iconLeading + iconWidths[i] / 2;
    const frame: ItemFrame = {
      x: snap(x),
      y,
      width: widths[i],
      height: m.buttonHeight,
      icon: { x: snap(iconCenter - m.iconSize / 2), y: y + (m.buttonHeight - m.iconSize) / 2, size: m.iconSize },
      title: {
        x: titleX,
        y: snap(y + (m.buttonHeight - titleHeight) / 2),
        width: titleWidths[i],
        height: titleHeight,
      },
      selectedTitle: { x: titleX, width: titleWidths[i] },
      badge: badgeFrame(item.badge, titleX + titleWidths[i], y - BADGE.top, measure, snap(x + widths[i]) + m.badgeOverhang),
    };
    x += widths[i] + m.gap;
    return frame;
  });
  return {
    kind: "inline",
    platter,
    items: frames,
    titleSize: m.titleSize,
    titleWeight: m.titleWeight,
    selectedTitleWeight: m.selectedTitleWeight,
  };
}

function badgeFrame(badge: string | undefined, anchorRight: number, buttonTop: number, measure: MeasureText, maxRight = Infinity) {
  if (!badge) return null;
  const textWidth = ceilPixel(measure(badge, BADGE.weight, BADGE.size));
  const height = lineHeight(BADGE.size) + BADGE.paddingY * 2;
  const width = Math.max(height, textWidth + BADGE.paddingX * 2);
  return {
    x: Math.min(anchorRight - BADGE.iconOverlap, maxRight - width),
    y: buttonTop + BADGE.top,
    width,
    height,
  };
}

/** iPhone Duo: a vertical icon-only strip at the trailing edge, bottom aligned, on the outer screen and on the inner one in landscape. */
export function verticalBarLayout(items: BarItemInput[], screen: { width: number; height: number }): BarLayout {
  const m = VERTICAL;
  const height = m.padding * 2 + m.buttonHeight + m.pitch * (items.length - 1);
  const platter = { x: screen.width - m.inset - m.width, y: screen.height - m.inset - height, width: m.width, height };
  return {
    kind: "vertical",
    platter,
    titleSize: 10,
    titleWeight: 500,
    selectedTitleWeight: 600,
    items: items.map((_, i) => {
      const x = platter.x + m.padding;
      const y = platter.y + m.padding + i * m.pitch;
      return {
        x,
        y,
        width: m.buttonWidth,
        height: m.buttonHeight,
        icon: { x: x + m.iconX, y: y + m.iconY, size: 24 },
        // Zero-size boxes where UIKit keeps its hidden labels.
        title: { x: x + m.buttonWidth / 2, y: y + m.buttonHeight - 9, width: 0, height: 0 },
        selectedTitle: { x: x + m.buttonWidth / 2, width: 0 },
        badge: null,
      };
    }),
  };
}

const VERTICAL = { width: 48, inset: 24, padding: 2, buttonWidth: 44, buttonHeight: 58, pitch: 50, iconX: 10, iconY: 17 };
