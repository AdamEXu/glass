/**
 * Layout, colours and press timing of SwiftUI's List and Form, measured on iOS 27.2 (GlassDemo -fixture list; tools/list; see the list-facts note).
 * A row is at least 52 tall, else its content + 15 above and below; a separator is 1 pt, the row's last.
 */

export type ListStyle = "automatic" | "insetGrouped" | "grouped" | "inset" | "plain" | "sidebar";
export type Idiom = "phone" | "pad" | "duo";
export type Scheme = "light" | "dark";

export const ROW_MIN = 52;
export const ROW_PAD = 15;
export const LINE = 20.67;
export const CORNER = 26;
/** Text from a Label's icon: icon's box 2 in, text 40 in; a separator lines up with the text. */
export const LABEL_TEXT = 40;
/** A bordered or glass Button's label is its padding in; the separator lines up with it. */
export const STYLED_TEXT = 12;

export const COLORS = {
  light: {
    label: "#000",
    secondary: "rgba(60, 60, 67, 0.6)",
    tertiary: "rgba(60, 60, 67, 0.3)",
    separator: "rgba(60, 60, 67, 0.12)",
    grouped: "rgb(242, 242, 247)",
    card: "rgb(255, 255, 255)",
    plain: "rgb(255, 255, 255)",
    highlight: "rgb(209, 209, 214)",
    accent: "rgb(0, 136, 255)",
    red: "rgb(255, 56, 60)",
    chevron: "rgba(60, 60, 67, 0.3)",
  },
  dark: {
    label: "#fff",
    secondary: "rgba(235, 235, 245, 0.6)",
    tertiary: "rgba(235, 235, 245, 0.3)",
    separator: "rgba(84, 84, 88, 0.5)",
    grouped: "rgb(0, 0, 0)",
    card: "rgb(28, 28, 30)",
    plain: "rgb(0, 0, 0)",
    highlight: "rgb(58, 58, 60)",
    accent: "rgb(0, 145, 255)",
    red: "rgb(255, 66, 69)",
    chevron: "rgba(235, 235, 245, 0.3)",
  },
} as const;

/** What a style does with its sections. */
export type StyleSpec = {
  /** From the window's edge to the rows' background (16 on iPhone, 20 elsewhere). */
  margin: number;
  /** From the rows' background to their text. */
  inset: number;
  /** Corners of a section's rows. */
  corner: number;
  /** The page behind the rows is the grouped background. */
  groupedPage: boolean;
  /** Rows have a background of their own on it. */
  card: boolean;
  /** Headers stay under the bar while their section scrolls. */
  sticky: boolean;
  /** A section's outer separators: `grouped` draws them full width at its top and bottom, `plain` inset under its last row, `inset` too if nothing follows it in the section. */
  edgeSeparators: "none" | "full" | "inset" | "insetNoFooter";
  /** Before a next section: with no footer + with no header (grouped kinds), or one gap whatever's there. */
  gapNoFooter: number;
  gapNoHeader: number;
  gapBetween: number;
  /** A footer is a row of its own, in the label's colour. */
  footerRow: boolean;
  /** A Button row's label keeps the primary colour. */
  plainButtons: boolean;
};

/** A card's margin: iPhone 16; iPad and the Duo (either screen) 20. A compact iPad window takes the iPhone's (by the size class; its numbers weren't read). */
export const cardMargin = (idiom: Idiom, width: number) => (idiom === "phone" || (idiom === "pad" && width < 668) ? 16 : 20);

export function styleSpec(style: ListStyle, margin = 16): StyleSpec {
  switch (style) {
    case "plain":
      return { margin: 0, inset: margin, corner: 0, groupedPage: false, card: false, sticky: true, edgeSeparators: "inset", gapNoFooter: 0, gapNoHeader: 0, gapBetween: 22, footerRow: true, plainButtons: true };
    case "grouped":
      return { margin: 0, inset: margin, corner: 0, groupedPage: true, card: true, sticky: false, edgeSeparators: "full", gapNoFooter: 17.67, gapNoHeader: 17.33, gapBetween: 0, footerRow: false, plainButtons: false };
    case "inset":
      return { margin: 0, inset: margin, corner: 0, groupedPage: false, card: false, sticky: true, edgeSeparators: "insetNoFooter", gapNoFooter: 0, gapNoHeader: 0, gapBetween: 22, footerRow: false, plainButtons: false };
    default:
      return { margin, inset: 20, corner: CORNER, groupedPage: true, card: true, sticky: false, edgeSeparators: "none", gapNoFooter: 17.67, gapNoHeader: 17.33, gapBetween: 0, footerRow: false, plainButtons: false };
  }
}

/** The background behind a list of this style: what a page's scroll edge effect fades to. */
export const listBackground = (style: ListStyle, scheme: Scheme) => (styleSpec(style).groupedPage ? COLORS[scheme].grouped : COLORS[scheme].plain);

/** A press shows after this long held still (the scroll view waits to see if it's a drag). A quick tap on a Button row shows nothing at all. */
export const PRESS_DELAY = 190;
/** Off where it was pressed by more than this along the scroll axis, the scroll view takes it: the press ends at once, no action (4 pt keeps it, 7 doesn't). */
export const SCROLL_SLOP = 5.5;

/** Highlight's alpha from the release, or the finger leaving the row (filmed, 0.82 -> 1 on 7 runs). */
export const RELEASE_FADE = [[0, 1], [45, 1], [50, 0.94], [67, 0.83], [83, 0.7], [100, 0.58], [117, 0.46], [133, 0.37], [150, 0.29], [167, 0.22], [184, 0.17], [201, 0.13], [217, 0.1], [250, 0.06], [300, 0.02], [370, 0]] as const;
/** A quick tap on a link: comes up during the push, from the release. */
export const PUSH_FADE_IN = [[0, 0], [90, 0.03], [123, 0.25], [140, 0.38], [157, 0.49], [174, 0.6], [190, 0.68], [207, 0.76], [224, 0.81], [240, 0.86], [257, 0.89], [274, 0.92], [290, 0.94], [307, 0.95], [323, 0.97], [357, 0.98], [407, 1]] as const;
/** Back: goes during the pop, from the release on the back button. */
export const POP_FADE = [[0, 1], [70, 1], [90, 0.69], [107, 0.35], [124, 0.17], [140, 0.09], [157, 0.05], [174, 0.03], [190, 0.02], [224, 0.01], [274, 0]] as const;

/** A critically damped settle: what's left of the way at t ms. */
export const settleLeft = (t: number, w: number, delay = 0) => {
  const u = (Math.max(0, t - delay) / 1000) * w;
  return (1 + u) * Math.exp(-u);
};
/** Rows moving for an insert, delete or reorder, and a row's fade with them (the same curve). */
export const ROW_MOVE = { w: 21, end: 520 };
/** Edit mode coming in or going: controls and content slide, late. */
export const EDIT_MOVE = { w: 20, delay: 84, end: 620 };
/** Off the leading edge of a row, the edit control starts this far out. */
export const EDIT_CONTROL = { x: 19.17, size: 25.67, travel: 33, text: 40, handleRight: 18.5, handleWidth: 27, chevronRight: 34.33 };

/** `.swipeActions`, measured (tools/list/track.py list-swipe). */
export const SWIPE = {
  /** Finger travel sideways before the row moves. */
  gate: 14,
  /** Letting go, the row opens to all its buttons if past this much of them or moving this fast (pt/ms). */
  openFraction: 0.5,
  flick: 0.35,
  /** Spring of an open and of a close (close sets off 50 ms late). */
  openW: 20,
  closeW: 13,
  closeDelay: 50,
  /** Past the buttons, drawn this far from the window's end. */
  trailing: 10.17,
  /** Between buttons, and row to button. */
  gap: 9.5,
  rowGap: 10,
  height: 44,
  radius: 16,
  padding: 12,
  /** A button grows on this spring when the row has gone past its center (overshoot 3.3%). */
  grow: { response: 0.36, dampingFraction: 0.78 },
  /** Dragged this far of the row's width, the first button takes the rest: letting go acts. */
  commit: 0.77,
  /** Armed: the row goes this far of its width at once (filmed: -333 at 370 wide... 349 from rest). */
  armed: 0.943,
  /** The row's color while swiped, faded in as it opens (0..1 over its own 300 ms). */
  row: { light: "rgb(229, 229, 234)", dark: "rgb(44, 44, 46)" },
  rowFade: 300,
  /** The row's corners while swiped. */
  corner: 26,
};
