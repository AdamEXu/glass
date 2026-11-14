/**
 * The window's safe area, per device and pose, in one place: what the status bar, the camera cutout and the device's own shape each take.
 * `NavigationStack`, `TabView`, the sheets, menus and alerts read this; change a part here, or the switches with `setSystemUI`, and they follow.
 *
 * iOS 27.2, measured on the sim (see the iphone-duo-facts and app-facts notes). iOS has no switch for any of this, so what the
 * switches turn off is inferred:
 * - iPhone's top is the largest of its parts, as the status bar sits beside the island and adds nothing to it (hidden bar: the island still takes 62).
 *   No island: the iPad's status bar (32, row in its middle), the one device with this bar and no cutout. Neither: `rest`, as far from the top as bars are from the side,
 *   the rule of an iPad window (10, 10), the Duo's column (24, 24) and the iPhone's bottom bar (28, 28).
 * - The Duo's column adds up, top down: `rest`, island, status bar. The inner screen has the same column without an island, which is what gives the island's 50.
 */

export type Pose = "phone" | "pad" | "padWindow" | "duoOuter" | "duoInnerLandscape" | "duoInnerPortrait";

/** `on` draws the hole and keeps its room; `hidden` keeps its room (a real device has its own hole); `off` has neither. */
export type CutoutMode = "on" | "hidden" | "off";

export type Insets = { top: number; bottom: number; leading: number; trailing: number };

export type SystemUI = {
  /** The status bar: drawn, and its room kept. */
  statusBar: boolean;
  cutout: CutoutMode;
  /** The browser's `env(safe-area-inset-*)` on a real device; only the top reaches bars and content, the window is cut for the rest (`useEnvInsets`). */
  envTop?: number;
};

type Parts = { rest: number; statusBar: number; cutout: number };

type PoseTable = {
  /** What each part needs of the top. */
  top: Parts;
  bottom: number;
  leading: number;
  trailing: number;
  /** The Duo's column of status bar and bar items. `top`'s parts add up here. */
  column: { right: number; width: number; bottom: number; top: Parts; room: number; bubbleTop: Parts } | null;
  /** The hole, in window points from the top and the trailing edge to its center (null: horizontally centered). */
  cutout: { y: number; fromRight: number | null; width: number; height: number } | null;
  /** Home indicator's room at the end of a scroll view. */
  contentBottom: number;
  /** A menu's room, top and bottom (the status bar is under it, not above: only the phone's follows `top`). */
  menu: { top: number | "safe"; bottom: number };
};

const PHONE: PoseTable = {
  top: { rest: 16, statusBar: 32, cutout: 62 },
  bottom: 34,
  leading: 0,
  trailing: 0,
  column: null,
  // Not visible in stills (iOS only draws it during an activity on this device, and the sim's frame around it isn't in the screenshot): 14 + 37 / 2 is the row's measured center, 32.5.
  cutout: { y: 14, fromRight: null, width: 126, height: 37 },
  contentBottom: 34,
  menu: { top: "safe", bottom: 34 },
};

const PAD: PoseTable = {
  top: { rest: 10, statusBar: 32, cutout: 0 },
  bottom: 20,
  leading: 0,
  trailing: 0,
  column: null,
  cutout: null,
  contentBottom: 34,
  menu: { top: 20, bottom: 20 },
};

const DUO_COLUMN = { right: 24, width: 48, bottom: 24, room: 84 };

const TABLE: Record<Pose, PoseTable> = {
  phone: PHONE,
  pad: PAD,
  // A window lies under the screen's status bar: it isn't in the window's top.
  padWindow: { ...PAD, top: { rest: 10, statusBar: 0, cutout: 0 }, bottom: 10 },
  duoOuter: {
    top: { rest: 24, statusBar: 0, cutout: 0 },
    bottom: 24,
    leading: 0,
    trailing: 0,
    column: { ...DUO_COLUMN, top: { rest: 24, statusBar: 100, cutout: 50 }, bubbleTop: { rest: 21, statusBar: 0, cutout: 61 } },
    // A black circle, measured as the sim shows it during a charging activity; Apple's HIG figure has it there too.
    cutout: { y: 29.33, fromRight: 48, width: 37, height: 37 },
    contentBottom: 34,
    menu: { top: 24, bottom: 24 },
  },
  duoInnerLandscape: {
    top: { rest: 24, statusBar: 0, cutout: 0 },
    bottom: 24,
    leading: 0,
    trailing: 0,
    column: { ...DUO_COLUMN, top: { rest: 24, statusBar: 100, cutout: 0 }, bubbleTop: { rest: 21, statusBar: 0, cutout: 0 } },
    cutout: null,
    contentBottom: 34,
    menu: { top: 20, bottom: 20 },
  },
  // The sim can't show this pose: its bars are horizontal, by Apple's HIG.
  duoInnerPortrait: { top: { rest: 24, statusBar: 0, cutout: 0 }, bottom: 24, leading: 0, trailing: 0, column: null, cutout: null, contentBottom: 34, menu: { top: 20, bottom: 20 } },
};

export const DEFAULT_SYSTEM_UI: SystemUI = { statusBar: true, cutout: "on" };

let current: SystemUI = DEFAULT_SYSTEM_UI;
const listeners = new Set<() => void>();

/** Changes the switches for everything on the page; a page holds one screen. `useSystemUI` re-renders on it. */
export function setSystemUI(ui: SystemUI) {
  if (ui.statusBar === current.statusBar && ui.cutout === current.cutout && ui.envTop === current.envTop) return;
  current = ui;
  for (const listener of listeners) listener();
}
export const getSystemUI = () => current;
export const subscribeSystemUI = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const has = (ui: SystemUI) => ({ statusBar: ui.statusBar, cutout: ui.cutout !== "off" });

function largest(parts: Parts, ui: SystemUI) {
  const on = has(ui);
  return Math.max(parts.rest, on.statusBar ? parts.statusBar : 0, on.cutout ? parts.cutout : 0);
}

function stacked(parts: Parts, ui: SystemUI) {
  const on = has(ui);
  return parts.rest + (on.statusBar ? parts.statusBar : 0) + (on.cutout ? parts.cutout : 0);
}

/** A real device's cutout may reach past the top this table has: everything at the top moves down with it. */
const envExcess = (table: PoseTable, ui: SystemUI) => Math.max(0, (ui.envTop ?? 0) - largest(table.top, ui));

/** How far a real device's top cutout moves everything down (the status bar too). */
export const cutoutShift = (pose: Pose, ui: SystemUI = current) => envExcess(TABLE[pose], ui);

export function safeInsets(pose: Pose, ui: SystemUI = current): Insets {
  const table = TABLE[pose];
  return { top: largest(table.top, ui) + envExcess(table, ui), bottom: table.bottom, leading: table.leading, trailing: table.trailing };
}

/** The column in the window, or null where bars are horizontal. `top`: where its bar items may start. */
export function safeColumn(pose: Pose, ui: SystemUI = current) {
  const { column } = TABLE[pose];
  if (!column) return null;
  return { right: column.right, width: column.width, bottom: column.bottom, top: stacked(column.top, ui) + envExcess(TABLE[pose], ui), room: column.room };
}

/** The hole's frame in a window `width` wide; null with none on this device, whether or not it's drawn. */
export function cutoutFrame(pose: Pose, width: number) {
  const { cutout } = TABLE[pose];
  if (!cutout) return null;
  const x = cutout.fromRight === null ? (width - cutout.width) / 2 : width - cutout.fromRight - cutout.width / 2;
  return { x, y: cutout.y, width: cutout.width, height: cutout.height };
}

export const contentBottom = (pose: Pose) => TABLE[pose].contentBottom;

/** A menu's room in the window. */
export function menuRoom(pose: Pose, ui: SystemUI = current) {
  const { menu } = TABLE[pose];
  return { top: menu.top === "safe" ? safeInsets(pose, ui).top : menu.top + envExcess(TABLE[pose], ui), bottom: menu.bottom };
}

/** How high a bubble may go on a column's screen: under the island on the outer one. */
export function bubbleTop(pose: Pose, ui: SystemUI = current) {
  const { column } = TABLE[pose];
  return column ? stacked(column.bubbleTop, ui) + envExcess(TABLE[pose], ui) : safeInsets(pose, ui).top;
}
