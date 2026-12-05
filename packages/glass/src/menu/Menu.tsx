"use client";

import { Children, type CSSProperties, Fragment, isValidElement, type ReactElement, type ReactNode, type RefObject, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { glassShadow } from "../container/motion";
import { GlassEffect } from "../GlassEffect";
import { useGlassSettings } from "../GlassProvider";
import { usePresentationEnvironment } from "../presentation/layer";
import { menuMaterial } from "./material";
import type { Frame, Idiom, Scheme } from "../presentation/metrics";
import { Button, type ButtonStyleName } from "../button/Button";
import { rehearse, touched, WARM } from "../engine/warmup";
import { safeOf, closeFrame, CLOSE_END, fadeFrame, FADE_END, HIGHLIGHT, INK, type Layout, layoutOf, LIFT, liftFrame, maxHeightOf, menuLean, morphRadii, panelWidth, type MorphFrame, OPEN_END, openFrame, type Placement, placeMenu, stackFor, SUB, TIMING } from "./metrics";
import { springProgress } from "../tabview/spring";
import { createLeaner, leanOf, leanTransform } from "../engine/lean";
import "./menu.css";

export type { Idiom };

/** What a menu holds, as data: the JSX below reads into this. */
export type MenuNode =
  | { kind: "button"; title: string; subtitle?: string; icon?: ReactNode; role?: "destructive" | "cancel"; disabled?: boolean; action?: () => void; keepOpen?: boolean; checked?: boolean; checkable?: boolean }
  | { kind: "divider" }
  | { kind: "section"; title?: string; items: MenuNode[] }
  | { kind: "menu"; title: string; icon?: ReactNode; disabled?: boolean; items: MenuNode[]; order?: MenuOrder }
  | { kind: "group"; size: "small" | "medium"; items: MenuNode[] };

/** SwiftUI `.menuOrder`. */
export type MenuOrder = "automatic" | "fixed" | "priority";

type ButtonProps = { title: string; subtitle?: string; icon?: ReactNode; role?: "destructive" | "cancel"; disabled?: boolean; action?: () => void; keepOpen?: boolean };

/** SwiftUI's `Button(role:)` in a menu. */
export function MenuButton(_props: ButtonProps) {
  return null;
}
/** SwiftUI's `Toggle` in a menu: a check when on. */
export function MenuToggle(_props: Omit<ButtonProps, "action" | "role"> & { isOn: boolean; onChange?: (on: boolean) => void }) {
  return null;
}
/** SwiftUI's `Divider()` in a menu. */
export function MenuDivider() {
  return null;
}
/** SwiftUI's `Section(title)` in a menu. */
export function MenuSection(_props: { title?: string; children?: ReactNode }) {
  return null;
}
/** SwiftUI's `Menu` inside a menu: a submenu. */
export function Submenu(_props: { title: string; icon?: ReactNode; disabled?: boolean; order?: MenuOrder; children?: ReactNode }) {
  return null;
}
/** SwiftUI's `ControlGroup` in a menu: `.compactMenu` is `small`, `.menu` is `medium`. */
export function MenuControlGroup(_props: { size?: "small" | "medium"; children?: ReactNode }) {
  return null;
}

function collect(children: ReactNode): MenuNode[] {
  const out: MenuNode[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const el = child as ReactElement<Record<string, unknown>>;
    const p = el.props as Record<string, never>;
    if (el.type === Fragment) out.push(...collect(p.children));
    else if (el.type === MenuButton) out.push({ kind: "button", ...(p as unknown as ButtonProps) });
    else if (el.type === MenuToggle) out.push({ kind: "button", ...(p as unknown as ButtonProps), checkable: true, checked: p.isOn, action: () => (p.onChange as unknown as ((on: boolean) => void) | undefined)?.(!p.isOn) });
    else if (el.type === MenuDivider) out.push({ kind: "divider" });
    else if (el.type === MenuSection) out.push({ kind: "section", title: p.title, items: collect(p.children) });
    else if (el.type === Submenu) out.push({ kind: "menu", title: p.title, icon: p.icon, disabled: p.disabled, order: p.order, items: collect(p.children) });
    else if (el.type === MenuControlGroup) out.push({ kind: "group", size: (p.size as unknown as "small" | "medium") ?? "medium", items: collect(p.children) });
  });
  return out;
}

function hasSubmenu(nodes: MenuNode[]): boolean {
  return nodes.some((n) => n.kind === "menu" || (n.kind === "section" && hasSubmenu(n.items)));
}

function hasCheck(nodes: MenuNode[]): boolean {
  return nodes.some((n) => (n.kind === "button" && !!n.checkable) || (n.kind === "section" && hasCheck(n.items)));
}

const CHECK_PATH = "M1.2 7.1 4.9 11.2 12.1 1.2";
const CHEVRON_PATH = "M1.4 1.2 7.9 6.3 1.4 11.4";

function Check({ k = 1 }: { k?: number }) {
  return (
    <svg width={13.33 * k} height={12.33 * k} viewBox="0 0 13.33 12.33" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={CHECK_PATH} />
    </svg>
  );
}
function Chevron() {
  return (
    <svg width={9.33} height={12.67} viewBox="0 0 9.33 12.67" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={CHEVRON_PATH} />
    </svg>
  );
}

type RowsProps = { nodes: MenuNode[]; scheme: Scheme; L: Layout; lineHeight: number };

const SECONDARY: Record<Scheme, string> = { light: "rgba(60, 60, 67, 0.6)", dark: "rgba(235, 235, 245, 0.6)" };
const DESTRUCTIVE: Record<Scheme, string> = { light: "rgb(255, 56, 60)", dark: "rgb(255, 66, 69)" };
const DISABLED: Record<Scheme, string> = { light: "rgba(60, 60, 67, 0.3)", dark: "rgba(235, 235, 245, 0.3)" };

function Row({ node, scheme, indent, id, lineHeight, L }: { node: Extract<MenuNode, { kind: "button" | "menu" }>; scheme: Scheme; indent: number; id: string; lineHeight: number; L: Layout }) {
  const hasIcon = node.icon != null;
  const textX = (hasIcon ? L.iconLabelX : L.textX) + indent;
  const destructive = node.kind === "button" && node.role === "destructive";
  const color = node.disabled ? DISABLED[scheme] : destructive ? DESTRUCTIVE[scheme] : INK[scheme].primary;
  const subtitle = node.kind === "button" ? node.subtitle : undefined;
  const checked = node.kind === "button" && node.checked;
  return (
    <button
      type="button"
      role={node.kind === "menu" ? "menuitem" : node.kind === "button" && node.checkable ? "menuitemcheckbox" : "menuitem"}
      aria-checked={node.kind === "button" && node.checkable ? !!checked : undefined}
      aria-haspopup={node.kind === "menu" ? "menu" : undefined}
      aria-disabled={node.disabled || undefined}
      className="menu-row"
      data-menu-row={id}
      data-title={node.title}
      tabIndex={-1}
      style={{ color, minHeight: L.rowHeight, padding: `${L.rowTextTop}px ${L.trailing}px ${subtitle && L.font === 15 ? 7.5 : L.rowTextTop}px ${textX}px` }}
    >
      {checked ? (
        <span className="menu-row__check" style={{ left: L.checkX, top: "50%", marginTop: -6.17 }}>
          <Check k={L.font === 15 ? 0.92 : 1} />
        </span>
      ) : null}
      {hasIcon ? (
        <span className="menu-row__icon" style={{ left: L.iconX + indent - 2, width: 24, height: 24, top: "50%", marginTop: -12 }}>
          {node.icon}
        </span>
      ) : null}
      <span className="menu-row__text">
        <span className="menu-row__title" style={{ lineHeight: `${L.font === 15 ? 18.33 : lineHeight}px` }}>
          {node.title}
        </span>
        {subtitle ? (
          <span className="menu-row__subtitle" style={{ color: SECONDARY[scheme], marginTop: L.subtitleGap }}>
            {subtitle}
          </span>
        ) : null}
      </span>
      {node.kind === "menu" ? (
        <span className="menu-row__chevron" data-chevron style={{ right: L.chevronRight, top: "50%", marginTop: -6.33 }}>
          <Chevron />
        </span>
      ) : null}
    </button>
  );
}

function Group({ node, scheme, id, L }: { node: Extract<MenuNode, { kind: "group" }>; scheme: Scheme; id: string; L: Layout }) {
  // Only what fits: a medium group holds three; a small one, four.
  const fit = node.size === "medium" ? 3 : 4;
  const shown = node.items.slice(0, fit).filter((n): n is Extract<MenuNode, { kind: "button" }> => n.kind === "button");
  const h = L.groupHeight[node.size];
  return (
    <div className="menu-group" role="group" style={{ height: h, margin: `0 ${L.groupInset}px` }}>
      {shown.map((item, i) => (
        <button key={i} type="button" role="menuitem" className="menu-group__item" data-menu-row={`${id}.${i}`} data-title={item.title} aria-label={item.title} aria-disabled={item.disabled || undefined} tabIndex={-1} style={{ color: item.disabled ? DISABLED[scheme] : INK[scheme].primary, height: h }}>
          {item.icon != null ? (
            <span className="menu-group__icon" style={{ top: L.groupIconTop[node.size] }}>
              {item.icon}
            </span>
          ) : null}
          {node.size === "medium" ? (
            <span className="menu-group__label" style={{ top: item.icon != null ? L.groupLabelTop : (h - L.groupLine) / 2, fontSize: L.groupFont, lineHeight: `${L.groupLine}px` }}>
              {item.title}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

/** The rows, as laid out on iOS: rows flow; a divider or a section's boundary is a line 10 from each; a first or last row is 10 from the panel. */
function Rows({ nodes, scheme, L, lineHeight }: RowsProps) {
  const check = hasCheck(nodes);
  const indent = check ? L.checkShift : 0;
  type Block = { key: string; el: ReactNode; kind: "row" | "header" | "group" };
  const blocks: (Block | "line")[] = [];
  const add = (list: MenuNode[], prefix: string, sectionBreak: boolean) => {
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
              <div className="menu-header" role="presentation" style={{ height: L.headerRows, paddingTop: L.headerTextTop, paddingLeft: L.textX + indent, color: SECONDARY[scheme], fontSize: L.headerFont, lineHeight: `${L.headerLine}px` }}>
                {n.title}
              </div>
            ),
          });
        add(n.items, `${id}.`, true);
        blocks.push("line");
      } else if (n.kind === "group") {
        blocks.push({ key: id, kind: "group", el: <Group node={n} scheme={scheme} id={id} L={L} /> });
        // What a group doesn't hold goes on as rows, under it with no line.
        const fit = n.size === "medium" ? 3 : 4;
        n.items.slice(fit).forEach((extra, k) => {
          if (extra.kind === "button") blocks.push({ key: `${id}x${k}`, kind: "row", el: <Row node={extra} scheme={scheme} indent={indent} id={`${id}x${k}`} lineHeight={lineHeight} L={L} /> });
        });
        blocks.push("line");
      } else blocks.push({ key: id, kind: "row", el: <Row node={n} scheme={scheme} indent={indent} id={id} lineHeight={lineHeight} L={L} /> });
    });
    void sectionBreak;
  };
  add(nodes, "", false);
  // Lines only between content, never two.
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
    <div className="menu-rows" data-rows style={{ paddingTop: topPad, paddingBottom: endPad, fontSize: L.font }}>
      <div className="menu-highlight" data-highlight style={{ left: L.highlightInset, right: L.highlightInset }} />
      {tidy.map((b, i) => {
        if (b !== "line") return <Fragment key={b.key}>{b.el}</Fragment>;
        const before = tidy[i - 1];
        const after = tidy[i + 1];
        // A group's own bottom is the line's top; a header's top is the line's bottom.
        const top = before !== "line" && before?.kind === "group" ? 0 : L.separatorGap;
        const bottom = after !== "line" && after?.kind === "header" ? 0 : L.separatorGap;
        return <div key={`l${i}`} className="menu-separator" role="separator" style={{ background: INK[scheme].separator, marginTop: top, marginBottom: bottom, marginLeft: L.separatorInset, marginRight: L.separatorInset }} />;
      })}
    </div>
  );
}

/** Line height of text at 17 pt on this display's pixels. */
const lineOf = (scale: number, font: number) => Math.ceil(font * 1.2109375 * scale - 1e-6) / scale;

/** The node a row's id points at. */
function nodeOf(nodes: MenuNode[], id: string): MenuNode | null {
  const path = id.split(".");
  let list = nodes;
  let node: MenuNode | null = null;
  for (const part of path) {
    const x = part.indexOf("x");
    if (x > 0) {
      const g = list[Number(part.slice(0, x))];
      return g && g.kind === "group" ? (g.items[Number(part.slice(0, x)) + Number(part.slice(x + 1))] ?? g.items[Number(part.slice(x + 1)) + (g.size === "medium" ? 3 : 4)]) : null;
    }
    node = list[Number(part)] ?? null;
    if (!node) return null;
    list = "items" in node ? node.items : [];
  }
  return node;
}

type Phase = "closed" | "rehearsing" | "opening" | "open" | "closing";
type WindowFrame = { x: number; y: number; width: number; height: number };

function useRowLookup(panel: RefObject<HTMLElement | null>) {
  return useCallback((clientX: number, clientY: number) => {
    const layer = panel.current?.parentElement;
    if (!layer) return null;
    // The top menu first: one open over another takes what it covers.
    for (const level of [...layer.querySelectorAll<HTMLElement>("[data-menu-level]")].reverse()) {
      const box = level.getBoundingClientRect();
      if (clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom) continue;
      for (const row of level.querySelectorAll<HTMLElement>("[data-menu-row]")) {
        const r = row.getBoundingClientRect();
        if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) return row;
      }
      return null;
    }
    return null;
  }, [panel]);
}

export type MenuProps = {
  /** The label: a title, or anything. SwiftUI `Menu("Options")`. */
  label?: ReactNode;
  /** The items, as JSX (`MenuButton`, `MenuSection`, ...) or data. */
  children?: ReactNode;
  items?: MenuNode[];
  /** SwiftUI `.buttonStyle` on the menu; `plain` draws only `label`. */
  buttonStyle?: ButtonStyleName | "none";
  tint?: string;
  icon?: Parameters<typeof Button>[0]["icon"];
  order?: MenuOrder;
  disabled?: boolean;
  /** Where the panel lines up with the source. */
  align?: "center" | "trailing";
  /** Draw your own source: it gets the handlers and the ref. */
  renderSource?: (props: SourceProps) => ReactNode;
  /** Open as soon as there's maps: stills. */
  defaultOpen?: boolean;
  "aria-label"?: string;
  className?: string;
  style?: CSSProperties;
};

export type SourceProps = { ref: (el: HTMLElement | null) => void; onPointerDown: (event: React.PointerEvent) => void; onKeyDown: (event: React.KeyboardEvent) => void; onClick: (event: React.MouseEvent) => void; "aria-haspopup": "menu"; "aria-expanded": boolean; "data-menu-source": true };

/** The menu's motion and touches: shared by `Menu`, `ContextMenu` and the pickers. */
function useMenuCore(nodes: MenuNode[], order: MenuOrder, align: "center" | "trailing") {
  const { scheme } = useGlassSettings();
  const env = usePresentationEnvironment();
  const [phase, setPhaseState] = useState<Phase>("closed");
  const phaseRef = useRef<Phase>("closed");
  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);
  const [placed, setPlaced] = useState<Placement | null>(null);
  const placedRef = useRef<Placement | null>(null);
  const measure = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState(0);
  const source = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const L = layoutOf(env.idiom);
  const line = lineOf(env.idiom === "pad" ? 2 : 3, L.font);
  const [ordered, setOrdered] = useState(nodes);
  useLayoutEffect(() => {
    const m = () => {
      const el = measure.current;
      if (!el) return;
      // (Unscaled: its source may be in something drawn scaled, as a text-edit menu's capsule is, coming in.)
      const box = el.getBoundingClientRect();
      const h = box.height * (box.width ? el.offsetWidth / box.width : 1);
      if (h) setNatural(Math.round(h * 100) / 100);
    };
    m();
    document.fonts?.ready.then(m);
  }, [nodes, line]);
  return { scheme, env, phase, phaseRef, setPhase, placed, setPlaced, placedRef, measure, natural, source, panel, line, L, ordered, setOrdered, order, align };
}

/**
 * SwiftUI `Menu`. A touch on the source swells it (a Button's press) and, whether it lifts or stays, opens the menu about 285 ms in: the source goes round and the
 * panel grows out of it. A finger still down can slide on to a row and lift there to choose it. Lifted, a tap on a row chooses; a tap outside, or a move starting outside, closes it.
 */
export function Menu({ label, children, items, buttonStyle = "glass", tint, icon, order = "automatic", disabled = false, align = "center", renderSource, defaultOpen = false, className, style, "aria-label": ariaLabel }: MenuProps) {
  const nodes = useMemo(() => items ?? collect(children), [items, children]);
  return (
    <MenuEngine nodes={nodes} order={order} align={align} defaultOpen={defaultOpen} disabled={disabled} ariaLabel={ariaLabel ?? (typeof label === "string" ? label : undefined)}>
      {(source) =>
        renderSource ? (
          renderSource(source)
        ) : buttonStyle === "none" ? (
          <span {...source} role="button" tabIndex={0} aria-label={ariaLabel} className={className} style={{ display: "inline-block", ...style }}>
            {label}
          </span>
        ) : (
          <span ref={source.ref} className={`menu-source${className ? ` ${className}` : ""}`} style={style} onPointerDown={source.onPointerDown} onKeyDown={source.onKeyDown} data-menu-source>
            <Button buttonStyle={buttonStyle === "plain" ? "plain" : buttonStyle} tint={tint} icon={icon} disabled={disabled} aria-haspopup="menu" aria-expanded={source["aria-expanded"]} onClick={source.onClick}>
              {label}
            </Button>
          </span>
        )
      }
    </MenuEngine>
  );
}

/**
 * A finger on the panel: white over it, k = .07 everywhere (past its edge too, as long as the finger stays down) + .135 gauss(r / 62) at the finger, the same k over black, red and gray
 * (film, tools/popstretch levels: 134 -> 157 at r 30, 150.7 at 80, 144 far; red's three channels agree). It follows the finger, in ~100 ms; after a lift it holds ~80 ms, then goes in ~330.
 * The ink takes .8 of it: one layer under, one over. Each is a floor and a spot that only moves.
 */
const GLOW = { floor: 0.07, peak: 0.135, sigma: 62, reach: 240 };
const glowUnder = (k: number) => 1 - (1 - k) / (1 - k * 0.8);
const glowAlpha = (r: number, layer: "under" | "over") => {
  const k = GLOW.floor + GLOW.peak * Math.exp(-(r * r) / (2 * GLOW.sigma * GLOW.sigma));
  return layer === "over" ? (k * 0.8 - GLOW.floor * 0.8) / (1 - GLOW.floor * 0.8) : (glowUnder(k) - glowUnder(GLOW.floor)) / (1 - glowUnder(GLOW.floor));
};
const glowFloor = (layer: "under" | "over") => `rgba(255, 255, 255, ${(layer === "over" ? GLOW.floor * 0.8 : glowUnder(GLOW.floor)).toFixed(4)})`;
const glowSpot = (layer: "under" | "over") => `radial-gradient(circle closest-side, ${[0, 20, 40, 60, 80, 100, 120, 150, 180, 210, 240].map((r) => `rgba(255, 255, 255, ${glowAlpha(r, layer).toFixed(4)}) ${((r / GLOW.reach) * 100).toFixed(1)}%`).join(", ")})`;

/** A rehearsal's walk through an open: half its frames in the ~200 ms the radius changes over, so no stack is stepped past. */
const rehearsalTime = (u: number, end: number) => (u < 0.2 ? (u / 0.2) * 80 : u < 0.8 ? 80 + ((u - 0.2) / 0.6) * 240 : 320 + ((u - 0.8) / 0.2) * (end - 320));

/** One of a morph's stacks shown, or not. */
const show = (el: HTMLElement, on: boolean, transform: string) => {
  if ((el.dataset.shown === "true") !== on) el.dataset.shown = String(on);
  if (on) el.style.transform = transform;
};

type EngineProps = { nodes: MenuNode[]; order: MenuOrder; align: "center" | "trailing"; defaultOpen: boolean; disabled: boolean; ariaLabel?: string; mode?: "morph" | "lift"; preview?: ReactNode; picker?: boolean; children: (source: SourceProps) => ReactNode } & EngineOptions;

/** For a menu that grows out of something larger than its source (a text-edit menu's capsule, from its chevron). */
export type EngineOptions = {
  /** What it's placed against and grows from. */
  anchor?: RefObject<HTMLElement | null>;
  /** Touch-down to set-off (ms). */
  openAfter?: number;
  /** It has set off: the anchor's to go. */
  onMorph?: () => void;
  /** Focus stays where it is (a text field's, with its selection). */
  keepFocus?: boolean;
  /** Goes by fading where it is, not back into its source. */
  fadeOut?: boolean;
};

function reversed(nodes: MenuNode[]): MenuNode[] {
  return [...nodes].reverse().map((n) => (n.kind === "section" ? { ...n, items: reversed(n.items) } : n));
}

function MenuEngine({ nodes, order, align, defaultOpen, disabled, ariaLabel, mode = "morph", preview, picker = false, anchor: anchorRef, openAfter, onMorph, keepFocus = false, fadeOut = false, children }: EngineProps) {
  const core = useMenuCore(nodes, order, align);
  const { scheme, env, phase, phaseRef, setPhase, placed, setPlaced, placedRef, measure, natural, source, panel, line, L } = core;
  // (iPad: a submenu's chevron takes a column.)
  const panelW = panelWidth(L, hasSubmenu(nodes));
  const win = env.window as WindowFrame | null;
  const rehearsalId = useId();

  const [flip, setFlip] = useState(false);
  const shown = useMemo(() => (flip && order !== "fixed" ? reversed(nodes) : nodes), [flip, nodes, order]);
  const round = useRef<HTMLDivElement>(null);
  const rest = useRef<HTMLDivElement>(null);
  /** The stacks a morph goes through, largest radius first, by `radii`. */
  const morph = useRef<(HTMLDivElement | null)[]>([]);
  const shadow = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const glow = useRef<HTMLDivElement>(null);
  const glowOver = useRef<HTMLDivElement>(null);
  const dim = useRef<HTMLDivElement>(null);
  const previewBox = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const lifted = useRef({ scale: 1, frame: 0 });
  const [levels, setLevels] = useState<{ node: Extract<MenuNode, { kind: "menu" }>; top: number; left: number; height: number }[]>([]);
  const levelsRef = useRef(levels);
  levelsRef.current = levels;
  const press = useRef({ down: false, pointer: -1, startedAt: 0, startX: 0, startY: 0, level: 0, timer: 0, moved: false, onPanel: false, canAct: false, lit: false, highlightTimer: 0, outside: false, at: { x: 0, y: 0 } });
  const highlight = useRef({ row: null as HTMLElement | null, y: 0, target: 0, shown: false, frame: 0 });
  const rowAt = useRowLookup(panel);
  const dwell = useRef(0);

  const height = natural ? Math.min(natural, maxHeightOf(env.idiom, win?.height ?? 874)) : 0;
  const radii = useMemo(() => [...morphRadii(panelW, height, L.radius), L.radius], [panelW, height, L.radius]);

  /** The source in the window. */
  const sourceFrame = useCallback((): Frame => {
    const anchored = anchorRef?.current?.getBoundingClientRect();
    if (anchored) {
      const frame = { x: anchored.x - (win?.x ?? 0), y: anchored.y - (win?.y ?? 0), width: anchored.width, height: anchored.height };
      morphFrom.current = frame;
      return frame;
    }
    const box = source.current?.getBoundingClientRect();
    const glass = source.current?.querySelector(".glass-effect")?.getBoundingClientRect() ?? box;
    const capsule = source.current?.closest(".glass-effect--member")?.getBoundingClientRect();
    if (capsule && win) {
      // Placed by its own slot; set off from the whole capsule, as the sim does.
      morphFrom.current = { x: capsule.x - win.x, y: capsule.y - win.y, width: capsule.width, height: capsule.height };
    }
    if (!glass) return { x: 0, y: 0, width: 0, height: 0 };
    return { x: glass.x - (win?.x ?? 0), y: glass.y - (win?.y ?? 0), width: glass.width, height: glass.height };
  }, [source, win]);

  const morphFrom = useRef<Frame | null>(null);
  /** Its resting box: what a press does to it isn't where it is. */
  const restFrame = useRef<Frame | null>(null);

  const drawFrame = useCallback((f: MorphFrame) => {
    const pl = placedRef.current;
    if (!pl) return;
    const sx = f.width / pl.width;
    const sy = f.height / pl.height;
    const tx = f.cx - (pl.x + pl.width / 2);
    const ty = f.cy - (pl.y + pl.height / 2);
    const transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    const radius = f.radius ?? L.radius;
    const placedRadii = pl.width === panelW && pl.height === height ? radii : [...morphRadii(pl.width, pl.height, L.radius), L.radius];
    const at = f.round ? -1 : stackFor(radius, sx, sy, placedRadii);
    const stacks = morph.current;
    const side = Math.min(pl.width, pl.height);
    round.current && show(round.current, at === -1, `translate(${(tx + (pl.width - side) / 2).toFixed(2)}px, ${(ty + (pl.height - side) / 2).toFixed(2)}px) scale(${(f.width / side).toFixed(4)}, ${(f.height / side).toFixed(4)})`);
    for (let i = 0; i < placedRadii.length - 1; i += 1) {
      const el = stacks[i];
      if (el) show(el, i === at, transform);
    }
    if (rest.current) show(rest.current, at === placedRadii.length - 1, transform);
    if (f.glassAlpha !== undefined) panel.current?.style.setProperty("--glass-alpha", f.glassAlpha.toFixed(3));
    if (shadow.current) {
      shadow.current.style.transform = transform;
      shadow.current.style.opacity = (f.glassAlpha ?? Math.min(1, Math.max(0, (f.height - 50) / 40))).toFixed(3);
      shadow.current.style.borderRadius = `${at === -1 ? side / 2 : placedRadii[at]}px`;
    }
    const c = content.current;
    if (c) {
      c.style.transform = `translate(${tx.toFixed(2)}px, ${(ty + (f.contentY ?? 0)).toFixed(2)}px) scale(${f.content.toFixed(4)})`;
      c.style.opacity = f.alpha.toFixed(3);
      c.style.filter = f.blur > 0.05 ? `blur(${f.blur.toFixed(2)}px)` : "";
      // The shape clips them, in their own scale.
      const cw = f.width / f.content;
      const ch = f.height / f.content;
      const r = Math.min(radius / f.content, Math.min(cw, ch) / 2).toFixed(1);
      const ix = ((pl.width - cw) / 2).toFixed(1);
      const iy = ((pl.height - ch) / 2 - (f.contentY ?? 0) / f.content).toFixed(1);
      const ib = ((pl.height - ch) / 2 + (f.contentY ?? 0) / f.content).toFixed(1);
      c.style.clipPath = `inset(${iy}px ${ix}px ${ib}px ${ix}px round ${r}px)`;
    }
  }, [placedRef, radii, panelW, height, L.radius]);

  const settleRest = useCallback(() => {
    [round.current, ...morph.current].forEach((el) => {
      if (el) el.dataset.shown = "false";
    });
    if (rest.current) {
      rest.current.dataset.shown = "true";
      rest.current.style.transform = "";
    }
    if (shadow.current) {
      shadow.current.style.transform = "";
      shadow.current.style.opacity = "";
      shadow.current.style.borderRadius = `${L.radius}px`;
    }
    if (content.current) {
      content.current.style.transform = "";
      content.current.style.opacity = "";
      content.current.style.filter = "";
      content.current.style.clipPath = "";
    }
    panel.current?.style.removeProperty("--glass-alpha");
  }, [panel]);

  const setSourceHidden = useCallback((hidden: boolean, labelAlpha = hidden ? 0 : 1, blur = 0) => {
    const s = source.current;
    if (!s) return;
    if (s.dataset.hidden !== String(hidden)) s.dataset.hidden = String(hidden);
    // In a bar its whole capsule is the source, its glass in the bar's shared stacks: a hole there, cut on each layer (around them it would be a backdrop root).
    const member = s.closest<HTMLElement>(".glass-effect--member");
    const stacks = member?.closest<HTMLElement>(".glass-container");
    if (member && stacks) {
      const was = member.dataset.menuHidden === "true";
      if (hidden !== was) {
        member.dataset.menuHidden = String(hidden);
        const m = member.getBoundingClientRect();
        for (const layer of stacks.querySelectorAll<HTMLElement>(".glass-effect__layer")) {
          if (!hidden) {
            layer.style.clipPath = "";
            continue;
          }
          const b = layer.getBoundingClientRect();
          const x = m.left - b.left - 8;
          const y = m.top - b.top - 8;
          layer.style.clipPath = `path(evenodd, "M0 0H${b.width}V${b.height}H0Z M${x} ${y}H${x + m.width + 16}V${y + m.height + 16}H${x}Z")`;
        }
      }
      const ink = member.querySelector<HTMLElement>(".glass-effect__content");
      if (ink) {
        ink.style.opacity = labelAlpha >= 1 ? "" : labelAlpha.toFixed(3);
        ink.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "";
      }
      return;
    }
    // (A source with no glass, a row's plain label, is its own label.)
    const label = s.querySelector<HTMLElement>(".glass-effect__content") ?? (s.querySelector(".glass-effect") ? null : s);
    if (label) {
      label.style.opacity = labelAlpha >= 1 ? "" : labelAlpha.toFixed(3);
      label.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "";
    }
  }, [source]);

  const stop = () => cancelAnimationFrame(raf.current);

  /** A context menu's source, at `scale` about its center, its hole in the dim with it. */
  const setLift = useCallback((scale: number) => {
    const el = source.current;
    if (!el) return;
    lifted.current.scale = scale;
    el.style.transform = scale === 1 ? "" : `scale(${scale.toFixed(4)})`;
    // Lifted, it casts a soft shadow.
    const card = (el.firstElementChild ?? el) as HTMLElement;
    const k = Math.max(0, (scale - LIFT.creep) / (LIFT.full - LIFT.creep));
    card.style.boxShadow = k > 0 ? `0 8px 30px rgba(0, 0, 0, ${(0.22 * k).toFixed(3)})` : "";
    const d = dim.current;
    if (d && restFrame.current && win && !preview) {
      const f = restFrame.current;
      const w = f.width * scale;
      const h = f.height * scale;
      const x = f.x + (f.width - w) / 2;
      const y = f.y + (f.height - h) / 2;
      const r = Math.min(h / 2, (Number.parseFloat(getComputedStyle(el.firstElementChild ?? el).borderRadius) || 16) * scale);
      d.style.clipPath = `path(evenodd, "M0 0H${win.width}V${win.height}H0Z M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z")`;
    }
  }, [source, win, preview]);
  const liftAnimate = useCallback((from: number, to: number, spring: { response: number; damping: number }, duration?: number) => {
    cancelAnimationFrame(lifted.current.frame);
    const t0 = performance.now();
    const step = () => {
      const t = performance.now() - t0;
      if (duration) {
        const u = Math.min(1, t / duration);
        setLift(from + (to - from) * (u * u * (3 - 2 * u)));
        if (u < 1) lifted.current.frame = requestAnimationFrame(step);
        return;
      }
      const p = springProgress(t, spring.response, spring.damping);
      setLift(from + (to - from) * p);
      if (t < 700) lifted.current.frame = requestAnimationFrame(step);
      else setLift(to);
    };
    step();
  }, [setLift]);

  const beginOpen = useCallback(() => {
    if ((phaseRef.current !== "closed" && phaseRef.current !== "rehearsing") || !win || !height || disabled) return;
    touched();
    const s = sourceFrame();
    const p = press.current;
    // (Held, it's laid out against what the press has grown: nothing, for a source with no glass, like a list row's label.)
    const level = anchorRef || (p.down && source.current?.querySelector(".glass-effect")) ? 1 : 0;
    const anchor = restFrame.current ?? s;
    // (The tab bar of the page it's on, if it's in one at the bottom.)
    const bar = source.current?.closest(".tab-view")?.querySelector(".tab-bar")?.getBoundingClientRect();
    const barTop = bar && bar.height && bar.top - win.y > win.height / 2 ? bar.top - win.y : undefined;
    let pl = placeMenu(env.idiom, win, anchor, height, mode === "lift" ? 0 : level, align, panelW, barTop);
    // A picker on iPad: up from the source's bottom.
    // On an iPad it opens up from where it is when that's low on the screen (real tab, iPad and Duo: a picker high up opens down, one at the middle up; a menu at the middle down, one low up).
    const low = (anchor.y + anchor.height / 2) / win.height;
    if ((env.idiom === "pad" ? low >= (picker ? 0.45 : 0.7) : env.idiom !== "phone" && !picker && low >= 0.7) && anchor.y + anchor.height + 1.5 - height >= safeOf(env.idiom).top) pl = { ...pl, y: anchor.y + anchor.height + (picker ? 1.5 : 0) - height, dir: -1, keepOrder: !picker };
    if (mode === "lift") {
      const shown = preview ? { width: 240, height: 160 } : { width: anchor.width * LIFT.full, height: anchor.height * LIFT.full };
      const bottom = anchor.y + anchor.height / 2 + shown.height / 2;
      const y = bottom + LIFT.gap;
      const maxBottom = win.height - safeOf(env.idiom).bottom;
      const above = anchor.y + anchor.height / 2 - shown.height / 2 - (env.idiom === "pad" ? 20 : LIFT.gap) - height;
      // On iPad it goes above, room permitting.
      pl = (env.idiom === "pad" && above >= safeOf(env.idiom).top) || y + height > maxBottom ? { ...pl, y: above, dir: -1 } : { ...pl, y, dir: 1 };
      restFrame.current = anchor;
    }
    setFlip(pl.dir < 0 && !pl.keepOrder && order !== "fixed");
    placedRef.current = pl;
    if (content.current) content.current.style.opacity = "0";
    if (shadow.current) shadow.current.style.opacity = "0";
    setPlaced(pl);
    if (panel.current) {
      panel.current.style.display = "";
      panel.current.style.left = `${pl.x}px`;
      panel.current.style.top = `${pl.y}px`;
    }
    setPhase("opening");
  }, [phaseRef, win, height, disabled, sourceFrame, env.idiom, align, placedRef, setPlaced, setPhase, order, mode, preview]);

  // Opening: runs once the panel is mounted and its glass ready.
  useLayoutEffect(() => {
    if (phase !== "opening") return;
    const pl = placedRef.current!;
    let live = true;
    let handle = 0;
    const start = () => {
      if (!live) return;
      const ready = [round.current, rest.current, ...morph.current].every((el) => el?.querySelector<HTMLElement>(".glass-effect")?.dataset.ready === "true");
      if (!ready) {
        handle = window.setTimeout(start, 8);
        return;
      }
      if (mode === "lift") {
        const t0 = performance.now();
        liftAnimate(lifted.current.scale, LIFT.full, LIFT.spring);
        const tick = () => {
          if (!live) return;
          const t = performance.now() - t0;
          if (dim.current) dim.current.style.opacity = String(Math.min(1, springProgress(t, LIFT.spring.response, LIFT.spring.damping)));
          if (previewBox.current) {
            const k = 0.72 + 0.28 * springProgress(t, LIFT.spring.response, LIFT.spring.damping);
            previewBox.current.style.transform = `scale(${k.toFixed(4)})`;
            previewBox.current.style.opacity = String(Math.min(1, t / 80));
          }
          if (t >= OPEN_END) {
            settleRest();
            setPhase("open");
            return;
          }
          drawFrame(liftFrame(t, pl, false));
          raf.current = requestAnimationFrame(tick);
        };
        tick();
        return;
      }
      const s0 = sourceFrame();
      const s = morphFrom.current ?? s0;
      const from = { cx: s0.x + s0.width / 2, cy: s0.y + s0.height / 2, width: s.width, height: s.height };
      const t0 = performance.now();
      setSourceHidden(true, 1);
      onMorph?.();
      (window as unknown as { __menuOpen?: number[] }).__menuOpen?.push(t0);
      const tick = () => {
        if (!live) return;
        const t = performance.now() - t0;
        if (t >= OPEN_END) {
          settleRest();
          setPhase("open");
          return;
        }
        const f = openFrame(t, from, pl, L.radius);
        drawFrame(f);
        setSourceHidden(true, f.labelAlpha, f.labelBlur);
        raf.current = requestAnimationFrame(tick);
      };
      tick();
    };
    start();
    return () => {
      live = false;
      clearTimeout(handle);
      stop();
    };
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const rehearsals = useRef<(() => void)[]>([]);
  const unmounted = useRef(false);
  useEffect(() => {
    const queued = rehearsals.current;
    unmounted.current = false;
    return () => {
      unmounted.current = true;
      for (const cancel of queued.splice(0)) cancel();
    };
  }, []);
  // What a first open draws, drawn unseen once the page is idle: the first draw of each stack waits on its maps and Metal's pipelines.
  useEffect(() => {
    if (!height || !win) return;
    // Where it would really open, if that's known: an open's curves and what's under it depend on it.
    const real = source.current?.getBoundingClientRect();
    const bar = source.current?.closest(".tab-view")?.querySelector(".tab-bar")?.getBoundingClientRect();
    const barTop = bar && bar.height && bar.top - win.y > win.height / 2 ? bar.top - win.y : undefined;
    const pl = placeMenu(env.idiom, win, real?.width ? { x: real.x - win.x, y: Math.min(real.y - win.y, win.height - real.height - 1), width: real.width, height: real.height } : { x: win.width / 2 - 34, y: win.height / 2 - 17, width: 69, height: 35 }, height, 0, align, panelW, barTop);
    rehearsals.current.push(rehearse({
      // (Each mount's own: the first draw of a new filter waits on its maps, whatever was drawn before.)
      key: `menu-${rehearsalId}-${scheme}-${height}-${env.idiom}`,
      near: source.current,
      frames: 120,
      build: () => document.createElement("div"),
      frame: (u, opaque) => {
        if (phaseRef.current === "closed") setPhase("rehearsing");
        if (phaseRef.current !== "rehearsing") return;
        placedRef.current = pl;
        const layer = panel.current?.parentElement;
        const el = panel.current;
        if (!layer || !el) return;
        el.style.left = `${pl.x}px`;
        el.style.top = `${pl.y}px`;
        layer.style.setProperty("--glass-alpha", opaque ? "1" : WARM.alpha.toString());
        // Opaque only through one device pixel at the middle.
        const px = 1 / (window.devicePixelRatio || 1);
        const mx = pl.x + pl.width / 2;
        const my = pl.y + pl.height / 2;
        layer.style.clipPath = opaque ? `inset(${my}px ${win.width - mx - px}px ${win.height - my - px}px ${mx}px)` : "";
        // Each of its stacks at the size it's drawn: the times of both motions, most of them where the radius is moving.
        const mid = { cx: win.width / 2, cy: win.height / 2, width: 69, height: 35 };
        const at = u < 0.6 ? rehearsalTime(u / 0.6, OPEN_END) : ((u - 0.6) / 0.2) * CLOSE_END;
        const f = u >= 0.8 ? null : mode === "lift" ? liftFrame(at, pl, u >= 0.6) : u < 0.6 ? openFrame(at, mid, pl, L.radius) : closeFrame(at, mid, pl, L.radius);
        // (Its alpha is the rehearsal's: a frame's own would bring the panel up over the page.)
        if (f) drawFrame({ ...f, glassAlpha: undefined });
        else settleRest();
        if (content.current) content.current.style.opacity = opaque ? String(f?.alpha ?? 1) : WARM.alpha.toString();
        // (The shadow isn't a glass layer: faint too, or it hangs over the page as a ghost of the panel.)
        if (shadow.current && !opaque) shadow.current.style.opacity = WARM.alpha.toString();
        // What a press brings: the source's pressed glass; on the panel, the glow, a row's highlight and the shrink.
        source.current?.querySelector(".glass-effect")?.toggleAttribute("data-rehearse-press", true);
        if (!f) {
          pressPanel(true, { clientX: pl.x + 40, clientY: pl.y + 40 });
          el.style.transform = "scale(1.01, 0.99)";
          const first = el.querySelector<HTMLElement>("[data-menu-row]");
          if (first) paintHighlight(first, true);
        }
      },
      done: () => {
        // Gone first, in this frame: clearing what kept it unseen and then waiting on React flashed the whole menu in the middle of the page.
        if (phaseRef.current === "rehearsing" && !unmounted.current) flushSync(() => setPhase("closed"));
        const layer = panel.current?.parentElement;
        if (layer) {
          layer.style.removeProperty("--glass-alpha");
          layer.style.clipPath = "";
        }
        source.current?.querySelector(".glass-effect")?.removeAttribute("data-rehearse-press");
        pressPanel(false);
        paintRef.current(null, true);
        if (panel.current) {
          panel.current.style.transition = "";
          panel.current.style.transform = "";
        }
        settleRest();
        if (rest.current) rest.current.dataset.shown = "false";
        if (shadow.current) shadow.current.style.opacity = "";
      },
    }));
  }, [height, win, scheme, env.idiom]); // eslint-disable-line react-hooks/exhaustive-deps

  const beginClose = useCallback((after: number) => {
    if (phaseRef.current !== "open" && phaseRef.current !== "opening") return;
    stop();
    // From wherever an open had got to: the glass is the rest stack's from here.
    setPhase("closing");
    closeDelay.current = after;
  }, [phaseRef, setPhase]);
  const closeDelay = useRef(0);

  useLayoutEffect(() => {
    if (phase !== "closing") return;
    const pl = placedRef.current!;
    const anchor = restFrame.current ?? sourceFrame();
    let live = true;
    const timer = window.setTimeout(() => {
      const to = { cx: anchor.x + anchor.width / 2, cy: anchor.y + anchor.height / 2, width: anchor.width, height: anchor.height };
      const t0 = performance.now();
      setLevels([]);
      if (mode === "lift") {
        liftAnimate(lifted.current.scale, 1, LIFT.back);
        const tick = () => {
          if (!live) return;
          const t = performance.now() - t0;
          const p = springProgress(t, LIFT.back.response, LIFT.back.damping);
          if (dim.current) dim.current.style.opacity = String(Math.max(0, 1 - p));
          if (previewBox.current) {
            previewBox.current.style.transform = `scale(${(1 - 0.28 * p).toFixed(4)})`;
            previewBox.current.style.opacity = String(Math.max(0, 1 - p));
          }
          if (t >= CLOSE_END) {
            if (panel.current) panel.current.style.display = "none";
            settleRest();
            if (rest.current) rest.current.dataset.shown = "false";
            setPhase("closed");
            return;
          }
          drawFrame(liftFrame(t, pl, true));
          raf.current = requestAnimationFrame(tick);
        };
        tick();
        return;
      }
      const end = fadeOut ? FADE_END : CLOSE_END;
      const tick = () => {
        if (!live) return;
        const t = performance.now() - t0;
        const f = fadeOut ? fadeFrame(t, pl) : closeFrame(t, to, pl, L.radius);
        // The label comes back through the shape.
        setSourceHidden(true, f.labelAlpha, f.labelBlur);
        if (t >= end) {
          setSourceHidden(false);
          // (Hidden in this frame: React takes the panel down in the next.)
          if (panel.current) panel.current.style.display = "none";
          settleRest();
          if (rest.current) rest.current.dataset.shown = "false";
          setPhase("closed");
          return;
        }
        drawFrame(f);
        raf.current = requestAnimationFrame(tick);
      };
      tick();
    }, closeDelay.current);
    return () => {
      live = false;
      clearTimeout(timer);
      stop();
    };
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const paintRef = useRef<(row: HTMLElement | null, instant?: boolean) => void>(() => {});
  const pushLevel = useCallback((row: HTMLElement, node: Extract<MenuNode, { kind: "menu" }>) => {
    const host = row.closest<HTMLElement>("[data-menu-level]");
    const pl = placedRef.current;
    const layer = panel.current?.parentElement;
    if (!host || !pl || !layer) return;
    const r = row.getBoundingClientRect();
    const box = layer.getBoundingClientRect();
    void host;
    if (env.idiom === "pad") {
      paintRef.current(row, true);
      // Beside its parent, a little over it; on the other side if there's no room.
      const right = host.getBoundingClientRect().right - box.left - SUB.padOverlap;
      setLevels((list) => [...list, { node, top: r.top - box.top + SUB.padTop, left: right + L.width <= box.width - 8 ? right : host.getBoundingClientRect().left - box.left - L.width + SUB.padOverlap, height: 0 }]);
      return;
    }
    const top = r.top - box.top + SUB.top;
    setLevels((list) => [...list, { node, top, left: pl.x, height: 0 }]);
  }, [placedRef, panel, env.idiom, L]);
  const popLevel = useCallback(() => {
    paintRef.current(null);
    setLevels((list) => list.slice(0, -1));
  }, []);

  const actOn = useCallback((row: HTMLElement) => {
    const id = row.dataset.menuRow!;
    const level = Number(row.closest<HTMLElement>("[data-menu-level]")?.dataset.menuLevel ?? 0);
    // A row of a menu with one open over it: only closes that.
    if (level < levelsRef.current.length) {
      paintRef.current(null);
      return void setLevels((list) => list.slice(0, level));
    }
    if (id === "header") return popLevel();
    const list = level === 0 ? shown : levelsRef.current[level - 1].node.items;
    const node = nodeOf(list, id);
    if (!node || !("kind" in node) || node.kind === "divider" || node.kind === "section" || node.kind === "group") return;
    if (node.disabled) return;
    if (node.kind === "menu") return pushLevel(row, node);
    node.action?.();
    if (!node.keepOpen) beginClose(TIMING.closeRow);
  }, [shown, beginClose, pushLevel, popLevel]);

  // The highlight: a capsule that slides between rows.
  const paintHighlight = useCallback((row: HTMLElement | null, instant = false) => {
    const level = (row ?? highlight.current.row)?.closest<HTMLElement>("[data-menu-level]") ?? panel.current;
    const box = level?.querySelector<HTMLElement>("[data-highlight]");
    if (!box) return;
    const h = highlight.current;
    if (row && h.row && h.row.closest("[data-menu-level]") !== row.closest("[data-menu-level]")) {
      const old = h.row.closest<HTMLElement>("[data-menu-level]")?.querySelector<HTMLElement>("[data-highlight]");
      if (old) old.style.opacity = "0";
      h.shown = false;
    }
    const sameRow = h.row === row;
    h.row = row;
    if (!row) {
      box.style.transition = `opacity ${TIMING.highlightFade}ms`;
      box.style.opacity = "0";
      h.shown = false;
      cancelAnimationFrame(h.frame);
      return;
    }
    const rows = box.parentElement!.getBoundingClientRect();
    const k = box.parentElement!.offsetWidth / (rows.width || 1);
    const r = row.getBoundingClientRect();
    const top = (r.top - rows.top) * k;
    const height = r.height * k;
    h.target = top;
    box.style.height = `${height}px`;
    box.style.borderRadius = `${Math.min(height / 2, 21)}px`;
    box.style.background = scheme === "dark" ? "rgba(255, 255, 255, 0.18)" : "rgba(0, 0, 0, 0.12)";
    if (!h.shown || instant) {
      h.y = top;
      box.style.transform = `translateY(${top}px)`;
      box.style.transition = `opacity ${instant ? TIMING.highlightFade : TIMING.highlightIn}ms`;
      box.style.opacity = "1";
      h.shown = true;
      return;
    }
    // Still over the row it's heading for: this move changes nothing. (Starting over on every one, it hardly went anywhere until the finger stopped.)
    if (sameRow) return;
    cancelAnimationFrame(h.frame);
    const from = h.y;
    const t0 = performance.now();
    const step = () => {
      const t = (performance.now() - t0) / 1000;
      const u = 1 - (1 + HIGHLIGHT.omega * t) * Math.exp(-HIGHLIGHT.omega * t);
      h.y = from + (h.target - from) * u;
      box.style.transform = `translateY(${h.y.toFixed(2)}px)`;
      if (u < 0.999) h.frame = requestAnimationFrame(step);
    };
    step();
  }, [panel, scheme]);

  paintRef.current = paintHighlight;

  // A press on the panel: slow shrink and a glow under the finger.
  const pressPanel = useCallback((down: boolean, event?: { clientX: number; clientY: number }) => {
    const p = panel.current;
    const g = glow.current;
    const pl = placedRef.current;
    if (!p || !g || !pl) return;
    if (down && event) glowAt(event.clientX, event.clientY);
    press.current.lit = down;
    for (const el of [g, glowOver.current]) {
      if (!el) continue;
      el.style.transition = down ? "opacity 100ms" : "opacity 330ms linear 80ms";
      el.style.opacity = down ? "1" : "0";
    }
  }, [panel, placedRef]);
  const glowAt = useCallback((x: number, y: number) => {
    const pl = placedRef.current;
    const layer = panel.current?.parentElement;
    if (!pl || !layer) return;
    const r = layer.getBoundingClientRect();
    const t = `translate(${(x - r.left - pl.x - GLOW.reach).toFixed(1)}px, ${(y - r.top - pl.y - GLOW.reach).toFixed(1)}px)`;
    for (const el of [glow.current, glowOver.current]) (el?.firstElementChild as HTMLElement | null)?.style.setProperty("transform", t);
  }, [panel, placedRef]);

  // A finger down, wherever it began: the whole panel leans after it (engine/lean.ts).
  const leaner = useRef<ReturnType<typeof createLeaner> | null>(null);
  const leanAt = useCallback((x: number, y: number, anchor = false) => {
    const pl = placedRef.current;
    const el = panel.current;
    const layer = el?.parentElement;
    if (!pl || !el || !layer || levelsRef.current.length) return;
    leaner.current ??= createLeaner((lean) => {
      const box = panel.current;
      const now = placedRef.current;
      if (!box || !now || levelsRef.current.length) return;
      box.style.transformOrigin = "50% 50%";
      box.style.transform = lean ? leanTransform(lean, now.width, now.height) : "";
    });
    const r = layer.getBoundingClientRect();
    const from = restFrame.current;
    const off = from ? pl.x + pl.width / 2 - (from.x + from.width / 2) : 0;
    const lean = leanOf(menuLean(pl.height, env.idiom), pl.width, pl.height, x - r.left - (pl.x + pl.width / 2), y - r.top - (pl.y + pl.height / 2), Math.abs(off) < 1 ? 0 : -Math.sign(off), pl.dir < 0 ? 1 : -1);
    if (anchor) leaner.current.anchor(lean);
    leaner.current.to(lean);
  }, [placedRef, panel, env.idiom]);

  // Touches, wherever they go: on the window, from down to up.
  const track = useCallback((pointer: number) => {
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      const p = press.current;
      p.at = { x: e.clientX, y: e.clientY };
      const dist = Math.hypot(e.clientX - p.startX, e.clientY - p.startY);
      if (phaseRef.current === "closed" || phaseRef.current === "rehearsing") {
        if (mode === "lift" && dist > LIFT.moveCancel && p.timer) {
          clearTimeout(p.timer);
          p.timer = 0;
          liftAnimate(lifted.current.scale, 1, LIFT.back);
        } else if (dist > TIMING.cancelMove) {
          clearTimeout(p.timer);
          p.timer = 0;
        }
        return;
      }
      if (p.outside) {
        if (dist > 10) beginClose(0);
        return;
      }
      if (dist > 4) p.moved = true;
      if (phaseRef.current === "open" || phaseRef.current === "opening") {
        const row = rowAt(e.clientX, e.clientY);
        leanAt(e.clientX, e.clientY);
        // (A press that began on the source lights it once it moves.)
        if (!p.lit && p.moved) pressPanel(true, e);
        else if (p.lit) glowAt(e.clientX, e.clientY);
        if (row && row.getAttribute("aria-disabled") !== "true") {
          p.canAct = true;
          if (row !== highlight.current.row) {
            clearTimeout(dwell.current);
            if (row.getAttribute("aria-haspopup") === "menu") dwell.current = window.setTimeout(() => actOn(row), TIMING.dwell);
          }
          paintHighlight(row);
        } else {
          clearTimeout(dwell.current);
          // In a gap between rows (a separator, the panel's padding) it stays: iOS's glides on through. Off the panel it goes.
          const box = highlight.current.row?.closest<HTMLElement>("[data-menu-level]")?.getBoundingClientRect();
          if (!box || e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) paintHighlight(null);
        }
      }
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", end, true);
      window.removeEventListener("pointercancel", end, true);
      const p = press.current;
      p.down = false;
      clearTimeout(p.highlightTimer);
      clearTimeout(dwell.current);
      if (mode === "lift" && (phaseRef.current === "closed" || phaseRef.current === "rehearsing")) {
        // Lifted before it opened: it goes back, no menu.
        clearTimeout(p.timer);
        p.timer = 0;
        liftAnimate(lifted.current.scale, 1, LIFT.back);
        return;
      }
      if (phaseRef.current === "closed" || phaseRef.current === "rehearsing") return; // Its timer goes on: a tap opens it.
      if (p.outside) {
        p.outside = false;
        beginClose(TIMING.closeOutside);
        return;
      }
      pressPanel(false);
      leaner.current?.release();
      const row = (phaseRef.current === "open" || phaseRef.current === "opening") && e.type === "pointerup" ? rowAt(e.clientX, e.clientY) : null;
      paintHighlight(null);
      if (row && p.canAct) actOn(row);
      p.canAct = false;
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", end, true);
    window.addEventListener("pointercancel", end, true);
  }, [phaseRef, beginClose, rowAt, paintHighlight, pressPanel, actOn, mode, liftAnimate, leanAt]);

  const sourceDown = useCallback((event: React.PointerEvent) => {
    if (event.button !== 0 || disabled) return;
    touched();
    const p = press.current;
    p.down = true;
    p.startX = event.clientX;
    p.startY = event.clientY;
    p.at = { x: event.clientX, y: event.clientY };
    p.canAct = false;
    p.moved = false;
    p.outside = false;
    if (phaseRef.current !== "closed" && phaseRef.current !== "rehearsing") return;
    // Where it rests, before it swells.
    const s = sourceFrame();
    const el = source.current?.querySelector<HTMLElement>(".glass-effect");
    restFrame.current = el && el.offsetWidth ? { x: s.x + (s.width - el.offsetWidth) / 2, y: s.y + (s.height - el.offsetHeight) / 2, width: el.offsetWidth, height: el.offsetHeight } : s;
    clearTimeout(p.timer);
    if (mode === "lift") {
      liftAnimate(1, LIFT.creep, LIFT.spring, LIFT.creepMs);
      p.timer = window.setTimeout(() => {
        p.timer = 0;
        beginOpen();
      }, LIFT.creepMs);
      track(event.pointerId);
      return;
    }
    p.timer = window.setTimeout(() => {
      // Still down at its first chance, it waits a little longer.
      p.timer = p.down ? window.setTimeout(() => {
        p.timer = 0;
        beginOpen();
      }, TIMING.openHeld - TIMING.openAfter) : 0;
      if (!p.down) beginOpen();
    }, openAfter ?? TIMING.openAfter - TIMING.earlier[env.idiom]);
    track(event.pointerId);
  }, [disabled, phaseRef, sourceFrame, source, beginOpen, track, mode, liftAnimate, env.idiom]);

  const panelDown = useCallback((event: React.PointerEvent) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    touched();
    const p = press.current;
    p.down = true;
    p.startX = event.clientX;
    p.startY = event.clientY;
    p.moved = false;
    p.outside = false;
    p.canAct = true;
    pressPanel(true, event);
    clearTimeout(p.highlightTimer);
    const row = rowAt(event.clientX, event.clientY);
    p.highlightTimer = window.setTimeout(() => {
      if (p.down && rowAt(p.at.x || event.clientX, p.at.y || event.clientY) === row && row && row.getAttribute("aria-disabled") !== "true") paintHighlight(row);
    }, TIMING.highlightAfter);
    p.at = { x: event.clientX, y: event.clientY };
    leanAt(event.clientX, event.clientY, true);
    track(event.pointerId);
  }, [pressPanel, rowAt, paintHighlight, track, leanAt]);

  const scrimDown = useCallback((event: React.PointerEvent) => {
    if (event.button !== 0) return;
    touched();
    const p = press.current;
    p.down = true;
    p.startX = event.clientX;
    p.startY = event.clientY;
    p.outside = true;
    track(event.pointerId);
  }, [track]);

  // Keyboard: the arrows walk the rows, a letter finds one, Return chooses, Escape closes.
  const typed = useRef({ text: "", at: 0 });
  const onPanelKey = useCallback((event: React.KeyboardEvent) => {
    const list = [...(panel.current?.querySelectorAll<HTMLElement>("[data-menu-row]") ?? [])].filter((r) => r.getAttribute("aria-disabled") !== "true");
    if (!list.length) return;
    const at = highlight.current.row ? list.indexOf(highlight.current.row) : -1;
    const go = (i: number) => {
      const row = list[(i + list.length) % list.length];
      paintHighlight(row);
      row.scrollIntoView?.({ block: "nearest" });
      row.focus({ preventScroll: true });
    };
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        return go(at + 1);
      case "ArrowUp":
        event.preventDefault();
        return go(at < 0 ? -1 : at - 1);
      case "Home":
        event.preventDefault();
        return go(0);
      case "End":
        event.preventDefault();
        return go(-1);
      case "Escape":
      case "Tab":
        event.preventDefault();
        event.stopPropagation();
        paintHighlight(null);
        beginClose(TIMING.closeRow);
        source.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
        return;
      case "Enter":
      case " ":
        event.preventDefault();
        if (highlight.current.row) {
          actOn(highlight.current.row);
          paintHighlight(null);
          source.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
        }
        return;
    }
    if (event.key.length === 1 && !event.metaKey && !event.ctrlKey) {
      const now = performance.now();
      const t = typed.current;
      t.text = now - t.at > 700 ? event.key.toLowerCase() : t.text + event.key.toLowerCase();
      t.at = now;
      const found = list.find((r) => (r.dataset.title ?? "").toLowerCase().startsWith(t.text));
      if (found) go(list.indexOf(found));
    }
  }, [panel, paintHighlight, beginClose, actOn, source]);

  const openFromKeyboard = useCallback((event: React.KeyboardEvent) => {
    if ((event.key === "Enter" || event.key === " " || event.key === "ArrowDown") && !event.repeat && (phaseRef.current === "closed" || phaseRef.current === "rehearsing")) {
      event.preventDefault();
      restFrame.current = sourceFrame();
      beginOpen();
    }
  }, [phaseRef, sourceFrame, beginOpen]);

  // A menu with another open over it: smaller, its rows dimmer.
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const n = levels.length;
    const from = Number(el.dataset.subScale ?? 1);
    const to = (env.idiom === "pad" ? SUB.padParentScale : SUB.parentScale) ** n;
    const dimmed = env.idiom !== "pad";
    el.style.transition = "";
    const t0 = performance.now();
    let frame = 0;
    const content = el.querySelector<HTMLElement>(".menu-scroll");
    const step = () => {
      const p = springProgress(performance.now() - t0, SUB.spring.response, SUB.spring.damping);
      const k = from + (to - from) * p;
      el.dataset.subScale = String(k);
      el.style.transformOrigin = "50% 0";
      el.style.transform = k === 1 ? "" : `scale(${k.toFixed(4)})`;
      if (content && dimmed) content.style.opacity = n ? String(1 - (1 - SUB.parentAlpha) * Math.min(1, p)) : String(SUB.parentAlpha + (1 - SUB.parentAlpha) * Math.min(1, p));
      if (p < 0.999) frame = requestAnimationFrame(step);
      else if (!n && content) content.style.opacity = "";
    };
    if (from !== to) frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [levels.length, panel, env.idiom]);

  // Taken down, it's back where it rests. A finger still on the source when it opens is already a finger on it.
  useEffect(() => {
    if (phase === "closed") {
      leaner.current?.stop();
      if (panel.current && !levelsRef.current.length) panel.current.style.transform = "";
    }
    const p = press.current;
    if (phase === "opening" && p.down && !p.outside) leanAt(p.at.x, p.at.y);
  }, [phase, panel, leanAt]);

  // Focus goes to the panel while it's open.
  useEffect(() => {
    if (phase === "opening" && !keepFocus) panel.current?.focus({ preventScroll: true });
  }, [phase, panel, keepFocus]);

  useEffect(() => {
    if (defaultOpen && (phaseRef.current === "closed" || phaseRef.current === "rehearsing") && height && win) beginOpen();
  }, [defaultOpen, height, win]); // eslint-disable-line react-hooks/exhaustive-deps

  const sourceProps: SourceProps = {
    ref: (el) => {
      source.current = el;
    },
    onPointerDown: sourceDown,
    onKeyDown: openFromKeyboard,
    onClick: (event) => event.preventDefault(),
    "aria-haspopup": "menu",
    "aria-expanded": phase === "open" || phase === "opening",
    "data-menu-source": true,
  };

  const material = menuMaterial(scheme);
  const mounted = height > 0 && win;
  const box = placed ?? { x: 0, y: 0, width: panelW, height };
  // Until its first open, its ladder's maps wait behind on-screen glass; after it, they stay up front.
  const [opened, setOpened] = useState(false);
  if (!opened && phase !== "closed" && phase !== "rehearsing") setOpened(true);
  const need = opened ? "visible" : "speculative";
  const stacks = useMemo(() => {
    const glass = (radius: number, w: number, h: number) => <GlassEffect standalone shape={{ type: "rect", cornerRadius: radius }} width={w} height={h} margin={40} lensGrid={1} material={material} need={need} style={{ boxShadow: "none" }} />;
    const side = Math.min(panelW, height);
    return {
      round: (
        <div ref={round} className="menu-shape" data-shown="false" style={{ width: side, height: side, transformOrigin: "50% 50%" }}>
          {glass(side / 2, side, side)}
        </div>
      ),
      morph: radii.slice(0, -1).map((r, i) => (
        <div key={r} ref={(el) => void (morph.current[i] = el)} className="menu-shape" data-shown="false" style={{ width: panelW, height, transformOrigin: "50% 50%" }}>
          {glass(r, panelW, height)}
        </div>
      )),
      rest: (
        <div ref={rest} className="menu-shape" data-shown="false" style={{ width: panelW, height, transformOrigin: "50% 50%" }}>
          {glass(L.radius, panelW, height)}
        </div>
      ),
    };
  }, [panelW, height, L.radius, material, radii, need]);
  return (
    <>
      <div ref={measure} className="menu-measure" aria-hidden="true" style={{ width: panelW, color: "transparent" }}>
        <Rows nodes={nodes} scheme={scheme} L={L} lineHeight={line} />
      </div>
      {children(sourceProps)}
      {mounted
        ? createPortal(
            <div className="menu-layer" data-phase={phase} aria-hidden={phase === "closed" || phase === "rehearsing" || undefined} onMouseDown={keepFocus ? (event) => event.preventDefault() : undefined} style={env.root ? { position: "absolute", left: 0, top: 0, width: win.width, height: win.height } : { left: win.x, top: win.y, width: win.width, height: win.height }}>
              {mode === "lift" ? <div ref={dim} className="menu-dim" style={{ background: `rgba(0, 0, 0, ${LIFT.dim[scheme]})`, opacity: 0 }} /> : null}
              <div className="menu-scrim" onPointerDown={scrimDown} />
              {preview && restFrame.current && phase !== "closed" && phase !== "rehearsing" ? (
                <div ref={previewBox} className="menu-preview" style={{ left: restFrame.current.x + restFrame.current.width / 2 - 120, top: restFrame.current.y + restFrame.current.height / 2 - 80, width: 240, height: 160 }}>
                  {preview}
                </div>
              ) : null}
              <div
                ref={panel}
                className="menu-panel"
                data-menu-level="0"
                data-covered={levels.length > 0 || undefined}
                role="menu"
                aria-label={ariaLabel}
                tabIndex={-1}
                style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
                onPointerDown={panelDown}
                onKeyDown={onPanelKey}
              >
                <div ref={shadow} className="menu-shadow" style={{ borderRadius: L.radius, boxShadow: glassShadow(Math.min(panelW, height), scheme) }} />
                {stacks.round}
                {stacks.morph}
                {stacks.rest}
                <div ref={content} className="menu-content" style={{ width: panelW, height, borderRadius: L.radius }}>
                  <div ref={glow} aria-hidden="true" style={{ position: "absolute", inset: 0, opacity: 0, background: glowFloor("under"), pointerEvents: "none" }}>
                    <div style={{ position: "absolute", left: 0, top: 0, width: 2 * GLOW.reach, height: 2 * GLOW.reach, background: glowSpot("under") }} />
                  </div>
                  <div className="menu-scroll" style={{ height }}>
                    <Rows nodes={shown} scheme={scheme} L={L} lineHeight={line} />
                  </div>
                  <div ref={glowOver} aria-hidden="true" style={{ position: "absolute", inset: 0, opacity: 0, background: glowFloor("over"), pointerEvents: "none" }}>
                    <div style={{ position: "absolute", left: 0, top: 0, width: 2 * GLOW.reach, height: 2 * GLOW.reach, background: glowSpot("over") }} />
                  </div>
                </div>
              </div>
              {levels.map((level, i) => (
                <SubPanel key={`${i}-${level.node.title}`} level={i + 1} depth={levels.length - i - 1} node={level.node} top={level.top} left={level.left} scheme={scheme} lineHeight={line} idiom={env.idiom} winHeight={win.height} onPointerDown={panelDown} />
              ))}
              {/* What a first level would open: its glass ready, so it sets off at once. */}
              {phase !== "closed" && phase !== "rehearsing"
                ? submenusOf(shown)
                    .filter((n) => !levels.some((l) => l.node === n))
                    .map((n) => <SubPrepare key={n.title} node={n} scheme={scheme} lineHeight={line} idiom={env.idiom} winHeight={win.height} />)
                : null}
            </div>,
            env.root ?? document.body,
          )
        : null}
    </>
  );
}

function submenusOf(nodes: MenuNode[]): Extract<MenuNode, { kind: "menu" }>[] {
  return nodes.flatMap((n) => (n.kind === "menu" ? [n] : n.kind === "section" ? submenusOf(n.items) : []));
}

/** A submenu's height, and its maps built and held, ahead of a touch (engine/mapCache keeps them while acquired). */
function SubPrepare({ node, scheme, lineHeight, idiom, winHeight }: { node: Extract<MenuNode, { kind: "menu" }>; scheme: Scheme; lineHeight: number; idiom: Idiom; winHeight: number }) {
  const L = layoutOf(idiom);
  const measure = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<{ node: Extract<MenuNode, { kind: "menu" }>; idiom: Idiom; winHeight: number; height: number } | null>(null);
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const h = measure.current?.getBoundingClientRect().height ?? 0;
    if (h) setHeight(Math.min(h + (idiom === "pad" ? 0 : SUB.headerHeight - L.pad), maxHeightOf(idiom, winHeight)));
    setMeasured({ node, idiom, winHeight, height: h });
  }, [node, idiom, winHeight, L.pad]);
  return (
    <>
      {!measured || measured.node !== node || measured.idiom !== idiom || measured.winHeight !== winHeight || !measured.height ? (
        <div ref={measure} className="menu-measure" aria-hidden="true" style={{ width: L.width, color: "transparent" }}>
          <Rows nodes={node.items} scheme={scheme} L={L} lineHeight={lineHeight} />
        </div>
      ) : null}
      {height ? (
        <div className="menu-shape" data-shown="false" aria-hidden="true" style={{ width: L.width, height, visibility: "hidden" }}>
          <GlassEffect standalone shape={{ type: "rect", cornerRadius: L.radius }} width={L.width} height={height} margin={40} lensGrid={1} material={menuMaterial(scheme)} style={{ boxShadow: "none" }} />
        </div>
      ) : null}
    </>
  );
}

/** A submenu: glass of its own over its parent, its title's row where the parent's was, its corner radius unchanged as it grows down. */
function SubPanel({ level, depth, node, top, left, scheme, lineHeight, idiom, winHeight, onPointerDown }: { level: number; depth: number; node: Extract<MenuNode, { kind: "menu" }>; top: number; left: number; scheme: Scheme; lineHeight: number; idiom: Idiom; winHeight: number; onPointerDown: (event: React.PointerEvent) => void }) {
  const L = layoutOf(idiom);
  const beside = idiom === "pad";
  const measure = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState(0);
  const [measuredNode, setMeasuredNode] = useState<Extract<MenuNode, { kind: "menu" }> | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const glass = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const h = measure.current?.getBoundingClientRect().height ?? 0;
    if (h) {
      setNatural(h);
      setMeasuredNode(node);
    }
  }, [node]);
  const headerH = beside ? 0 : SUB.headerHeight;
  const height = natural ? Math.min(natural + (beside ? 0 : headerH - L.pad), maxHeightOf(idiom, winHeight)) : 0;
  // Against the safe area's bottom, as the first panel is.
  const y = Math.max(safeOf(idiom).top, Math.min(top, winHeight - safeOf(idiom).bottom - height));
  useEffect(() => {
    if (!height) return;
    let frame = 0;
    let timer = 0;
    let live = true;
    const start = () => {
      if (!live) return;
      if (glass.current?.querySelector<HTMLElement>(".glass-effect")?.dataset.ready !== "true") {
        timer = window.setTimeout(start, 8);
        return;
      }
      const t0 = performance.now();
      const step = () => {
        if (!live) return;
        const p = springProgress(performance.now() - t0, SUB.spring.response, SUB.spring.damping);
        const h = 62 + (height - 62) * p;
        if (box.current && beside) box.current.style.opacity = String(Math.min(1, p * 1.4));
        if (glass.current) {
          glass.current.dataset.shown = "true";
          glass.current.style.transform = p >= 0.999 ? "" : `scale(1, ${(h / height).toFixed(4)})`;
        }
        if (shadow.current) {
          shadow.current.style.transform = p >= 0.999 ? "" : `scale(1, ${(h / height).toFixed(4)})`;
          shadow.current.style.opacity = "1";
        }
        if (content.current) {
          content.current.style.opacity = "1";
          content.current.style.clipPath = p >= 0.999 ? "" : `inset(0 0 ${(height - h).toFixed(1)}px 0 round ${L.radius}px)`;
        }
        if (p < 0.999) frame = requestAnimationFrame(step);
      };
      step();
    };
    timer = window.setTimeout(start, SUB.after);
    return () => {
      live = false;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [height]);
  const material = menuMaterial(scheme);
  const scale = (beside ? SUB.padParentScale : SUB.parentScale) ** depth;
  return (
    <>
      {measuredNode !== node ? (
        <div ref={measure} className="menu-measure" aria-hidden="true" style={{ width: L.width, color: "transparent" }}>
          <Rows nodes={node.items} scheme={scheme} L={L} lineHeight={lineHeight} />
        </div>
      ) : null}
      {height ? (
        <div ref={box} className="menu-panel" data-menu-level={level} role="menu" aria-label={node.title} style={{ left, top: y, width: L.width, height, transform: scale === 1 ? undefined : `scale(${scale})`, transformOrigin: "50% 0" }} onPointerDown={onPointerDown}>
          <div ref={shadow} className="menu-shadow" style={{ borderRadius: L.radius, boxShadow: glassShadow(Math.min(L.width, height), scheme), opacity: 0, transformOrigin: "50% 0" }} />
          <div ref={glass} className="menu-shape" data-shown="false" style={{ width: L.width, height, transformOrigin: "50% 0" }}>
            <GlassEffect standalone shape={{ type: "rect", cornerRadius: L.radius }} width={L.width} height={height} margin={40} lensGrid={1} material={material} style={{ boxShadow: "none" }} />
          </div>
          <div ref={content} className="menu-content" style={{ width: L.width, height, opacity: 0 }}>
            {beside ? null : <button type="button" role="menuitem" aria-expanded="true" className="menu-row menu-sub-title" data-menu-row="header" data-title={node.title} tabIndex={-1} style={{ color: INK[scheme].primary, marginTop: L.pad, padding: `${L.rowTextTop}px ${L.trailing}px ${L.rowTextTop}px ${node.icon != null ? L.iconLabelX : L.textX}px`, fontWeight: 600, lineHeight: `${lineHeight}px` }}>
              {node.icon != null ? (
                <span className="menu-row__icon" style={{ left: L.iconX - 2, width: 24, height: 24, top: "50%", marginTop: -12 }}>
                  {node.icon}
                </span>
              ) : null}
              {node.title}
              <span className="menu-row__chevron" style={{ right: L.chevronRight - 1.67, top: "50%", marginTop: -6.33, transform: "rotate(90deg)" }}>
                <Chevron />
              </span>
            </button>}
            {beside ? null : <div className="menu-separator" role="separator" style={{ background: INK[scheme].separator, margin: "9.5px 24px 0" }} />}
            <div className="menu-scroll" style={{ height: height - headerH }}>
              <Rows nodes={node.items} scheme={scheme} L={L} lineHeight={lineHeight} />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** Any source you draw: `children` gets its handlers. For a toolbar's "More", and buttons of your own. */
export function MenuAnchor({ items, order = "automatic", align = "center", disabled = false, "aria-label": ariaLabel, children, ...options }: { items: MenuNode[]; order?: MenuOrder; align?: "center" | "trailing"; disabled?: boolean; "aria-label"?: string; children: (source: SourceProps) => ReactNode } & EngineOptions) {
  return (
    <MenuEngine nodes={items} order={order} align={align} defaultOpen={false} disabled={disabled} ariaLabel={ariaLabel} {...options}>
      {children}
    </MenuEngine>
  );
}

/**
 * SwiftUI `.contextMenu { items } preview: { preview }`. A long press lifts what it wraps out of the page: it creeps up under the finger, at 0.7 s the page dims and the panel grows under it.
 * Lifted before that, or moved, nothing happens. The finger can go on to a row and lift there.
 */
export function ContextMenu({ children, items, menu, preview, disabled = false, "aria-label": ariaLabel, style, className }: { children: ReactNode; items?: MenuNode[]; menu?: ReactNode; preview?: ReactNode; disabled?: boolean; "aria-label"?: string; style?: CSSProperties; className?: string }) {
  const nodes = useMemo(() => items ?? collect(menu), [items, menu]);
  return (
    <MenuEngine nodes={nodes} order="fixed" align="center" defaultOpen={false} disabled={disabled} ariaLabel={ariaLabel} mode="lift" preview={preview}>
      {(source) => (
        <span {...source} className={className} style={{ display: "inline-block", touchAction: "none", ...style }} onContextMenu={(e) => e.preventDefault()}>
          {children}
        </span>
      )}
    </MenuEngine>
  );
}

export type PickerOption<T> = { value: T; title: string; icon?: ReactNode; disabled?: boolean };

/**
 * SwiftUI `Picker(selection:) { }.pickerStyle(.menu)`: the value and an up-down chevron in the accent color (or `tint`); the menu checks the selection, and lines up with the source's trailing edge near one.
 */
export function MenuPicker<T>({ options, selection, onChange, tint, "aria-label": ariaLabel, order = "fixed", disabled = false }: { options: PickerOption<T>[]; selection: T; onChange?: (value: T) => void; tint?: string; "aria-label"?: string; order?: MenuOrder; disabled?: boolean }) {
  const { scheme } = useGlassSettings();
  const items = useMemo<MenuNode[]>(() => options.map((o) => ({ kind: "button", title: o.title, icon: o.icon, disabled: o.disabled, checkable: true, checked: o.value === selection, action: () => onChange?.(o.value) })), [options, selection, onChange]);
  const shown = options.find((o) => o.value === selection);
  const color = disabled ? DISABLED[scheme] : (tint ?? (scheme === "dark" ? "rgb(0, 145, 255)" : "rgb(0, 136, 255)"));
  return (
    <MenuEngine nodes={items} order={order} align="center" defaultOpen={false} disabled={disabled} ariaLabel={ariaLabel} picker>
      {(source) => (
        <button {...source} type="button" className="menu-picker" aria-label={ariaLabel} disabled={disabled} style={{ color }}>
          <span className="menu-picker__value">{shown?.title}</span>
          <svg width={12.33} height={14.67} viewBox="0 0 12.33 14.67" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M2 5.3 6.17 1.6l4.16 3.7M2 9.4l4.17 3.67L10.33 9.4" />
          </svg>
        </button>
      )}
    </MenuEngine>
  );
}
