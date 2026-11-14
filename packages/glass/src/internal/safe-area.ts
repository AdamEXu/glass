export type Idiom = "phone" | "pad";

export type SafeInsets = { top: number; bottom: number };

/**
 * The window's safe area as iOS 27.2 has it with its status bar and camera cutout: a phone's top is the cutout's (the
 * status bar sits beside it), an iPad's the status bar's. Presentations center in it and menus keep out of it.
 */
const SAFE: Record<Idiom, SafeInsets> = {
  phone: { top: 62, bottom: 34 },
  pad: { top: 32, bottom: 20 },
};

/** A menu's room: the phone's follows the safe area, an iPad's menu may go over its status bar. */
const MENU: Record<Idiom, SafeInsets> = {
  phone: SAFE.phone,
  pad: { top: 20, bottom: 20 },
};

export const safeInsets = (idiom: Idiom): SafeInsets => SAFE[idiom];

export const menuRoom = (idiom: Idiom): SafeInsets => MENU[idiom];
