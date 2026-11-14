"use client";

import { Fragment, type ReactNode } from "react";
import type { Scheme } from "../presentation/metrics";
import { INK, type Layout } from "./metrics";
import { groupFit, hasCheck, type MenuButtonNode, type MenuNode, type MenuSubmenuNode } from "./nodes";

const CHECK_PATH = "M1.2 7.1 4.9 11.2 12.1 1.2";
const CHEVRON_PATH = "M1.4 1.2 7.9 6.3 1.4 11.4";

function Check({ k = 1 }: { k?: number }) {
  return (
    <svg width={13.33 * k} height={12.33 * k} viewBox="0 0 13.33 12.33" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={CHECK_PATH} />
    </svg>
  );
}

export function Chevron() {
  return (
    <svg width={9.33} height={12.67} viewBox="0 0 9.33 12.67" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={CHEVRON_PATH} />
    </svg>
  );
}

export const SECONDARY: Record<Scheme, string> = { light: "rgba(60, 60, 67, 0.6)", dark: "rgba(235, 235, 245, 0.6)" };
const DESTRUCTIVE: Record<Scheme, string> = { light: "rgb(255, 56, 60)", dark: "rgb(255, 66, 69)" };
export const DISABLED: Record<Scheme, string> = { light: "rgba(60, 60, 67, 0.3)", dark: "rgba(235, 235, 245, 0.3)" };

function roleOf(node: MenuButtonNode | MenuSubmenuNode) {
  if (node.kind === "menu" || !node.checkable) return "menuitem";
  return node.radio ? "menuitemradio" : "menuitemcheckbox";
}

function Row({ node, scheme, indent, id, lineHeight, L }: { node: MenuButtonNode | MenuSubmenuNode; scheme: Scheme; indent: number; id: string; lineHeight: number; L: Layout }) {
  const hasIcon = node.icon != null;
  const textX = (hasIcon ? L.iconLabelX : L.textX) + indent;
  const destructive = node.kind === "button" && node.role === "destructive";
  const color = node.disabled ? DISABLED[scheme] : destructive ? DESTRUCTIVE[scheme] : INK[scheme].primary;
  const subtitle = node.kind === "button" ? node.subtitle : undefined;
  const checked = node.kind === "button" && node.checked;
  return (
    <button
      type="button"
      role={roleOf(node)}
      aria-checked={node.kind === "button" && node.checkable ? !!checked : undefined}
      aria-haspopup={node.kind === "menu" ? "menu" : undefined}
      aria-disabled={node.disabled || undefined}
      className="glass-menu-row"
      data-menu-row={id}
      data-title={node.text}
      tabIndex={-1}
      style={{ color, minHeight: L.rowHeight, padding: `${L.rowTextTop}px ${L.trailing}px ${subtitle && L.font === 15 ? 7.5 : L.rowTextTop}px ${textX}px` }}
    >
      {checked ? (
        <span className="glass-menu-row__check" style={{ left: L.checkX, top: "50%", marginTop: -6.17 }}>
          <Check k={L.font === 15 ? 0.92 : 1} />
        </span>
      ) : null}
      {hasIcon ? (
        <span className="glass-menu-row__icon" aria-hidden="true" style={{ left: L.iconX + indent - 2, width: 24, height: 24, top: "50%", marginTop: -12 }}>
          {node.icon}
        </span>
      ) : null}
      <span className="glass-menu-row__text">
        <span className="glass-menu-row__title" style={{ lineHeight: `${L.font === 15 ? 18.33 : lineHeight}px` }}>
          {node.title}
        </span>
        {subtitle ? (
          <span className="glass-menu-row__subtitle" style={{ color: SECONDARY[scheme], marginTop: L.subtitleGap }}>
            {subtitle}
          </span>
        ) : null}
      </span>
      {node.kind === "menu" ? (
        <span className="glass-menu-row__chevron" data-chevron="" style={{ right: L.chevronRight, top: "50%", marginTop: -6.33 }}>
          <Chevron />
        </span>
      ) : null}
    </button>
  );
}

function Group({ node, scheme, id, L }: { node: Extract<MenuNode, { kind: "group" }>; scheme: Scheme; id: string; L: Layout }) {
  const shown = node.items.slice(0, groupFit(node.size)).filter((n): n is MenuButtonNode => n.kind === "button");
  const h = L.groupHeight[node.size];
  return (
    <div className="glass-menu-group" role="group" style={{ height: h, margin: `0 ${L.groupInset}px` }}>
      {shown.map((item, i) => (
        <button
          key={i}
          type="button"
          role={item.checkable ? (item.radio ? "menuitemradio" : "menuitemcheckbox") : "menuitem"}
          aria-checked={item.checkable ? !!item.checked : undefined}
          className="glass-menu-group__item"
          data-menu-row={`${id}.${i}`}
          data-title={item.text}
          aria-label={item.text || undefined}
          aria-disabled={item.disabled || undefined}
          tabIndex={-1}
          style={{ color: item.disabled ? DISABLED[scheme] : INK[scheme].primary, height: h }}
        >
          {item.icon != null ? (
            <span className="glass-menu-group__icon" aria-hidden="true" style={{ top: L.groupIconTop[node.size] }}>
              {item.icon}
            </span>
          ) : null}
          {node.size === "medium" ? (
            <span className="glass-menu-group__label" aria-hidden={item.text ? true : undefined} style={{ top: item.icon != null ? L.groupLabelTop : (h - L.groupLine) / 2, fontSize: L.groupFont, lineHeight: `${L.groupLine}px` }}>
              {item.title}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

/** The rows as iOS lays them out: a divider or a section's boundary is a line 10 from each side; a first or last row is 10 from the panel. */
export function Rows({ nodes, scheme, L, lineHeight }: { nodes: MenuNode[]; scheme: Scheme; L: Layout; lineHeight: number }) {
  const indent = hasCheck(nodes) ? L.checkShift : 0;
  type Block = { key: string; el: ReactNode; kind: "row" | "header" | "group" };
  const blocks: (Block | "line")[] = [];
  const add = (list: MenuNode[], prefix: string) => {
    list.forEach((n, i) => {
      const id = `${prefix}${i}`;
      if (n.kind === "divider") blocks.push("line");
      else if (n.kind === "section") {
        blocks.push("line");
        if (n.title)
          blocks.push({
            key: `${id}h`,
            kind: "header",
            el: (
              <div className="glass-menu-header" role="presentation" style={{ height: L.headerRows, paddingTop: L.headerTextTop, paddingLeft: L.textX + indent, color: SECONDARY[scheme], fontSize: L.headerFont, lineHeight: `${L.headerLine}px` }}>
                {n.title}
              </div>
            ),
          });
        add(n.items, `${id}.`);
        blocks.push("line");
      } else if (n.kind === "group") {
        blocks.push({ key: id, kind: "group", el: <Group node={n} scheme={scheme} id={id} L={L} /> });
        n.items.slice(groupFit(n.size)).forEach((extra, k) => {
          if (extra.kind === "button") blocks.push({ key: `${id}x${k}`, kind: "row", el: <Row node={extra} scheme={scheme} indent={indent} id={`${id}x${k}`} lineHeight={lineHeight} L={L} /> });
        });
        blocks.push("line");
      } else blocks.push({ key: id, kind: "row", el: <Row node={n} scheme={scheme} indent={indent} id={id} lineHeight={lineHeight} L={L} /> });
    });
  };
  add(nodes, "");
  const tidy: (Block | "line")[] = [];
  for (const b of blocks) {
    if (b === "line" && (!tidy.length || tidy[tidy.length - 1] === "line")) continue;
    tidy.push(b);
  }
  while (tidy[tidy.length - 1] === "line") tidy.pop();
  const first = tidy[0];
  const last = tidy[tidy.length - 1];
  const topPad = first && first !== "line" && first.kind === "row" ? L.pad : 0;
  const endPad = last && last !== "line" && last.kind !== "header" ? L.pad : 0;
  return (
    <div className="glass-menu-rows" data-rows="" style={{ paddingTop: topPad, paddingBottom: endPad, fontSize: L.font }}>
      <div className="glass-menu-highlight" data-highlight="" style={{ left: L.highlightInset, right: L.highlightInset }} />
      {tidy.map((b, i) => {
        if (b !== "line") return <Fragment key={b.key}>{b.el}</Fragment>;
        const before = tidy[i - 1];
        const after = tidy[i + 1];
        // A group's own bottom is the line's top; a header's top is the line's bottom.
        const top = before !== "line" && before?.kind === "group" ? 0 : L.separatorGap;
        const bottom = after !== "line" && after?.kind === "header" ? 0 : L.separatorGap;
        return <div key={`l${i}`} className="glass-menu-separator" role="separator" style={{ background: INK[scheme].separator, marginTop: top, marginBottom: bottom, marginLeft: L.separatorInset, marginRight: L.separatorInset }} />;
      })}
    </div>
  );
}

/** Line height of text at `font` pt on this display's pixels. */
export const lineOf = (scale: number, font: number) => Math.ceil(font * 1.2109375 * scale - 1e-6) / scale;
