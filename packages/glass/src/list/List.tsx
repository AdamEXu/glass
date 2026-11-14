"use client";

import {
  Children,
  createContext,
  type RefObject,
  type CSSProperties,
  Fragment,
  isValidElement,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button, type ButtonProps, usePixelScale } from "../button/Button";
import { BakeProvider, useBakeRoot } from "../engine/bake";
import { parseColor } from "../engine/color";
import { OutOfGlassGroup } from "../group/GlassGroup";
import { useReducedMotion } from "../internal/media";
import { useGlassSettings, useIdiom } from "../internal/settings";
import { now as clock } from "../internal/testing";
import { type Rgb, TextHostProvider } from "../internal/text-host";
import { curveOf, progress } from "../motion/motion";
import { TrashGlyph } from "../navigation/icons";
import { NavigationLink, type NavigationLinkProps, useNavigation, useNavigationPage } from "../navigation/NavigationStack";
import { Gauge, type GaugeProps } from "../controls/Gauge";
import { Link, type LinkProps, openLinkClick } from "../controls/Link";
import { Stepper, type StepperProps } from "../controls/Stepper";
import { Slider } from "../slider/Slider";
import { Switch } from "../switch/Switch";
import { ListRowContext, type ListRowApi } from "./row-context";
import { cardMargin, COLORS, EDIT_CONTROL, EDIT_MOVE, LABEL_TEXT, listBackground, type ListStyle, POP_FADE, PRESS_DELAY, PUSH_FADE_IN, RELEASE_FADE, ROW_MOVE, SCROLL_SLOP, settleLeft, type StyleSpec, styleSpec, STYLED_TEXT, SWIPE } from "./metrics";

export type ListVariant = ListStyle;

/** The value of the last render, for what runs later (no rendering on it). */
function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

type Env = { spec: StyleSpec; style: ListStyle; form: boolean; editing: boolean; selection: ReadonlySet<string> | null; onSelect: ((key: string) => void) | null; scheme: "light" | "dark"; openRow: { current: { close: () => void } | null }; reduced: boolean };
const ListContext = createContext<Env>({ spec: styleSpec("automatic"), style: "automatic", form: false, editing: false, selection: null, onSelect: null, scheme: "light", openRow: { current: null }, reduced: false });

export type ListProps = {
  /** `automatic` is `insetGrouped`. */
  variant?: ListVariant;
  /** 400 takes the headers' semibold off, as a font set on the whole list does on iOS. */
  headerWeight?: 400 | 600;
  /** Minus or selection circles at the leading edge, reorder handles at the trailing. */
  editing?: boolean;
  /** Rows' keys. While editing each row has a circle. */
  selection?: ReadonlySet<string>;
  onSelectionChange?: (next: Set<string>) => void;
  children?: ReactNode;
  "aria-label"?: string;
  className?: string;
  style?: CSSProperties;
};

/** Inside a NavigationPage, the page's scroll view is the list's: its title, bars and edge effect are over this content. Alone, it scrolls itself. */
export function List({ variant: listStyle = "automatic", headerWeight = 600, editing = false, selection, onSelectionChange, children, className, style, "aria-label": ariaLabel, form = false }: ListProps & { form?: boolean }) {
  const { scheme } = useGlassSettings();
  const idiom = useIdiom();
  const reduced = useReducedMotion();
  const page = useNavigationPage();
  const scale = usePixelScale();
  const device = page?.idiom ?? idiom;
  const spec = useMemo(() => styleSpec(listStyle, cardMargin(device, page?.width ?? 402)), [listStyle, device, page?.width]);
  // The Duo's column of bar items: its rows stop short of it.
  const barInset = page?.trailingInset ?? 0;
  const trailingInset = spec.margin ? Math.max(0, barInset - spec.margin) : 0;
  const background = listBackground(listStyle, scheme);
  const setBackground = page?.setBackground;
  useLayoutEffect(() => {
    if (!setBackground) return;
    setBackground(background);
    return () => setBackground(null);
  }, [setBackground, background]);
  const colors = COLORS[scheme];
  const openRow = useRef<{ close: () => void } | null>(null);
  const select = useLatest(onSelectionChange);
  const current = useLatest(selection);
  const onSelect = useCallback((key: string) => {
    const next = new Set(current.current);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    select.current?.(next);
  }, [current, select]);
  const env = useMemo(() => ({ spec, style: listStyle, form, editing, selection: selection ?? null, onSelect: selection ? onSelect : null, scheme, openRow, reduced }), [spec, listStyle, form, editing, selection, onSelect, scheme, reduced]);
  const root = useRef<HTMLDivElement>(null);
  // A text field's selection fill blends over a row's card colour, whatever the style draws.
  const card = useMemo<Rgb>(() => {
    const c = parseColor(colors.card)!;
    return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
  }, [colors.card]);
  const bake = useBakeRoot(root);
  useMoves(root, rowsSignature(children));
  // Letting a tap elsewhere close an open row, and only that.
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const open = openRow.current;
      if (!open || (e.target as Element).closest?.(".glass-list-swipe-button")) return;
      open.close();
      if ((e.target as Element).closest?.(".glass-list-row")) {
        const swallow = (c: Event) => {
          c.stopPropagation();
          c.preventDefault();
        };
        window.addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", swallow, true), 500);
        e.stopPropagation();
      }
    };
    window.addEventListener("pointerdown", down, true);
    return () => window.removeEventListener("pointerdown", down, true);
  }, []);
  const vars = {
    "--glass-list-label": colors.label,
    "--glass-list-secondary": colors.secondary,
    "--glass-list-tertiary": colors.tertiary,
    "--glass-list-separator": colors.separator,
    "--glass-list-highlight": colors.highlight,
    "--glass-list-accent": colors.accent,
    "--glass-list-red": colors.red,
    "--glass-list-swiped": SWIPE.row[scheme],
    "--glass-list-chevron": colors.chevron,
    "--glass-list-link-disabled": scheme === "light" ? "rgba(0, 0, 0, 0.25)" : "rgba(255, 255, 255, 0.25)",
    "--glass-list-page": background,
    "--glass-list-row": spec.card ? colors.card : "transparent",
    "--glass-list-margin": `${spec.margin}px`,
    "--glass-list-inset": `${spec.inset}px`,
    "--glass-list-inset-end": `${spec.margin ? spec.inset : Math.max(spec.inset, barInset)}px`,
    "--glass-list-corner": `${spec.corner}px`,
    "--glass-list-text-right": `${spec.margin + spec.inset}px`,
    // SwiftUI ceils a line to the device's pixels.
    "--glass-list-line": `${Math.ceil(20.578 * scale) / scale}px`,
    "--glass-list-line-sub": `${Math.ceil(18.164 * scale) / scale}px`,
    "--glass-list-line-foot": `${Math.ceil(15.742 * scale) / scale}px`,
    // (Chrome rounds a line's box a device pixel off from SwiftUI's at 3x, not at 2x.)
    "--glass-list-nudge": scale === 3 ? "-0.33px" : "0px",
    ...style,
  } as CSSProperties;
  return (
    <ListContext.Provider value={env}>
      <div ref={root} className={`glass-list${className ? ` ${className}` : ""}`} data-editing={editing ? "" : undefined} data-scheme={scheme} data-variant={listStyle} data-standalone={page ? undefined : ""} style={{ ...vars, paddingRight: trailingInset || undefined, ["--glass-list-header-weight" as string]: headerWeight }} aria-label={ariaLabel}>
        <OutOfGlassGroup>
          <BakeProvider value={bake}>
            <TextHostProvider surface={card} keepFocus={root} scroller={page ? undefined : root}>
              <Sections>{children}</Sections>
            </TextHostProvider>
          </BakeProvider>
        </OutOfGlassGroup>
      </div>
    </ListContext.Provider>
  );
}

/** On iOS, a grouped List. */
export function Form(props: Omit<ListProps, "variant">) {
  return <List {...props} variant="insetGrouped" form />;
}

const flatten = (node: ReactNode, into: ReactElement[] = []) => {
  Children.forEach(node, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment) flatten((child.props as { children?: ReactNode }).children, into);
    else into.push(child);
  });
  return into;
};

/** Sections and loose rows (loose ones are a section with no header), with the gap each pair leaves. */
function Sections({ children }: { children?: ReactNode }) {
  const groups: { key: string; header?: ReactNode; footer?: ReactNode; rows: ReactElement[]; onDelete?: (index: number) => void; onMove?: (from: number, to: number) => void }[] = [];
  let loose: ReactElement[] | null = null;
  for (const el of flatten(children)) {
    if (el.type === Section) {
      loose = null;
      const p = el.props as SectionProps;
      groups.push({ key: String(el.key ?? groups.length), header: p.header, footer: p.footer, rows: flatten(p.children), onDelete: p.onDelete, onMove: p.onMove });
    } else {
      if (!loose) {
        loose = [];
        groups.push({ key: `loose-${groups.length}`, rows: loose });
      }
      loose.push(el);
    }
  }
  return (
    <>
      {groups.map((g, i) => (
        <SectionView key={g.key} first={i === 0} last={i === groups.length - 1} header={g.header} footer={g.footer} rows={g.rows} onDelete={g.onDelete} onMove={g.onMove} />
      ))}
    </>
  );
}

export type SectionProps = {
  header?: ReactNode;
  footer?: ReactNode;
  /** Swipe to delete, and minus circles while editing. Remove the row from your data; it fades and the rest close up. */
  onDelete?: (index: number) => void;
  /** Reorder handles while editing; `to` is the index to insert before, in the list as it was. */
  onMove?: (from: number, to: number) => void;
  children?: ReactNode;
};

/** A section of a List: its children are rows. */
export function Section(_props: SectionProps): null {
  return null;
}

function SectionView({ first, last, header, footer, rows, onDelete, onMove }: { first: boolean; last: boolean; header?: ReactNode; footer?: ReactNode; rows: ReactElement[]; onDelete?: (index: number) => void; onMove?: (from: number, to: number) => void }) {
  const { spec } = useContext(ListContext);
  // Removed rows stay a moment, out of the flow, fading (the rest close up under them).
  const before = useRef(rows);
  const [ghosts, setGhosts] = useState<{ element: ReactElement; index: number; first: boolean; last: boolean; id: number }[]>([]);
  const ghostId = useRef(0);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    const old = before.current;
    before.current = rows;
    if (old === rows) return;
    const keys = new Set(rows.map((r) => r.key));
    const gone = old.flatMap((element, index) => (keys.has(element.key) ? [] : [{ element, index, first: index === 0, last: index === old.length - 1, id: (ghostId.current += 1) }]));
    if (gone.length) setGhosts((g) => [...g, ...gone]);
  }, [rows]);
  useLayoutEffect(() => {
    mounted.current = true;
  }, []);
  const rowsNode: ReactNode[] = rows.map((row, i) => (
    <Row key={row.key ?? i} rowKey={String(row.key ?? i)} index={i} first={i === 0} last={i === rows.length - 1 && !(spec.footerRow && footer != null)} element={row} hasHeader={header != null} hasFooter={footer != null} topOfList={first} onDelete={onDelete} onMove={onMove} sectionUp={mounted} />
  ));
  for (const g of ghosts) {
    rowsNode.splice(Math.min(g.index, rowsNode.length), 0,
      <RowGhost key={`ghost-${g.id}`} look={String(g.element.key)} onDone={() => setGhosts((all) => all.filter((x) => x.id !== g.id))}>
        <Row rowKey={`ghost-${g.id}`} index={g.index} first={g.first} last={g.last} element={g.element} hasHeader={header != null} hasFooter={footer != null} topOfList={first} />
      </RowGhost>,
    );
  }
  return (
    <section className="glass-list-section" data-list="section">
      {/* (Plain and inset: only a section with a header stands off from the one before.) */}
      {!first && header != null && spec.gapBetween ? <span className="glass-list-gap" style={{ height: spec.gapBetween }} /> : null}
      {header != null ? (
        <div className="glass-list-header" data-list="header" data-sticky={spec.sticky ? "" : undefined} style={{ fontWeight: "var(--glass-list-header-weight)" as never }}>
          {header}
        </div>
      ) : first ? null : (
        <span className="glass-list-gap" style={{ height: spec.gapNoHeader }} />
      )}
      <div className="glass-list-rows" role="list">
        {rowsNode}
        {spec.footerRow && footer != null ? (
          <div className="glass-list-row glass-list-footer-row" role="listitem" data-list="row" style={{ ["--glass-list-sep-left" as string]: `${spec.inset}px`, ["--glass-list-sep-right" as string]: `${spec.inset}px` }}>
            <div className="glass-list-row__slide">
              <div className="glass-list-row__content">{footer}</div>
            </div>
            <span className="glass-list-row__sep" data-list="separator" />
          </div>
        ) : null}
      </div>
      {footer != null && !spec.footerRow ? (
        <div className="glass-list-footer" data-list="footer">
          {footer}
        </div>
      ) : footer == null && !(last && !spec.gapNoFooter) ? (
        // (At the list's end a grouped kind leaves 20.)
        <span className="glass-list-gap" style={{ height: last ? 20 : spec.gapNoFooter }} />
      ) : null}
    </section>
  );
}

export type TextProps = { children?: ReactNode; subtitle?: ReactNode };

/** A row's text, with an optional second line. */
export function Text({ children, subtitle }: TextProps) {
  return (
    <span className="glass-list-text">
      {children}
      {subtitle != null ? <span className="glass-list-text__sub">{subtitle}</span> : null}
    </span>
  );
}

export type LabelProps = { children?: ReactNode; icon?: ReactNode };

/** An icon (accent-coloured, 20 pt in a list) and its title. */
export function Label({ children: title, icon }: LabelProps) {
  return (
    <span className="glass-list-label">
      <span className="glass-list-label__icon" aria-hidden="true">
        {icon}
      </span>
      <span className="glass-list-text">{title}</span>
    </span>
  );
}

export type LabeledContentProps = { label?: ReactNode; value?: ReactNode; children?: ReactNode };

/** A label and its value, at the row's two ends. */
export function LabeledContent({ label: title, value, children }: LabeledContentProps) {
  return (
    <span className="glass-list-labeled">
      <span className="glass-list-text">{title}</span>
      <span className="glass-list-labeled__value">{children ?? value}</span>
    </span>
  );
}

/** The disclosure indicator (the sim's glyph: 7 x 12, its own weight; SwiftUI won't take another). */
function Chevron() {
  return (
    <svg className="glass-list-chevron" viewBox="0 0 7 12" aria-hidden="true">
      <path d="M1.05 1.05 6.25 6.2l-5.2 5.1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const leadingOf = (el: ReactElement | undefined): number => {
  if (!el) return 0;
  if (el.type === SwipeActions) return leadingOf(flatten((el.props as SwipeActionsProps).children)[0]);
  const p = el.props as { children?: ReactNode; label?: ReactNode; variant?: string };
  if (el.type === Label) return LABEL_TEXT;
  if (el.type === LabeledContent) return isValidElement(p.label) ? leadingOf(p.label as ReactElement) : 0;
  if (el.type === Stepper) return isValidElement((el.props as StepperProps).label) ? leadingOf((el.props as StepperProps).label as ReactElement) : 0;
  if (el.type === Switch || el.type === NavigationLink || el.type === Button || el.type === Link) {
    if (el.type === Button && p.variant && p.variant !== "plain" && p.variant !== "borderless") return STYLED_TEXT;
    return isValidElement(p.children) ? leadingOf(p.children as ReactElement) : 0;
  }
  return 0;
};

/**
 * For a component that is a row and keeps its own state (a navigation-link picker): `Component.listRowKind(props)` says it presses as a link or a plain press,
 * and in the row it gives this ref what the press does. List reads rows' types, so a wrapper around NavigationLink wouldn't be one.
 */
export const ListRowAction = createContext<RefObject<(() => void) | null> | null>(null);
export type ListRowKind = "link" | "press" | null | undefined;

/** A row: what it shows, its separator, and for what acts as one (a link, a Button with no style of its own) the press. */
function Row({ element, first, last, hasHeader, hasFooter, topOfList, rowKey, index, onDelete, onMove, sectionUp }: { element: ReactElement; first: boolean; last: boolean; hasHeader: boolean; hasFooter: boolean; topOfList: boolean; rowKey: string; index: number; onDelete?: (index: number) => void; onMove?: (from: number, to: number) => void; sectionUp?: { current: boolean } }) {
  const { spec, form, editing, selection, onSelect, openRow, reduced } = useContext(ListContext);
  const nav = useNavigation();
  // SwipeActions wraps the row's view.
  const wrapped = element.type === SwipeActions ? (element.props as SwipeActionsProps) : null;
  const view = wrapped ? (flatten(wrapped.children)[0] ?? element) : element;
  const type = view.type;
  const props = view.props as NavigationLinkProps & ButtonProps & { value?: unknown };
  const kind = (type as { listRowKind?: (props: unknown) => ListRowKind }).listRowKind?.(view.props);
  const rowAction = useRef<(() => void) | null>(null);
  const link = type === NavigationLink || kind === "link";
  // A Button with no variant of its own is the row's press.
  const rowButton = type === Button && !props.variant;
  // A Link is a row's press too, opening on release; no chevron.
  const rowLink = type === Link ? (view.props as LinkProps) : null;
  const linkArmed = useRef(false);
  const selecting = editing && !!selection;
  const pressable = selecting || (!!(link || rowButton || rowLink || kind) && !props.disabled && !editing);
  const row = useRef<HTMLDivElement>(null);
  const slide = useRef<HTMLDivElement>(null);
  const highlight = useRef<HTMLSpanElement>(null);
  const action = () => {
    if (selecting) return onSelect?.(rowKey);
    if (kind) rowAction.current?.();
    else if (link) nav?.push(props.value);
    else if (rowLink) linkArmed.current = true;
    else (props.onClick as (() => void) | undefined)?.();
  };
  const claimed = useRef(false);
  const contentId = useId();
  const separatorAnchor = useRef<HTMLElement | null>(null);
  const rowApi = useMemo<ListRowApi>(() => ({ claim: () => void (claimed.current = true), separatorAnchor: (el) => void (separatorAnchor.current = el) }), []);
  const press = usePress(() => row.current, () => highlight.current, pressable, link && !selecting, action);
  // Back on this page, a link's row lets go.
  const depth = nav?.path.length ?? 0;
  const wasDepth = useRef(depth);
  useEffect(() => {
    if (depth < wasDepth.current && press.held.current) press.letGo(POP_FADE);
    wasDepth.current = depth;
  }, [depth, press]);

  // A new row comes up as the rest make room.
  useLayoutEffect(() => {
    if (sectionUp?.current && row.current && !reduced) row.current.animate(keyframes(ROW_MOVE.end, (t) => ({ opacity: 1 - settleLeft(t, ROW_MOVE.w) })), { duration: ROW_MOVE.end, easing: "linear" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const actions: SwipeAction[] = useMemo(() => {
    if (wrapped?.trailing || wrapped?.leading) return [...(wrapped.trailing ?? [])];
    return onDelete ? [{ label: "Delete", destructive: true, icon: editing ? <TrashGlyph size={16} /> : undefined, onClick: () => onDelete(index) }] : [];
  }, [wrapped, onDelete, index, editing]);
  const swipe = useSwipe(() => row.current, () => slide.current, openRow, actions, wrapped?.leading ?? [], editing, rowKey, reduced);

  // In and out of edit mode: the row's parts slide, late.
  const wasEditing = useRef(editing);
  const leadControl = useRef<HTMLSpanElement>(null);
  const trailControl = useRef<HTMLSpanElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (wasEditing.current === editing) return;
    wasEditing.current = editing;
    if (reduced) return;
    const slideIn = (el: HTMLElement | null, dx: number, alpha: boolean) => el?.animate(keyframes(EDIT_MOVE.end, (t) => {
      const left = settleLeft(t, EDIT_MOVE.w, EDIT_MOVE.delay);
      return { transform: `translateX(${(editing ? left : left - 1) * dx}px)`, ...(alpha ? { opacity: editing ? 1 - left : left } : null) };
    }), { duration: EDIT_MOVE.end, easing: "linear" });
    slideIn(contentRef.current, -EDIT_CONTROL.text, false);
    slideIn(leadControl.current, -EDIT_CONTROL.travel, true);
    slideIn(trailControl.current, EDIT_CONTROL.travel, true);
  }, [editing]);

  // A switch or slider row is its label's height, not the control's plus padding. So is a Stepper's, unless its label's hidden.
  const control = type === Switch || (type === Slider && !form) || (type === Stepper && !(view.props as StepperProps).labelHidden);
  const editShift = editing && (onDelete || onMove || selection) ? EDIT_CONTROL.text : 0;
  const leading = leadingOf(view) + spec.inset + editShift;
  // The separators a style draws at a section's ends.
  const edge = spec.edgeSeparators;
  const bottomSep = !last || edge === "full" || edge === "inset" || (edge === "insetNoFooter" && !hasFooter);
  const topSep = first && (edge === "full" || (edge === "inset" && topOfList && !hasHeader));
  const fullWidth = last && edge === "full";
  const sepLeft = fullWidth && !leadingOf(view) ? 0 : leading;
  const inner = kind ? <ListRowAction.Provider value={rowAction}>{view}</ListRowAction.Provider> : link || rowButton || rowLink ? props.children : view;
  const ink = rowLink ? rowLink.tint : rowButton ? (props.destructive ? "var(--glass-list-red)" : spec.plainButtons ? "var(--glass-list-label)" : undefined) : undefined;
  // A default Gauge's separator starts at its centered label, unless a minimum label's further out.
  const gauge = type === Gauge ? (view.props as GaugeProps) : null;
  const centeredLabel = !!gauge && !String(gauge.variant ?? "automatic").startsWith("accessory") && gauge.minimumValueLabel == null && gauge.label != null;
  useLayoutEffect(() => {
    if (!centeredLabel || !row.current) return;
    const el = row.current;
    const place = () => {
      const label = separatorAnchor.current;
      if (!label) return;
      const range = document.createRange();
      range.selectNodeContents(label);
      el.style.setProperty("--glass-list-sep-left", `${range.getBoundingClientRect().left - el.getBoundingClientRect().left}px`);
    };
    place();
    void document.fonts?.ready.then(place);
    const observer = new ResizeObserver(place);
    observer.observe(el);
    return () => observer.disconnect();
  });
  const selected = !!selection?.has(rowKey);
  return (
    <div
      ref={row}
      className="glass-list-row"
      role="listitem"
      data-list="row"
      data-first={first ? "" : undefined}
      data-last={last ? "" : undefined}
      data-link={link ? "" : undefined}
      data-tinted={rowButton || rowLink ? "" : undefined}
      data-control={control ? "" : undefined}
      data-disabled={(link || rowButton || rowLink) && props.disabled ? "" : undefined}
      data-web-link={rowLink ? "" : undefined}
      data-row-key={rowKey}
      style={{ ["--glass-list-sep-left" as string]: `${sepLeft}px`, ["--glass-list-sep-right" as string]: fullWidth ? "0px" : "var(--glass-list-inset-end)", ["--glass-list-row-ink" as string]: ink, ["--glass-list-edit" as string]: `${editShift}px`, ["--glass-list-edit-trail" as string]: editing && onMove ? `${EDIT_CONTROL.chevronRight - 2.33}px` : "0px" }}
      onPointerDownCapture={() => void (claimed.current = false)}
      onPointerDown={(e) => {
        if (claimed.current) return;
        swipe.down(e);
        if (pressable) press.down(e);
      }}
    >
      {swipe.buttons}
      <div ref={slide} className="glass-list-row__slide">
        <span ref={highlight} className="glass-list-row__highlight" />
        <div ref={contentRef} id={contentId} className="glass-list-row__content">
          <ListRowContext.Provider value={rowApi}>{inner}</ListRowContext.Provider>
        </div>
        {rowLink && !selecting ? (
          <a
            className="glass-list-row__hit"
            href={props.disabled ? undefined : rowLink.href}
            target={rowLink.target}
            rel={rowLink.rel}
            draggable={false}
            aria-disabled={props.disabled || undefined}
            aria-label={typeof inner === "string" ? inner : undefined}
            onClick={(e) => {
              const armed = linkArmed.current;
              linkArmed.current = false;
              // A pointer's click counts only when the row's press acted on its release (not cancelled by a scroll or a slide off).
              if (e.detail !== 0 && !armed) return void e.preventDefault();
              openLinkClick(e, { href: rowLink.href, disabled: props.disabled, onOpen: rowLink.onOpen });
            }}
          />
        ) : pressable || link || rowButton ? <button type="button" className="glass-list-row__hit" disabled={props.disabled} onClick={(e) => e.detail === 0 && action()} aria-label={selecting ? (selected ? "Deselect" : "Select") : typeof inner === "string" ? inner : undefined} aria-labelledby={selecting || typeof inner === "string" ? undefined : contentId} /> : null}
        {link ? <Chevron /> : null}
        {editShift ? (
          <span ref={leadControl} className="glass-list-edit-control" style={{ left: spec.margin ? EDIT_CONTROL.x : spec.inset + EDIT_CONTROL.x - 20 }}>
            {selection ? (
              <span className="glass-list-select-circle" data-selected={selected ? "" : undefined} aria-hidden="true">
                {selected ? (
                  <svg viewBox="0 0 26 26" width="100%" height="100%"><path d="M7.5 13.5l3.8 3.8 7.2-8" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                ) : null}
              </span>
            ) : onDelete ? (
              <button type="button" className="glass-list-minus" aria-label="Delete" onPointerDown={(e) => e.stopPropagation()} onClick={() => swipe.openBy(true)}>
                <span />
              </button>
            ) : null}
          </span>
        ) : null}
        {editing && onMove ? (
          <span ref={trailControl} className="glass-list-handle" role="button" aria-label="Reorder" onPointerDown={(e) => reorder(e, row.current, onMove)}>
            <svg viewBox="0 0 21.33 11" width="21.33" height="11" aria-hidden="true"><path d="M0 .83h21.33M0 5.5h21.33M0 10.17h21.33" stroke="currentColor" strokeWidth="1.67" /></svg>
          </span>
        ) : null}
      </div>
      {topSep ? <span className="glass-list-row__sep" data-top="" data-list="separator" style={{ left: edge === "full" ? 0 : spec.inset, right: edge === "full" ? 0 : spec.inset }} /> : null}
      {bottomSep ? <span className="glass-list-row__sep" data-list="separator" /> : null}
    </div>
  );
}

/** Keyframes of a function of time, at even steps. */
const keyframes = (end: number, frame: (t: number) => Keyframe): Keyframe[] => {
  const out: Keyframe[] = [];
  for (let t = 0; t < end; t += 16.67) out.push(frame(t));
  out.push(frame(end));
  return out;
};

/** How a swiped row looked when its action removed it: its ghost goes on looking so. */
const lastLook = new Map<string, HTMLElement>();

/** A removed row: out of the flow where it was, fading as the rest close up over it. */
function RowGhost({ children, onDone, look }: { children: ReactNode; onDone: () => void; look?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const done = useLatest(onDone);
  useLayoutEffect(() => {
    const seen = look ? lastLook.get(look) : undefined;
    if (seen) {
      lastLook.delete(look!);
      el.current!.replaceChildren(seen);
    }
    const anim = el.current!.animate(keyframes(ROW_MOVE.end, (t) => ({ opacity: settleLeft(t, ROW_MOVE.w) })), { duration: ROW_MOVE.end, easing: "linear", fill: "forwards" });
    anim.onfinish = () => done.current();
  }, [done, look]);
  return (
    <div ref={el} className="glass-list-ghost" aria-hidden="true">
      {children}
    </div>
  );
}

const rowsSignature = (children: ReactNode) =>
  flatten(children)
    .map((el) => (el.type === Section ? `[${flatten((el.props as SectionProps).children).map((r) => r.key).join(",")}]` : String(el.key)))
    .join(";");

/** What's in the list changed: everything that moved goes there on the row spring, from where it was. */
function useMoves(root: React.RefObject<HTMLDivElement | null>, signature: string) {
  const tops = useRef(new WeakMap<Element, number>());
  const last = useRef(signature);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const changed = last.current !== signature;
    last.current = signature;
    const y0 = el.getBoundingClientRect().top;
    for (const node of el.querySelectorAll("[data-list=row], [data-list=header], [data-list=footer]")) {
      if (node.closest(".glass-list-ghost")) continue;
      // (Not its transform in flight: where the layout has it.)
      const top = (node as HTMLElement).offsetTop + ((node as HTMLElement).offsetParent as HTMLElement | null ?? el).getBoundingClientRect().top - y0;
      const was = tops.current.get(node);
      tops.current.set(node, top);
      if (changed && was !== undefined && Math.abs(was - top) > 0.5) {
        const d = was - top;
        (node as HTMLElement).animate(keyframes(ROW_MOVE.end, (t) => ({ transform: `translateY(${d * settleLeft(t, ROW_MOVE.w)}px)` })), { duration: ROW_MOVE.end, easing: "linear" });
      }
    }
  });
}

/** A press on the handle: the row lifts, follows the finger, and the rest make way; on release `onMove`. */
function reorder(event: ReactPointerEvent<HTMLElement>, el: HTMLElement | null, onMove?: (from: number, to: number) => void) {
  {
    if (!el || !onMove) return;
    event.preventDefault();
    event.stopPropagation();
    const siblings = [...el.parentElement!.querySelectorAll<HTMLElement>(":scope > .glass-list-row[data-row-key]")];
    const from = siblings.indexOf(el);
    const startY = event.clientY;
    const heights = siblings.map((s) => s.offsetHeight);
    const tops = siblings.map((s) => s.offsetTop);
    let to = from;
    el.dataset.lifted = "";
    const place = (i: number, y: number, moved: boolean) => {
      const s = siblings[i];
      const a = s.animate([{ transform: `translateY(${y}px)` }], { duration: moved ? 260 : 0, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
      return a;
    };
    const move = (e: PointerEvent) => {
      const dy = e.clientY - startY;
      el.style.transform = `translateY(${dy}px)`;
      const center = tops[from] + dy + heights[from] / 2;
      let next = from;
      for (let i = 0; i < siblings.length; i += 1) if (i !== from && center > tops[i] + heights[i] / 2 === i > from && (i > from ? i > next : i < next)) next = i;
      if (next === to) return;
      to = next;
      siblings.forEach((_, i) => {
        if (i === from) return;
        const shift = i > from && i <= to ? -heights[from] : i < from && i >= to ? heights[from] : 0;
        place(i, shift, true);
      });
    };
    const up = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      siblings.forEach((s) => s.getAnimations().forEach((a) => a.cancel()));
      delete el.dataset.lifted;
      el.style.transform = "";
      if (to !== from) onMove(from, to > from ? to + 1 : to);
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
  }
}

export type SwipeAction = { label: string; destructive?: boolean; tint?: string; icon?: ReactNode; onClick?: () => void };
export type SwipeActionsProps = { trailing?: SwipeAction[]; leading?: SwipeAction[]; children?: ReactNode };
/** Wraps a row: swipe it to its buttons; a full swipe takes the outermost. */
export function SwipeActions(_props: SwipeActionsProps): null {
  return null;
}

const swipeListeners = new Set<() => void>();
const swipeBegan = () => swipeListeners.forEach((listener) => listener());

/** The row sliding off its buttons. */
function useSwipe(rowOf: () => HTMLElement | null, slideOf: () => HTMLElement | null, openRow: { current: { close: () => void } | null }, trailing: SwipeAction[], leading: SwipeAction[], editing: boolean, rowKey: string, reduced: boolean) {
  const [side, setSide] = useState<0 | 1 | -1>(0);
  const list = side === -1 ? leading : trailing;
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ x: 0, target: 0, frame: 0, widths: [] as number[], grown: [] as number[], open: 0, commit: false, mode: "idle" as "idle" | "drag" | "open" | "close" | "commit", from: 0, start: 0, fade: 0, fadeStart: 0, down: 0, want: 0 });
  const firedAction = useLatest(list[0]?.onClick);
  const curve = useMemo(() => curveOf(SWIPE.grow), []);

  const paint = useCallback((now: number) => {
    const s = live.current;
    const el = slideOf();
    if (!el) return;
    el.style.transform = s.x ? `translate3d(${s.x}px,0,0)` : "";
    const buttons = host.current ? ([...host.current.children] as HTMLElement[]) : [];
    const sign = s.x < 0 ? -1 : 1;
    const dist = Math.abs(s.x);
    let edge = SWIPE.trailing;
    buttons.forEach((b, i) => {
      const w = s.widths[i] ?? b.offsetWidth;
      s.widths[i] = w;
      const center = edge + w / 2;
      const closing = s.mode === "close" || (s.grown[i] ?? 0) === 0;
      if (dist >= center && !s.grown[i]) s.grown[i] = now;
      const raw = s.grown[i] ? progress(curve, now - s.grown[i]) : 0;
      const scale = s.mode === "close" ? Math.min(raw, Math.pow(dist / Math.max(1, s.open), 1.2)) : closing ? 0 : raw;
      // The first button takes what the row leaves past all of them.
      let width = w;
      let x = edge;
      if (i === 0 && dist > s.open) width = w + dist - s.open;
      if (i > 0 && dist > s.open) x = edge + dist - s.open;
      b.style.width = `${width}px`;
      // (Full swipe: the first takes the row; the rest stay, half gone.)
      b.style.opacity = i > 0 && s.commit ? "0.5" : "";
      b.style.transform = `translate3d(${sign < 0 ? -x : x}px,0,0) scale(${scale.toFixed(4)})`;
      edge += w + SWIPE.gap;
    });
    const f = Math.min(1, (now - s.fadeStart) / SWIPE.rowFade);
    const on = s.mode === "close" ? Math.min(s.fade, dist / Math.max(1, s.open)) : 1 - (1 - s.fade) * (1 - f);
    if (s.mode !== "close") s.fade = Math.max(s.fade, on);
    el.style.setProperty("--glass-list-swipe-on", dist ? on.toFixed(3) : "0");
  }, [curve, slideOf]);

  const stop = useCallback(() => {
    const s = live.current;
    cancelAnimationFrame(s.frame);
    s.frame = 0;
  }, []);
  const run = useCallback(() => {
    const s = live.current;
    if (s.frame) return;
    const tick = (now: number) => {
      s.frame = 0;
      if (s.mode === "open" || s.mode === "close" || s.mode === "commit") {
        const left = reduced ? 0 : s.mode === "close" ? settleLeft(now - s.start, SWIPE.closeW, SWIPE.closeDelay) : settleLeft(now - s.start, SWIPE.openW);
        s.x = s.target + (s.from - s.target) * left;
        if (Math.abs(s.x - s.target) < 0.05) {
          s.x = s.target;
          if (s.mode === "close") {
            s.mode = "idle";
            s.grown = [];
            s.fade = 0;
            paint(now);
            rowOf()?.removeAttribute("data-swiping");
            setSide(0);
            return;
          }
          if (s.mode === "commit") {
            paint(now);
            return;
          }
        }
      }
      // Dragged: on the finger; past the commit point it jumps ahead on a quick spring.
      if (s.mode === "drag") s.x = s.commit || Math.abs(s.x - s.want) > 8 ? s.x + (s.want - s.x) * 0.3 : s.want;
      paint(now);
      s.frame = requestAnimationFrame(tick);
    };
    s.frame = requestAnimationFrame(tick);
  }, [paint, rowOf, reduced]);

  const animateTo = useCallback((target: number, mode: "open" | "close" | "commit") => {
    const s = live.current;
    s.from = s.x;
    s.target = target;
    s.mode = mode;
    s.start = clock();
    run();
  }, [run]);

  const openTotal = useCallback((sgn: number) => {
    const buttons = host.current ? ([...host.current.children] as HTMLElement[]) : [];
    const s = live.current;
    const widths = buttons.map((b) => {
      b.style.width = "";
      return b.offsetWidth;
    });
    s.widths = widths;
    void sgn;
    return widths.reduce((a, w) => a + w, 0) + SWIPE.gap * Math.max(0, widths.length - 1) + SWIPE.trailing + SWIPE.rowGap;
  }, []);

  const closer = useRef({ close: () => {} });
  useLayoutEffect(() => {
    const me = closer.current;
    me.close = () => {
      if (openRow.current === me) openRow.current = null;
      animateTo(0, "close");
    };
  }, [animateTo, openRow]);

  const down = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (!trailing.length && !leading.length)) return;
    if ((event.target as Element).closest?.(".glass-list-handle, .glass-list-minus, .glass-list-swipe-button")) return;
    const s = live.current;
    const x0 = event.clientX;
    const y0 = event.clientY;
    const id = event.pointerId;
    const startX = s.x;
    let dragging = false;
    let lastX = x0;
    let lastT = event.timeStamp;
    let v = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x0;
      if (!dragging) {
        if (Math.abs(e.clientY - y0) > SCROLL_SLOP && Math.abs(e.clientY - y0) > Math.abs(dx)) return finish();
        if (Math.abs(dx) < SWIPE.gate) return;
        const sgn = dx < 0 ? 1 : -1;
        if (sgn === 1 ? !trailing.length : !leading.length) {
          if (!startX) return finish();
        }
        dragging = true;
        swipeBegan();
        if (!startX) setSide(sgn as 1 | -1);
        rowOf()?.setAttribute("data-swiping", "");
        s.mode = "drag";
        s.want = s.x;
        s.fadeStart = clock();
        stop();
        if (openRow.current && openRow.current !== closer.current) openRow.current.close();
        run();
      }
      const dt = Math.max(1, e.timeStamp - lastT);
      v = (e.clientX - lastX) / dt;
      lastX = e.clientX;
      lastT = e.timeStamp;
      if (!s.open && host.current) s.open = openTotal(1);
      const off = startX + dx + (startX ? 0 : dx < 0 ? SWIPE.gate : -SWIPE.gate);
      const W = rowOf()?.offsetWidth ?? 370;
      const dist = Math.abs(off);
      s.commit = dist > W * SWIPE.commit;
      s.want = s.commit ? (off < 0 ? -1 : 1) * W * SWIPE.armed : off;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      finish();
      if (!dragging) return;
      const sgn = s.x < 0 ? -1 : 1;
      const W = rowOf()?.offsetWidth ?? 370;
      if (s.commit) {
        openRow.current = null;
        s.x = sgn * W;
        paint(clock());
        lastLook.set(rowKey, rowOf()!.cloneNode(true) as HTMLElement);
        animateTo(sgn * W, "commit");
        firedAction.current?.();
        return;
      }
      const dist = Math.abs(s.x);
      const open = dist > s.open * SWIPE.openFraction || v * sgn > SWIPE.flick;
      if (open && v * sgn > -SWIPE.flick) {
        animateTo(sgn * s.open, "open");
        openRow.current = closer.current;
      } else {
        closer.current.close();
      }
    };
    const finish = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
  };

  // A minus circle opens it.
  const openBy = (trailingSide: boolean) => {
    setSide(trailingSide ? 1 : -1);
    rowOf()?.setAttribute("data-swiping", "");
    requestAnimationFrame(() => {
      const s = live.current;
      s.open = openTotal(1);
      s.fadeStart = clock();
      animateTo(-s.open, "open");
      openRow.current = closer.current;
    });
  };
  useEffect(() => {
    if (!editing && openRow.current === closer.current) closer.current.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);
  useEffect(() => () => stop(), [stop]);

  const buttons = side ? (
    <div ref={host} className="glass-list-swipe" data-side={side === 1 ? "trailing" : "leading"}>
      {list.map((a) => (
        <button key={a.label} type="button" className="glass-list-swipe-button" onClick={() => { firedAction.current = a.onClick; if (openRow.current === closer.current) openRow.current = null; animateTo(-(rowOf()?.offsetWidth ?? 370), "commit"); a.onClick?.(); }} style={{ background: a.tint ?? (a.destructive ? "var(--glass-list-red)" : "rgb(142, 142, 147)") }}>
          {a.icon}
          {a.label}
        </button>
      ))}
    </div>
  ) : null;
  return { down, openBy, buttons };
}

const fade = (table: readonly (readonly [number, number])[], el: HTMLElement, done?: () => void) => {
  const end = table[table.length - 1][0];
  const anim = el.animate(table.map(([t, v]) => ({ offset: t / end, opacity: v })), { duration: end, easing: "linear", fill: "forwards" });
  if (done) anim.onfinish = done;
  return anim;
};

/**
 * iOS's table-view press: nothing for {@link PRESS_DELAY} while the scroll view waits; then the highlight, at once. A move along the scroll axis ends it at once with no action,
 * and so does a scroll. Off the row it fades, back on it returns; the release on the row acts, the release off it doesn't.
 */
function usePress(rowOf: () => HTMLElement | null, highlightOf: () => HTMLElement | null, enabled: boolean, keepsHeld: boolean, action: () => void) {
  const held = useRef(false);
  const state = useRef<{ end: () => void } | null>(null);
  const actionRef = useLatest(action);
  useEffect(() => () => state.current?.end(), []);
  return useMemo(() => {
    const show = () => {
      const el = highlightOf();
      if (!el) return;
      el.getAnimations().forEach((a) => a.cancel());
      el.style.display = "block";
      el.style.opacity = "1";
    };
    const hide = (table: readonly (readonly [number, number])[]) => {
      const el = highlightOf();
      if (!el) return;
      el.getAnimations().forEach((a) => a.cancel());
      if (el.style.display !== "block") return;
      el.style.opacity = "0";
      const anim = fade(table, el, () => {
        anim.cancel();
        el.style.display = "none";
      });
    };
    const clear = () => {
      const el = highlightOf();
      if (!el) return;
      el.getAnimations().forEach((a) => a.cancel());
      el.style.opacity = "0";
      el.style.display = "none";
    };
    const down = (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!enabled || event.button !== 0 || (event.target as Element).closest?.("button:not(.glass-list-row__hit)")) return;
      state.current?.end();
      const startY = event.clientY;
      const id = event.pointerId;
      const box = rowOf()!.getBoundingClientRect();
      let inside = true;
      let shown = false;
      const timer = window.setTimeout(() => {
        shown = true;
        if (inside) show();
      }, PRESS_DELAY);
      const within = (e: PointerEvent) => e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
      const end = () => {
        clearTimeout(timer);
        swipeListeners.delete(cancel);
        window.removeEventListener("pointermove", move, true);
        window.removeEventListener("pointerup", up, true);
        window.removeEventListener("pointercancel", cancel, true);
        window.removeEventListener("wheel", scrolled, true);
        window.removeEventListener("scroll", scrolled, true);
        state.current = null;
      };
      const cancel = () => {
        end();
        clear();
      };
      const scrolled = () => cancel();
      const move = (e: PointerEvent) => {
        if (e.pointerId !== id) return;
        if (Math.abs(e.clientY - startY) > SCROLL_SLOP) return cancel();
        const now = within(e);
        if (now === inside) return;
        inside = now;
        if (!shown) return;
        if (now) show();
        else hide(RELEASE_FADE);
      };
      const up = (e: PointerEvent) => {
        if (e.pointerId !== id) return;
        end();
        if (!within(e)) return;
        if (keepsHeld) {
          // A link: stays on while its page covers this one.
          held.current = true;
          if (!shown) {
            const el = highlightOf();
            if (el) {
              el.style.display = "block";
              el.style.opacity = "1";
              fade(PUSH_FADE_IN, el);
            }
          }
        } else if (shown) hide(RELEASE_FADE);
        actionRef.current();
      };
      swipeListeners.add(cancel);
      window.addEventListener("pointermove", move, true);
      window.addEventListener("pointerup", up, true);
      window.addEventListener("pointercancel", cancel, true);
      window.addEventListener("wheel", scrolled, { capture: true, passive: true });
      window.addEventListener("scroll", scrolled, { capture: true, passive: true });
      state.current = { end };
    };
    const letGo = (table: readonly (readonly [number, number])[]) => {
      held.current = false;
      hide(table);
    };
    return { down, letGo, held };
  }, [enabled, keepsHeld, rowOf, highlightOf, actionRef]);
}
