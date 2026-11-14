"use client";

import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from "react";

/** SwiftUI `.menuOrder`: `automatic` puts the first item nearest the source, so a menu that opens upward lists in reverse. */
export type MenuOrder = "automatic" | "fixed" | "priority";

export type MenuNode =
  | { kind: "button"; title: ReactNode; text: string; subtitle?: ReactNode; icon?: ReactNode; role?: "destructive"; disabled?: boolean; action?: () => void; keepOpen?: boolean; checked?: boolean; checkable?: boolean; radio?: boolean }
  | { kind: "divider" }
  | { kind: "section"; title?: string; items: MenuNode[] }
  | { kind: "menu"; title: ReactNode; text: string; icon?: ReactNode; disabled?: boolean; items: MenuNode[]; order?: MenuOrder }
  | { kind: "group"; size: "small" | "medium"; items: MenuNode[] };

export type MenuButtonNode = Extract<MenuNode, { kind: "button" }>;
export type MenuSubmenuNode = Extract<MenuNode, { kind: "menu" }>;

type ItemBase = {
  /** The title. */
  children: ReactNode;
  /** Text for type-ahead and for an icon-only cell of a group, when `children` isn't a string. */
  textValue?: string;
  subtitle?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  /** Choosing it leaves the menu open. */
  keepOpen?: boolean;
};

export type MenuItemProps = ItemBase & {
  onSelect?: () => void;
  role?: "destructive";
};

export type MenuCheckboxItemProps = ItemBase & {
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
};

export type MenuSectionProps = { title?: string; children?: ReactNode };

export type SubmenuProps = {
  label: ReactNode;
  textValue?: string;
  icon?: ReactNode;
  disabled?: boolean;
  order?: MenuOrder;
  children?: ReactNode;
};

/** `small` is SwiftUI's `.controlGroupStyle(.compactMenu)` (icons, four across), `medium` its `.menu` (icon over title, three across). */
export type MenuGroupProps = { size?: "small" | "medium"; children?: ReactNode };

export type MenuRadioGroupProps = {
  value: string;
  onValueChange?: (value: string) => void;
  /** Shown as a section header. */
  title?: string;
  children?: ReactNode;
};

export type MenuRadioItemProps = Omit<ItemBase, "keepOpen"> & { value: string };

export function MenuItem(_props: MenuItemProps): null {
  return null;
}

export function MenuCheckboxItem(_props: MenuCheckboxItemProps): null {
  return null;
}

export function MenuSeparator(): null {
  return null;
}

export function MenuSection(_props: MenuSectionProps): null {
  return null;
}

export function Submenu(_props: SubmenuProps): null {
  return null;
}

export function MenuGroup(_props: MenuGroupProps): null {
  return null;
}

export function MenuRadioGroup(_props: MenuRadioGroupProps): null {
  return null;
}

export function MenuRadioItem(_props: MenuRadioItemProps): null {
  return null;
}

export const textOf = (node: ReactNode, given?: string): string => given ?? (typeof node === "string" || typeof node === "number" ? String(node) : "");

function radios(children: ReactNode, group: MenuRadioGroupProps): MenuNode[] {
  const out: MenuNode[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment) return void out.push(...radios((child.props as { children?: ReactNode }).children, group));
    if (child.type !== MenuRadioItem) return;
    const p = child.props as MenuRadioItemProps;
    out.push({ kind: "button", title: p.children, text: textOf(p.children, p.textValue), subtitle: p.subtitle, icon: p.icon, disabled: p.disabled, checkable: true, radio: true, checked: p.value === group.value, action: () => group.onValueChange?.(p.value) });
  });
  return out;
}

/** The items, as data: the JSX of `MenuItem`s, `MenuSection`s and the rest read into it. */
export function collect(children: ReactNode): MenuNode[] {
  const out: MenuNode[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const el = child as ReactElement<Record<string, unknown>>;
    const type = el.type;
    if (type === Fragment) return void out.push(...collect((el.props as { children?: ReactNode }).children));
    if (type === MenuItem) {
      const p = el.props as unknown as MenuItemProps;
      out.push({ kind: "button", title: p.children, text: textOf(p.children, p.textValue), subtitle: p.subtitle, icon: p.icon, role: p.role, disabled: p.disabled, keepOpen: p.keepOpen, action: p.onSelect });
    } else if (type === MenuCheckboxItem) {
      const p = el.props as unknown as MenuCheckboxItemProps;
      out.push({ kind: "button", title: p.children, text: textOf(p.children, p.textValue), subtitle: p.subtitle, icon: p.icon, disabled: p.disabled, keepOpen: p.keepOpen, checkable: true, checked: p.checked, action: () => p.onCheckedChange?.(!p.checked) });
    } else if (type === MenuSeparator) out.push({ kind: "divider" });
    else if (type === MenuSection) {
      const p = el.props as unknown as MenuSectionProps;
      out.push({ kind: "section", title: p.title, items: collect(p.children) });
    } else if (type === Submenu) {
      const p = el.props as unknown as SubmenuProps;
      out.push({ kind: "menu", title: p.label, text: textOf(p.label, p.textValue), icon: p.icon, disabled: p.disabled, order: p.order, items: collect(p.children) });
    } else if (type === MenuGroup) {
      const p = el.props as unknown as MenuGroupProps;
      out.push({ kind: "group", size: p.size ?? "medium", items: collect(p.children) });
    } else if (type === MenuRadioGroup) {
      const p = el.props as unknown as MenuRadioGroupProps;
      out.push({ kind: "section", title: p.title, items: radios(p.children, p) });
    }
  });
  return out;
}

export function hasSubmenu(nodes: MenuNode[]): boolean {
  return nodes.some((n) => n.kind === "menu" || (n.kind === "section" && hasSubmenu(n.items)));
}

export function hasCheck(nodes: MenuNode[]): boolean {
  return nodes.some((n) => (n.kind === "button" && !!n.checkable) || (n.kind === "section" && hasCheck(n.items)));
}

export function reversed(nodes: MenuNode[]): MenuNode[] {
  return [...nodes].reverse().map((n) => (n.kind === "section" ? { ...n, items: reversed(n.items) } : n));
}

export function submenusOf(nodes: MenuNode[]): MenuSubmenuNode[] {
  return nodes.flatMap((n) => (n.kind === "menu" ? [n] : n.kind === "section" ? submenusOf(n.items) : []));
}

/** The node a row's id points at: dot-separated indices, `GxK` for the K-th item past what group G shows. */
export function nodeOf(nodes: MenuNode[], id: string): MenuNode | null {
  const path = id.split(".");
  let list = nodes;
  let node: MenuNode | null = null;
  for (const part of path) {
    const x = part.indexOf("x");
    if (x > 0) {
      const g = list[Number(part.slice(0, x))];
      return g && g.kind === "group" ? (g.items[Number(part.slice(x + 1)) + groupFit(g.size)] ?? null) : null;
    }
    node = list[Number(part)] ?? null;
    if (!node) return null;
    list = "items" in node ? node.items : [];
  }
  return node;
}

/** A medium group holds three; a small one, four. The rest go on as rows under it. */
export const groupFit = (size: "small" | "medium") => (size === "medium" ? 3 : 4);
