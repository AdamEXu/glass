"use client";

import { type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref, type RefObject, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { GlassEffect } from "../GlassEffect";
import { GlassEffectContainer } from "../GlassEffectContainer";
import { glassShadow } from "../container/motion";
import { type DragFrame, DragPhysics, PAD_DRAG, PAD_TAP, padTapBump } from "./dragPhysics";
import { useGlassSettings } from "../GlassProvider";
import type { MeasureText } from "./layout";
import { DUO_SIDEBAR, INTER_ASCENT, inkMatrix, PAD_EDIT, PAD_PAGING, PAD_SIDEBAR, PAD_TOP_BAR, SIDEBAR_MORPH } from "./metrics";
import {
  CheckGlyph,
  type EditBarHandle,
  DoneGlyph,
  type EditState,
  editSettled,
  editState,
  EditTopBar,
  type EditTransition,
  useClock,
  useFrame,
  wrapText,
} from "./PadEdit";
import { glowLevel } from "../container/motion";
import { PAD_LENS_OPTICS } from "./lens";
import { type Insets, type PadMode, padMode, type SidebarLayout, type SidebarRow, sidebarLayout, type TopBarCell, type TopBarLayout, topBarLayout } from "./padLayout";
import { springProgress, springSettled } from "./spring";
import { CopyLayer, FlatGlow, LensLayer, LensShadow, PillFilter, titleImage, useInterMeasure, useLensMaps, useWarmUp, WARM } from "./TabBar";
import type { TabItem, TabViewStyle } from "./TabView";
import { PAD_TAP_DURATION, type Rect, samplePadTap } from "./tapAnimation";
import { SrgbFilter } from "../SrgbFilter";

type Scheme = "light" | "dark";

/**
 * A label's baseline: one ascender below its top. (UIKit lands it ~¼ pt
 * lower in the bar; Chrome rounds SVG baselines to device pixels and ignores
 * sub-pixel transforms of text, so that half pixel stays.)
 */
const baselineOf = (top: number, size: number) => top + size * INTER_ASCENT;

/**
 * The regular-width iPad tab bar: the floating bar at the top or, with
 * `.sidebarAdaptable`, the sidebar, and the glass morph between them.
 */
export function PadTabBar({
  tabs,
  selection,
  onSelect,
  style,
  width,
  height,
  safeArea,
  cellWidths,
  forceSidebar = false,
  customizable = false,
  debugEditing = false,
  sidebarFocus = true,
  content,
}: {
  tabs: TabItem[];
  selection: string | number | undefined;
  onSelect: (value: string | number) => void;
  style: TabViewStyle;
  width: number;
  height: number;
  safeArea: Insets;
  cellWidths?: number[];
  /** The sidebar shown whatever the window's size (the iPhone Duo's opt-in sidebar). */
  forceSidebar?: boolean;
  /** `.tabViewCustomization`: Edit mode from the sidebar's Edit button, or by holding a top-bar cell. */
  customizable?: boolean;
  /** For comparisons with iOS only: start in Edit mode (with the sidebar up). */
  debugEditing?: boolean;
  /** The selected row as a sidebar with focus draws it (blue, a fresh launch), or as one without (a vibrant gray). */
  sidebarFocus?: boolean;
  /** The TabView's content: given its safe-area insets as `--tab-view-inset-*` (useContentInsets). */
  content?: RefObject<HTMLElement | null>;
}) {
  const measure = useInterMeasure();
  const { scheme } = useGlassSettings();
  const mode = forceSidebar ? "sidebar" : (padMode({ width, height }, style) as Exclude<PadMode, "compact">);
  const adaptable = style === "sidebarAdaptable";

  // Whether the sidebar is up. A window crossing the sidebar width resets it, at once (as iPadOS does, live while resizing).
  const [shown, setShown] = useState(mode === "sidebar" || (debugEditing && style === "sidebarAdaptable"));
  const [lastMode, setLastMode] = useState(mode);
  if (lastMode !== mode) {
    setLastMode(mode);
    setShown(mode === "sidebar");
  }
  const docked = mode === "sidebar";
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  // The top bar's page: the index of its first cell (a new window width starts over).
  const [page, setPage] = useState({ first: 0, width });
  const firstVisible = page.width === width ? page.first : 0;
  const [morph, setMorph] = useState<{ kind: "open" | "close"; start: number } | null>(null);
  const [now, setNow] = useState(0);
  const platterGlass = useRef<MorphGlassHandle>(null);

  // Edit mode (`.tabViewCustomization`): tabs unchecked there leave the bar and the sidebar; the bar's items can be reordered.
  const [editing, setEditing] = useState(debugEditing && style === "sidebarAdaptable");
  const [editAnim, setEditAnim] = useState<EditTransition | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const [order, setOrder] = useState<string[] | null>(null);
  // Tabs dragged off the bar: they stay in the sidebar, checked.
  const offBarAtFirst = useMemo<ReadonlySet<string>>(() => new Set(tabs.filter((tab) => tab.defaultVisibility === "hidden" || tab.tabPlacement === "optional").map(tabKey)), [tabs]);
  const [offBarChanges, setOffBar] = useState<ReadonlySet<string> | null>(null);
  const offBar = offBarChanges ?? offBarAtFirst;
  const editBar = useRef<EditBarHandle>(null);
  const [liftedRow, setLiftedRow] = useState<number | null>(null);
  // A row dragged over the list leaves a gap; out of it, it stays dimmed at home.
  const [rowDragOut, setRowDragOut] = useState(false);
  // Each section's rows in the order the user left them, and while one is dragged, as it would drop.
  const [sectionOrder, setSectionOrder] = useState<ReadonlyMap<string, string[]>>(() => new Map());
  const [liveOrder, setLiveOrder] = useState<{ section: string; keys: string[]; inside: boolean } | null>(null);
  // Rows deleted in Edit mode: gone from the list at once, the app told once they've faded.
  const [deleted, setDeleted] = useState<ReadonlySet<string>>(() => new Set());
  const [flashRow, setFlashRow] = useState<number | null>(null);
  // The row under a finger dims, till it lifts or the finger's gone.
  const [pressedRow, setPressedRow] = useState<number | null>(null);
  const frameNow = useFrame([editAnim], (now) => editAnim !== null && !editSettled(editAnim, now));
  const edit = editState(editAnim, editing, frameNow);
  // Edit mode from the sidebar's Edit button, or the top bar's alone (a cell held still): the sidebar keeps out of it.
  const [barOnly, setBarOnly] = useState(false);
  const sidebarEdit: EditState = barOnly ? { rows: 0, bar: edit.bar, indent: 0, chrome: false } : edit;
  // The bar outside Edit mode takes the customization once Edit mode is over (it is hidden till then, and its
  // glass would rasterize on every change).
  const [applied, setApplied] = useState<{ hidden: ReadonlySet<string>; order: string[] | null; offBar: ReadonlySet<string> }>({ hidden, order, offBar });
  const settledOut = !editing && (editAnim === null || editSettled(editAnim, frameNow));
  if (settledOut && (applied.hidden !== hidden || applied.order !== order || applied.offBar !== offBar)) setApplied({ hidden, order, offBar });

  const regular = useMemo(() => tabs.filter((tab) => tab.role !== "search"), [tabs]);
  const search = useMemo(() => tabs.find((tab) => tab.role === "search"), [tabs]);
  // Top bar: a section is one item (its title), ahead of the loose tabs (iPadOS 27.2 puts it first).
  const allTopItems = useMemo(() => topBarItems(regular), [regular]);
  const topItems = useMemo(() => customizedTopItems(regular, applied), [regular, applied]);
  const editItems = useMemo(() => customizedTopItems(regular, { hidden, order, offBar }), [regular, hidden, order, offBar]);
  const editPool = useMemo(() => customizedTopItems(regular, { hidden, order, offBar: NONE }), [regular, hidden, order]);
  const sidebarItems = useMemo(() => [...regular, ...(search ? [search] : [])], [regular, search]);

  const bar = useMemo(
    () =>
      measure
        ? topBarLayout(
            topItems.map((item) => ({ title: item.title, badge: badgeText(item.badge) })),
            { toggle: adaptable, search: Boolean(search) },
            { width },
            safeArea.top,
            measure,
            firstVisible,
            cellWidths ? topItems.map((item, i) => comparisonWidth(cellWidths, topItems, allTopItems, item, i)) : undefined,
          )
        : null,
    [measure, topItems, allTopItems, adaptable, search, width, safeArea.top, cellWidths, firstVisible],
  );
  // The pages a page button leads to: their bars' glass is rasterized ahead (hidden), so paging does not stall.
  const neighbors = useMemo(() => {
    if (!bar || !measure) return [];
    return [bar.nextPage, bar.previousPage]
      .filter((first): first is number => first !== null)
      .map(
        (first) =>
          topBarLayout(
            topItems.map((item) => ({ title: item.title, badge: badgeText(item.badge) })),
            { toggle: adaptable, search: Boolean(search) },
            { width },
            safeArea.top,
            measure,
            first,
            cellWidths ? topItems.map((item, i) => comparisonWidth(cellWidths, topItems, allTopItems, item, i)) : undefined,
          ).platter,
      )
      .filter((rect) => rect.width !== bar.platter.width);
  }, [bar, measure, topItems, allTopItems, adaptable, search, width, safeArea.top, cellWidths]);
  const sideItems = useMemo(
    () => sidebarItems.map((tab) => ({ title: tab.title, badge: badgeText(tab.badge), section: tab.section, lines: measure ? titleLines(tab, measure) : undefined })),
    [sidebarItems, measure],
  );
  const listOrder = useMemo(() => {
    const present = sidebarItems.map((_, i) => i).filter((i) => !deleted.has(tabKey(sidebarItems[i])));
    const out = [...present];
    const sections = new Set(present.map((i) => sidebarItems[i].section).filter(Boolean) as string[]);
    for (const section of sections) {
      const keys = liveOrder?.section === section ? liveOrder.keys : sectionOrder.get(section);
      if (!keys) continue;
      const places = out.map((index, at) => (sidebarItems[index].section === section ? at : -1)).filter((at) => at >= 0);
      const rank = (index: number) => {
        const at = keys.indexOf(tabKey(sidebarItems[index]));
        return at < 0 ? keys.length : at;
      };
      const members = places.map((at) => out[at]).sort((a, b) => rank(a) - rank(b));
      places.forEach((at, k) => (out[at] = members[k]));
    }
    return out;
  }, [sidebarItems, deleted, liveOrder, sectionOrder]);
  const sideNormal = useMemo(
    () =>
      sidebarLayout(sideItems, { height }, safeArea.top, docked, collapsed, false, (index) => hidden.has(tabKey(sidebarItems[index])), forceSidebar ? "duo" : "pad", listOrder),
    [sideItems, sidebarItems, height, safeArea.top, docked, collapsed, hidden, forceSidebar, listOrder],
  );
  const sideEdit = useMemo(
    () => sidebarLayout(sideItems, { height }, safeArea.top, docked, collapsed, true, undefined, forceSidebar ? "duo" : "pad", listOrder),
    [sideItems, height, safeArea.top, docked, collapsed, forceSidebar, listOrder],
  );
  const laidOut = edit.rows === 0 ? sideNormal : edit.rows === 1 ? sideEdit : mixSidebar(sideNormal, sideEdit, edit.rows);
  const moved = useRowMotion(laidOut, (index) => (sidebarItems[index] ? tabKey(sidebarItems[index]) : ""), (index) => sidebarItems[index]?.section, edit.rows === 0 || edit.rows === 1);
  const scroller = useSidebarScroll(laidOut, height);
  const side = useMemo(() => scrolled(moved, scroller.y), [moved, scroller.y]);
  const latestSide = useRef({ side, sideEdit, liveOrder, listOrder });
  useLayoutEffect(() => {
    latestSide.current = { side, sideEdit, liveOrder, listOrder };
  });

  // A tab unchecked in Edit mode cannot stay selected once it is done.
  useEffect(() => {
    if (editing || selection === undefined) return;
    const tab = sidebarItems.find((t) => t.value === selection);
    const first = sidebarItems.find((t) => !hidden.has(tabKey(t)));
    if (tab && hidden.has(tabKey(tab)) && first) onSelect(first.value);
  }, [editing, hidden, selection, sidebarItems, onSelect]);

  const editBarItems = useMemo(
    () =>
      editItems.map((item, i) => ({
        key: item.key,
        title: item.title,
        badge: badgeText(item.badge),
        cellWidth: cellWidths ? comparisonWidth(cellWidths, editItems, allTopItems, item, i) : undefined,
        fixed: item.fixed,
      })),
    [editItems, cellWidths, allTopItems],
  );
  const editPoolItems = useMemo(
    () =>
      editPool.map((item, i) => ({
        key: item.key,
        title: item.title,
        badge: badgeText(item.badge),
        cellWidth: cellWidths ? comparisonWidth(cellWidths, editPool, allTopItems, item, i) : undefined,
        fixed: item.fixed,
      })),
    [editPool, cellWidths, allTopItems],
  );

  const editControls: EditControls = {
    available: customizable,
    state: sidebarEdit,
    checked: (index) => !hidden.has(tabKey(sidebarItems[index])),
    selectionFocus: sidebarFocus && !forceSidebar,
    liftedRow,
    pressRow: (index, frame, contents, onHandle, event) => {
      const tab = sidebarItems[index];
      const key = allTopItems.find((item) => item.values.includes(tab.value as never))?.key ?? tabKey(tab);
      editBar.current?.pressRow({ index, key, frame, contents, onHandle, noBar: tab.tabPlacement === "sidebarOnly", title: tab.title, pans: scroller.max > 0 }, event);
    },
    flashRow,
    pressedRow,
    press: (index) => {
      setPressedRow(index);
      const clear = () => {
        setPressedRow(null);
        window.removeEventListener("pointerup", clear);
        window.removeEventListener("pointercancel", clear);
      };
      window.addEventListener("pointerup", clear);
      window.addEventListener("pointercancel", clear);
    },
    deleteRow: (index) => {
      const tab = sidebarItems[index];
      setDeleted((last) => new Set(last).add(tabKey(tab)));
      window.setTimeout(() => tab.sidebarItem?.onDelete?.(), PAD_EDIT.deleteMs);
    },
    scroller,
    rowDragOut,
    takeRowClick: () => editBar.current?.takeRowClick() ?? false,
    enter: (time) => {
      setBarOnly(false);
      setEditing(true);
      setEditAnim({ kind: "enter", start: Math.min(time, performance.now()) });
    },
    exit: (time) => {
      setEditing(false);
      setEditAnim({ kind: "exit", start: Math.min(time, performance.now()) });
    },
    reset: () => {
      setHidden(new Set());
      setOrder(null);
      setOffBar(null);
      setSectionOrder(new Map());
    },
    toggle: (index) =>
      setHidden((last) => {
        const next = new Set(last);
        const key = tabKey(sidebarItems[index]);
        if (!next.delete(key)) next.add(key);
        return next;
      }),
  };

  const toggle = (open: boolean, touchTime: number) => {
    // From the touch-down (an event's timeStamp; never later than now).
    const start = Math.min(touchTime, performance.now());
    setShown(open);
    setMorph({ kind: open ? "open" : "close", start });
    setNow(performance.now());
  };

  useEffect(() => {
    if (!morph) return;
    let frame = 0;
    const tick = (time: number) => {
      flushSync(() => setNow(time));
      if (morphDone(morph.kind, time - morph.start)) setMorph(null);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [morph]);

  // The content's safe area: a docked sidebar takes its width from the leading side (an overlaid one covers the
  // content instead), and the top is below the top bar while it shows, else the window's own (iPadOS 27.2).
  const insets = bar
    ? { top: shown ? safeArea.top : bar.platter.y + bar.platter.height + CONTENT_BELOW_BAR, left: docked && shown ? side.panel.x + side.panel.width : 0, right: 0, bottom: safeArea.bottom }
    : null;
  useContentInsets(content, insets, lastMode === mode ? morph?.start ?? null : null);

  if (!bar || !measure) return null;
  const topSelected = topItems.findIndex((item) => item.values.includes(selection as never));
  const sidebarSelected = sidebarItems.findIndex((tab) => tab.value === selection);
  const overlay = !docked;
  const geometry = morph ? morphGeometry(morph.kind, now - morph.start, bar.platter, side.panel) : null;
  const state = geometry ?? (shown ? SIDEBAR_STATE : BAR_STATE);
  const sidebarVisible = shown || morph !== null;
  // Over the content: the sidebar's scrim (portrait) and Edit mode's dim, which takes its place.
  const scrim = overlay && sidebarVisible ? SIDEBAR_MORPH.scrim[scheme] * state.scrim : 0;
  const dim = scrim + (PAD_EDIT.dim[scheme] - scrim) * edit.bar;
  // The bar alone in Edit mode: its glass is the Edit bar's from the start (the same platter), its ink cross-fades.
  const barEditing = barOnly && (editing || edit.bar > 0);
  const holdToEdit = (time: number) => {
    setBarOnly(true);
    setEditing(true);
    // The bar's spring starts at the hold.
    setEditAnim({ kind: "enter", start: time - PAD_EDIT.enter.bar.delay });
  };
  const endBarEdit = (time: number) => {
    setEditing(false);
    setEditAnim({ kind: "exit", start: time - PAD_EDIT.tapExitLead });
  };

  return (
    <>
      {(overlay && sidebarVisible) || edit.bar > 0 ? (
        <div
          className="pad-sidebar__scrim"
          style={{ opacity: dim }}
          // On release over it, as iOS: a press dragged away from it doesn't dismiss.
          onClick={
            barEditing && editing
              ? (event) => endBarEdit(Math.min(event.timeStamp, performance.now()))
              : morph || editing || !overlay
                ? undefined
                : (event) => toggle(false, event.timeStamp)
          }
        />
      ) : null}
      <MorphGlass
        ref={platterGlass}
        bar={bar.platter}
        panel={side.panel}
        state={barEditing ? { ...state, barGlass: 0 } : state}
        adaptable={adaptable}
        scheme={scheme}
        variant={side.variant}
      />
      {neighbors.map((rect) => (
        <GlassEffect
          key={`${rect.x}:${rect.width}`}
          width={rect.width}
          height={rect.height}
          className="pad-fade"
          scales
          style={{ position: "absolute", left: rect.x, top: rect.y, visibility: "hidden" }}
        />
      ))}
      {adaptable || docked ? (
        // One instance throughout (its glass buttons would otherwise rebuild their maps mid-morph),
        // clipped to the morph's rect while it runs, hidden while the bar shows.
        <div
          className="pad-sidebar__morph-clip"
          style={
            geometry
              ? { left: geometry.rect.x, top: geometry.rect.y, width: geometry.rect.width, height: geometry.rect.height, borderRadius: geometry.radius }
              : { left: side.panel.x, top: side.panel.y, width: side.panel.width, height: side.panel.height, visibility: shown ? "visible" : "hidden" }
          }
        >
          <div style={{ position: "absolute", left: side.panel.x - (geometry ? geometry.rect.x : side.panel.x), top: side.panel.y - (geometry ? geometry.rect.y : side.panel.y) }}>
            <SidebarContents
              side={side}
              items={sidebarItems}
              selected={sidebarSelected}
              scheme={scheme}
              measure={measure}
              alpha={geometry ? geometry.sidebarInk : shown ? 1 : 0}
              edit={editControls}
              onHide={shown && !geometry ? (time) => toggle(false, time) : undefined}
            />
          </div>
        </div>
      ) : null}
      {geometry ? (
        <div className="pad-sidebar__morph-clip" style={{ left: geometry.rect.x, top: geometry.rect.y, width: geometry.rect.width, height: geometry.rect.height, borderRadius: geometry.radius }}>
          {/* The bar's ink rides with the capsule sideways, at the bar's height. */}
          <TopBarInk
            bar={bar}
            items={topItems}
            selected={topSelected}
            search={search}
            scheme={scheme}
            origin={{ x: bar.platter.x, y: geometry.rect.y }}
            style={{ opacity: geometry.barInk, filter: geometry.barInk < 1 ? `blur(${SIDEBAR_FADE.barBlur * (1 - geometry.barInk)}px)` : undefined }}
          />
        </div>
      ) : shown ? (
        <Sidebar
          side={side}
          items={sidebarItems}
          selected={sidebarSelected}
          onSelect={(index, time) => {
            onSelect(sidebarItems[index].value);
            // Over the content (opened from the top bar), choosing a tab also closes the sidebar.
            if (overlay) toggle(false, time);
          }}
          onToggleSection={(title) =>
            setCollapsed((last) => {
              const next = new Set(last);
              if (!next.delete(title)) next.add(title);
              return next;
            })
          }
          edit={editControls}
          scheme={scheme}
        />
      ) : (
        <TopBar
          bar={bar}
          items={topItems}
          selected={topSelected}
          search={search}
          scheme={scheme}
          glass={false}
          swellRef={platterGlass}
          swellSuppressed={Boolean(geometry)}
          onSelect={(index) => onSelect(topItems[index].values[0])}
          onSearch={search ? () => onSelect(search.value) : undefined}
          onToggle={adaptable ? (time) => toggle(true, time) : undefined}
          onToggleHold={
            adaptable && customizable
              ? (time) => {
                  toggle(true, time);
                  editControls.enter(time);
                }
              : undefined
          }
          onPage={(first) => setPage({ first, width })}
          onHold={customizable ? holdToEdit : undefined}
          fade={barEditing ? 1 - edit.bar : 1}
        />
      )}
      {/* Mounted (hidden) whenever Edit mode can come, so its glass is ready before the click. */}
      {measure ? (
        <EditTopBar
          ref={editBar}
          items={editBarItems}
          pool={editPoolItems}
          sidebarWidth={side.panel.width}
          search={Boolean(search)}
          width={width}
          safeTop={safeArea.top}
          measure={measure}
          scheme={scheme}
          appear={edit.bar}
          glassAppear={barEditing ? 1 : edit.bar}
          onDrop={(next, left) => {
            setOrder(left ? [...next, left] : next);
            setOffBar((last) => {
              const updated = new Set(last ?? offBarAtFirst);
              if (left) updated.add(left);
              else for (const key of next) updated.delete(key);
              return updated;
            });
          }}
          onRowLift={setLiftedRow}
          rowFrame={(index) => {
            const row = latestSide.current.side.rows.find((r) => r.kind === "tab" && r.index === index);
            return row ? row.frame : null;
          }}
          onRowMove={(index, x, y) => {
            const { sideEdit: list } = latestSide.current;
            const section = sidebarItems[index].section;
            const out = x > list.panel.width + PAD_EDIT.drag.capsuleAfter;
            setRowDragOut(out);
            if (out || !section) {
              setLiveOrder(null);
              return;
            }
            // Among its own section's rows only: past them it waits at the end, and a drop there goes home (iOS refuses other sections).
            const ly = y + scroller.y;
            const rows = list.rows.filter((r): r is Extract<SidebarRow, { kind: "tab" }> => r.kind === "tab" && sidebarItems[r.index].section === section);
            const others = rows.filter((r) => r.index !== index);
            let slot = 0;
            for (const r of others) if (ly > r.frame.y + r.frame.height / 2) slot++;
            const keys = others.map((r) => tabKey(sidebarItems[r.index]));
            const firstKeptAtTop = others.filter((r) => sidebarItems[r.index].sidebarItem?.fixedInSection).length;
            keys.splice(Math.max(slot, firstKeptAtTop), 0, tabKey(sidebarItems[index]));
            const inside = rows.length > 0 && ly > rows[0].frame.y - 24 && ly < rows[rows.length - 1].frame.y + rows[rows.length - 1].frame.height + 24;
            setLiveOrder((last) => (last && last.inside === inside && last.keys.join() === keys.join() ? last : { section, keys, inside }));
          }}
          onRowDrop={(index, committed) => {
            const live = latestSide.current.liveOrder;
            setRowDragOut(false);
            const landsInList = committed && live?.inside;
            if (landsInList) setSectionOrder((last) => new Map(last).set(live.section, live.keys));
            setLiveOrder(null);
            // Refused: it goes home and flashes. A drop that takes just lands (iOS 27.2).
            if (landsInList) return;
            setFlashRow(index);
            window.setTimeout(() => setFlashRow(null), PAD_EDIT.flashMs);
          }}
          onPan={(event) => {
            setPressedRow(null);
            scroller.pan(event);
          }}
        />
      ) : null}
    </>
  );
}

/** Comparison widths (`cellWidths`): as iOS laid out the cells shown (a dump), else per item of the full list. */
function comparisonWidth(widths: number[], shown: TopItem[], all: TopItem[], item: TopItem, position: number) {
  return widths.length === shown.length ? widths[position] : widths[all.findIndex((full) => full.key === item.key)];
}

/** The top bar's items with a customization applied: unchecked tabs left out, the rest in the order given. */
const NONE: ReadonlySet<string> = new Set();

function customizedTopItems(regular: TabItem[], custom: { hidden: ReadonlySet<string>; order: string[] | null; offBar: ReadonlySet<string> }) {
  const shown = topBarItems(regular.filter((tab) => !custom.hidden.has(tabKey(tab)) && tab.tabPlacement !== "sidebarOnly")).filter((item) => !custom.offBar.has(item.key));
  const order = custom.order;
  if (!order) return shown;
  const rank = (item: TopItem) => (order.includes(item.key) ? order.indexOf(item.key) : order.length + shown.indexOf(item));
  return [...shown].sort((a, b) => rank(a) - rank(b));
}

/** A glass button's label top: centered (UIKit's 20.5 pt label in a 44 pt button sits 11.5 down). */
const labelTop = (button: Rect) => 11.5 + (button.height - 44) / 2;

/** Hidden (and so free to draw) unless `shown`. */
const shownIf = (shown: boolean): CSSProperties => (shown ? {} : { visibility: "hidden" });

/** A tab's identity across customizations: `.customizationID`, or its title. */
const tabKey = (tab: TabItem) => tab.customizationId ?? tab.title;

/** Content below the top bar starts this far under its platter (pt; iPadOS 27.2: the safe area's top is 96 for a bar ending at 76). */
const CONTENT_BELOW_BAR = 20;

/**
 * The content's insets follow the bars: when the sidebar opens or closes they
 * spring there with it (critically damped, ω = 20/s, i.e. response ~0.31 s:
 * fit to a docked sidebar's content sliding, iPadOS 27.2), from `start` (the
 * toggle's touch-down); a new layout (a resize) moves them at once. Written as
 * CSS custom properties on `content`, every frame, without re-rendering it.
 */
function useContentInsets(content: RefObject<HTMLElement | null> | undefined, target: Insets | null, start: number | null) {
  const state = useRef<{ from: Insets; to: Insets; start: number } | null>(null);
  const key = target ? `${target.top},${target.left},${target.right},${target.bottom}` : "";
  useLayoutEffect(() => {
    const element = content?.current;
    if (!element || !target) return;
    const written = new Map<string, string>();
    const write = (insets: Insets) => {
      for (const side of ["top", "left", "right", "bottom"] as const) {
        const value = `${insets[side]}px`;
        if (written.get(side) === value) continue;
        element.style.setProperty(`--tab-view-inset-${side}`, value);
        written.set(side, value);
      }
    };
    const last = state.current;
    if (!last || start === null) {
      state.current = { from: target, to: target, start: 0 };
      write(target);
      return;
    }
    // From where the insets are now (an interrupted spring continues from its current value).
    const at = (time: number, s: { from: Insets; to: Insets; start: number }): Insets => {
      const t = Math.max(0, time - s.start) / 1000;
      const k = (1 + CONTENT_SPRING * t) * Math.exp(-CONTENT_SPRING * t);
      return { top: s.to.top + (s.from.top - s.to.top) * k, left: s.to.left + (s.from.left - s.to.left) * k, right: s.to.right + (s.from.right - s.to.right) * k, bottom: s.to.bottom + (s.from.bottom - s.to.bottom) * k };
    };
    const now = performance.now();
    state.current = { from: at(now, last), to: target, start };
    let frame = 0;
    const tick = (time: number) => {
      const s = state.current!;
      write(at(time, s));
      if (time - s.start < CONTENT_SETTLE) frame = requestAnimationFrame(tick);
      else write(s.to);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // The key holds the target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, content]);
}

/** The content insets' spring (rad/s; critically damped) and when it is taken as settled (ms). */
const CONTENT_SPRING = 20;
const CONTENT_SETTLE = 600;

/** Edit mode's state and actions, for the sidebar's contents and its hit targets. */
type EditControls = {
  /** The row a drag has lifted (dimmed where it is), and a press on a shown row, for the bar to run the drag. */
  liftedRow: number | null;
  selectionFocus: boolean;
  pressRow: (index: number, frame: Rect, contents: ReactNode, onHandle: boolean, event: ReactPointerEvent<HTMLElement>) => void;
  /** The row just dropped: it flashes dark as it lands. */
  flashRow: number | null;
  pressedRow: number | null;
  press: (index: number) => void;
  deleteRow: (index: number) => void;
  scroller: ReturnType<typeof useSidebarScroll>;
  rowDragOut: boolean;
  takeRowClick: () => boolean;
  /** `.tabViewCustomization`: without it there is no Edit button and no hold-to-customize. */
  available: boolean;
  state: EditState;
  /** Whether the tab at a sidebar index is shown (checked). */
  checked: (index: number) => boolean;
  enter: (time: number) => void;
  exit: (time: number) => void;
  reset: () => void;
  toggle: (index: number) => void;
};

const rowKey = (row: SidebarRow, keyOf: (index: number) => string) => (row.kind === "tab" ? `tab:${keyOf(row.index)}` : `header:${row.title}`);

/**
 * The list's changes animated from what was last drawn: rows making room for a drag, a deleted row fading as the rest close up, a section's rows
 * sliding up under its header as it collapses (and its chevron turning first, iOS's ~100 ms against the rows' ~300).
 */
function useRowMotion(side: SidebarLayout, keyOf: (index: number) => string, sectionOf: (index: number) => string | undefined, active: boolean): SidebarLayout {
  const p = PAD_EDIT.listSpring;
  const signature = side.rows.map((row) => `${rowKey(row, keyOf)}:${row.frame.y}:${row.kind === "header" ? row.collapsed : ""}`).join("|");
  const drawn = useRef(new Map<string, SidebarRow>());
  const [anim, setAnim] = useState<{ from: Map<string, SidebarRow>; start: number } | null>(null);
  const last = useRef(signature);
  useLayoutEffect(() => {
    if (last.current === signature) return;
    last.current = signature;
    if (active && drawn.current.size) setAnim({ from: new Map(drawn.current), start: performance.now() });
    // Only a new layout starts one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  const running = (time: number) => anim !== null && !springSettled(time - anim.start, p.response, p.damping);
  const now = useFrame([anim], running);
  const live = anim !== null && active && running(now) ? anim : null;
  const t = live ? springProgress(now - live.start, p.response, p.damping) : 1;
  const out: SidebarRow[] = side.rows.map((row) => {
    const from = live?.from.get(rowKey(row, keyOf));
    if (!live) return row.kind === "header" ? { ...row, turn: row.collapsed ? 1 : 0 } : row;
    const turnTo = row.kind === "header" && row.collapsed ? 1 : 0;
    const turn = Math.min(1, (now - live.start) / PAD_EDIT.chevronMs);
    if (!from) {
      // Coming in: down from the header above, as the block they're in.
      const block = side.rows.filter((r) => !live.from.has(rowKey(r, keyOf))).reduce((sum, r) => sum + r.frame.height, 0);
      const dy = -block * (1 - t);
      return { ...row, frame: { ...row.frame, y: row.frame.y + dy }, titleY: row.titleY + dy, alpha: t * (row.kind === "tab" ? (row.alpha ?? 1) : 1) } as SidebarRow;
    }
    const dy = (from.frame.y - row.frame.y) * (1 - t);
    const base = { ...row, frame: { ...row.frame, y: row.frame.y + dy }, titleY: row.titleY + dy };
    if (row.kind !== "header") return base as SidebarRow;
    const fromTurn = from.kind === "header" ? (from.turn ?? (from.collapsed ? 1 : 0)) : turnTo;
    return { ...base, turn: fromTurn + (turnTo - fromTurn) * turn } as SidebarRow;
  });
  if (live) {
    // Leaving: fading where they are (a delete), or sliding up too with several at once (a collapse).
    const keys = new Set(side.rows.map((row) => rowKey(row, keyOf)));
    // (A row whose index no longer names its tab left with its list: the app swapped its tabs.)
    const gone = [...live.from].filter(([key, row]) => !keys.has(key) && rowKey(row, keyOf) === key).map(([, row]) => row);
    const block = gone.length > 1 ? gone.reduce((sum, r) => sum + r.frame.height, 0) : 0;
    for (const row of gone) {
      if (row.kind !== "tab") continue;
      const dy = -block * t;
      out.unshift({ ...row, frame: { ...row.frame, y: row.frame.y + dy }, titleY: row.titleY + dy, alpha: (row.alpha ?? 1) * (1 - t), gone: true });
    }
  }
  useLayoutEffect(() => {
    if (!live) {
      drawn.current = new Map(out.map((row) => [rowKey(row, keyOf), row]));
      return;
    }
    const keys = new Set(side.rows.map((row) => rowKey(row, keyOf)));
    drawn.current = new Map(out.filter((row) => keys.has(rowKey(row, keyOf))).map((row) => [rowKey(row, keyOf), row]));
  });
  // A row sliding under its section's header goes as it reaches it (iOS clips it there).
  const bottoms = new Map(out.flatMap((row) => (row.kind === "header" ? [[row.title, row.frame.y + row.frame.height] as const] : [])));
  const clipped = out.map((row) => {
    if (!live || row.kind !== "tab") return row;
    const section = sectionOf(row.index);
    const bottom = section ? bottoms.get(section) : undefined;
    if (bottom === undefined || row.frame.y >= bottom) return row;
    const shown = Math.max(0, Math.min(1, (row.frame.y + row.frame.height - bottom) / row.frame.height));
    return { ...row, alpha: Math.round((row.alpha ?? 1) * shown * 10) / 10 };
  });
  return { ...side, rows: clipped };
}

/** `side` with its rows and hint scrolled up by `y`. */
function scrolled(side: SidebarLayout, y: number): SidebarLayout {
  if (y === 0) return side;
  return {
    ...side,
    hint: { ...side.hint, y: side.hint.y - y },
    rows: side.rows.map((row) => ({ ...row, frame: { ...row.frame, y: row.frame.y - y }, titleY: row.titleY - y })),
  };
}

/** The sidebar's list when it's taller than the window: the wheel, or a finger on it (a row's body, unless it's a drag), with some momentum. */
function useSidebarScroll(side: SidebarLayout, height: number) {
  const bottom = Math.max(0, ...side.rows.map((row) => row.frame.y + row.frame.height));
  const max = Math.max(0, bottom + PAD_EDIT.listBottom - height);
  const [raw, setY] = useState(0);
  const y = Math.min(raw, max);
  const state = useRef({ y, max });
  useLayoutEffect(() => {
    state.current = { y, max };
  });
  const momentum = useRef(0);
  const set = (next: number) => setY(Math.max(0, Math.min(state.current.max, next)));
  const follow = (pointerId: number, fromY: number) => {
    const start = state.current.y;
    let lastY = fromY;
    let lastT = performance.now();
    let v = 0;
    const move = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      const dt = Math.max(1, event.timeStamp - lastT);
      v = 0.7 * ((lastY - event.clientY) / dt) + 0.3 * v;
      lastY = event.clientY;
      lastT = event.timeStamp;
      set(start + fromY - event.clientY);
    };
    const end = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      let t0 = performance.now();
      const glide = (time: number) => {
        const dt = time - t0;
        t0 = time;
        v *= Math.exp(-dt / 325);
        if (Math.abs(v) < 0.02) return;
        set(state.current.y + v * dt);
        momentum.current = requestAnimationFrame(glide);
      };
      momentum.current = requestAnimationFrame(glide);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };
  const suppress = useRef(false);
  return {
    y,
    max,
    onWheel: (event: { deltaY: number }) => set(state.current.y + event.deltaY),
    /** A finger on the list (not on a draggable row): a pan once it goes up or down. */
    press: (event: ReactPointerEvent<HTMLElement>) => {
      cancelAnimationFrame(momentum.current);
      if (event.pointerType !== "touch" || state.current.max === 0) return;
      const { pointerId, clientY } = event;
      const watch = (move: PointerEvent) => {
        if (move.pointerId !== pointerId) return;
        if (Math.abs(move.clientY - clientY) < PAD_EDIT.drag.start * 2) return;
        stop();
        suppress.current = true;
        follow(pointerId, move.clientY);
      };
      const stop = () => {
        window.removeEventListener("pointermove", watch);
        window.removeEventListener("pointerup", stop);
        window.removeEventListener("pointercancel", stop);
      };
      window.addEventListener("pointermove", watch);
      window.addEventListener("pointerup", stop);
      window.addEventListener("pointercancel", stop);
    },
    pan: (event: PointerEvent) => {
      cancelAnimationFrame(momentum.current);
      follow(event.pointerId, event.clientY);
    },
    /** The click a pan's lift would make isn't one. */
    takeClick: () => {
      const taken = suppress.current;
      suppress.current = false;
      return taken;
    },
  };
}

/** The sidebar part way between its normal layout and Edit mode's: rows move, unchecked ones fade. */
function mixSidebar(normal: SidebarLayout, edit: SidebarLayout, t: number): SidebarLayout {
  const lerp = (a: number, b: number) => a + (b - a) * t;
  const rows = edit.rows.map((row) => {
    const from = normal.rows.find((r) => r.kind === row.kind && (row.kind === "tab" ? r.kind === "tab" && r.index === row.index : r.kind === "header" && r.title === row.title));
    if (!from) return row.kind === "tab" ? { ...row, alpha: t } : row;
    return { ...row, frame: { ...row.frame, y: lerp(from.frame.y, row.frame.y) }, titleY: lerp(from.titleY, row.titleY) };
  });
  return { ...edit, rows };
}

type TopItem = { key: string; title: string; badge?: number | string; values: (string | number)[]; fixed?: boolean };

/**
 * What a tab's row has in Edit mode, as iOS 27.2 draws it (`-demo probe`, `-demo photosprobe`):
 * disabled: bare; default: checkmark and capsule; reorderable: capsule alone; reorderable and pinned, sidebarOnly or in a sidebarOnly section: bare;
 * UIKit's `.optional` keeps the capsule there.
 * Only rows in a section have a handle.
 */
function rowKind(tab: TabItem) {
  const behavior = tab.customizationBehavior ?? "automatic";
  const handle = Boolean(tab.section) && !tab.sidebarItem?.fixedInSection;
  if (behavior === "disabled") return { check: false, capsule: false, handle, draggable: false };
  if (behavior === "reorderable") {
    const inBarToo = tab.tabPlacement === "optional" || ((!tab.tabPlacement || tab.tabPlacement === "automatic") && tab.sectionPlacement !== "sidebarOnly");
    return { check: false, capsule: inBarToo, handle, draggable: true };
  }
  return { check: true, capsule: true, handle, draggable: true };
}

/** A two-line tab's title, wrapped as its row is outside and in Edit mode. */
function titleLines(tab: TabItem, measure: MeasureText) {
  if (!tab.sidebarItem?.wraps) return undefined;
  const m = PAD_SIDEBAR;
  const e = PAD_EDIT;
  const lead = rowKind(tab).check || tab.sidebarItem.onDelete ? e.indent : 0;
  const wrap = (limit: number, x: number) => wrapText(tab.title, limit - x, (line) => measure(line, m.titleWeight, m.titleSize)).slice(0, 2);
  return {
    rest: wrap(tab.sidebarItem.locked ? e.titleLimit.lockRest : e.titleLimit.rest, m.titleX),
    edit: wrap(tab.sidebarItem.locked ? e.titleLimit.lockEdit : e.titleLimit.handle, m.titleX + lead),
  };
}

function topBarItems(tabs: TabItem[]): TopItem[] {
  const sections: TopItem[] = [];
  const loose: TopItem[] = [];
  for (const tab of tabs) {
    if (tab.section && tab.sectionPlacement !== "sidebarOnly") {
      const group = sections.find((item) => item.title === tab.section);
      if (group) group.values.push(tab.value);
      else sections.push({ key: `section:${tab.section}`, title: tab.section, values: [tab.value] });
    } else {
      loose.push({ key: tabKey(tab), title: tab.title, badge: tab.badge, values: [tab.value], fixed: tab.customizationBehavior === "disabled" });
    }
  }
  return [...sections, ...loose];
}

function badgeText(badge: number | string | undefined) {
  return badge === undefined || badge === 0 || badge === "" ? undefined : String(badge);
}

/* ------------------------------------------------------------------------------------------------
 * Top bar
 * --------------------------------------------------------------------------------------------- */

/** The bar toggle's glyph under a finger (iOS dims it; the bar swells as under a page button). */
const PAD_TOGGLE_PRESSED = 0.55;

/** How far off a glass button a press still counts on release (pt): the sidebar's Hide Sidebar acts 50 from its center and not 60 (iOS 27.2, tools/stretch/padtoggle.py). */
const BUTTON_SLOP = 30;

/** How far from its center a press of the top bar's sidebar toggle still acts on release (pt). */
const TOGGLE_REACH = { x: 100, y: 84 };

/** A touch on the iPad top bar that strays less than this (pt) counts as still (a hold customizes the bar). */
const TOUCH_SLOP = 10;
/** The iPad lens's shadow (pt), fit like the phone's (tools/scratch/pad_ratio.py, over white around and below it, 1.5 levels rms). */
const ZERO_RECT: Rect = { x: 0, y: 0, width: 1, height: 1 };
const PAD_LENS_SHADOW = { below: 8.5, grow: 3, sigma: 2, alpha: 0.043 };
/** A title takes the selected ink once the lens is this far (pt) past the midpoint to it (iOS keeps the old one's at +6). */
const INK_HYSTERESIS = 6;
/** The titles a lens's copy shows: the selected one, or all the others (`CopyLayer` keeps those it reaches). */
function lensTitles(bar: TopBarLayout, items: TopItem[], selected: number, inked: boolean) {
  const m = PAD_TOP_BAR;
  return bar.cells
    .filter((c) => (c.index === selected) === inked)
    .map((c) => ({
      text: items[c.index].title,
      x: c.frame.x + c.frame.width / 2,
      y: baselineOf(c.titleY, m.titleSize) - m.titleSize * TITLE_MIDDLE,
      size: m.titleSize,
      weight: c.index === selected ? m.selectedTitleWeight : m.titleWeight,
      alpha: 1,
    }));
}
/** How far (em) a canvas's middle baseline is above the alphabetic one, for Inter. */
const TITLE_MIDDLE = 0.26;
/** `titleImage`'s font size and its side margins, in that size's points. */
const TITLE_IMAGE_SIZE = 16;
const TITLE_IMAGE_PAD = 1;

/** A press on the top bar shows after this long (ms) unless it moves first. */
const PRESS_SHOWS = 60;
/** iOS holds a quick touch's lens up as if the finger had stayed this long from touch-down (ms). */
const PAD_TAP_HOLD = 215;

function TopBar({
  bar,
  items,
  selected,
  search,
  scheme,
  onSelect,
  onSearch,
  onToggle,
  onToggleHold,
  glass = true,
  swellRef,
  swellSuppressed = false,
  onPage,
  onHold,
  fade = 1,
}: {
  bar: TopBarLayout;
  items: TopItem[];
  selected: number;
  search: TabItem | undefined;
  scheme: Scheme;
  onSelect: (index: number) => void;
  onSearch?: () => void;
  onToggle?: (time: number) => void;
  /** The toggle held (PAD_EDIT.toggleHold): the sidebar opens straight into Edit mode. */
  onToggleHold?: (time: number) => void;
  /** Draw the platter's glass (PadTabBar draws it itself, to morph it). */
  glass?: boolean;
  swellRef?: RefObject<MorphGlassHandle | null>;
  swellSuppressed?: boolean;
  /** The page buttons: show the cells from this index. */
  onPage?: (first: number) => void;
  /** A cell held still (PAD_EDIT.hold): customize the bar; `time` is when the hold was up. */
  onHold?: (time: number) => void;
  /** The bar's ink and selection, faded (into the Edit-mode bar). */
  fade?: number;
}) {
  const cell = bar.cells.find((c) => c.index === selected);
  const target = cell?.frame ?? null;
  const [animation, setAnimation] = useState<{ from: Rect; to: Rect; start: number } | null>(null);
  const [now, setNow] = useState(0);
  const shown = useRef<{ index: number; rect: Rect } | null>(null);
  const state = animation ? samplePadTap(animation.from, animation.to, now - animation.start) : null;
  /** When the morph of a tap should start: its touch-down plus iOS's latency. */
  const tapStart = useRef<number | null>(null);

  // Dragging along the bar: the lens follows the finger and lands on the nearest cell.
  const physics = useRef<DragPhysics | null>(null);
  const touch = useRef<{ id: number; x: number; y: number; time: number; moved: number; downX: number } | null>(null);
  const [drag, setDrag] = useState<DragFrame | null>(null);
  // A press shows (lifts the lens, moves) once it has lasted PRESS_SHOWS ms or moved past the slop.
  const [pressShown, setPressShown] = useState(false);
  const [touchedCell, setTouchedCell] = useState<number | null>(null);
  // While dragging: the cell with the selected ink.
  const [dragInk, setDragInk] = useState<number | null>(null);
  // The press glow's clock (touch to lift-off, container/motion.ts's curve) and its level now.
  const glowClock = useRef<{ down: number; up?: number } | null>(null);
  const [glow, setGlow] = useState(0);
  const dragInkNow = useRef<number | null>(null);
  // The touch now: when it came down, how far from the selection, and whether it was let go as a quick tap.
  const tap = useRef<{ down: number; travel: number; quick: boolean } | null>(null);
  const [togglePressed, setTogglePressed] = useState(false);
  const toggleTimer = useRef(0);
  const toggleDown = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => () => window.clearTimeout(toggleTimer.current), []);
  const pressTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(pressTimer.current), []);
  const [dragging, setDragging] = useState(false);
  /** A selection made by a drag's lift-off (the physics animates it, not the tap morph). */
  const dragSelected = useRef<number | null>(null);
  /** A quick touch has chosen at its lift: the physics' lift-off, later, chooses nothing. */
  const choseAtLift = useRef(false);
  /** A click that ends a drag selects nothing more. */
  const swallowClick = useRef(false);
  const latest = useRef({ selected, onSelect, cells: bar.cells });
  useEffect(() => {
    latest.current = { selected, onSelect, cells: bar.cells };
  });

  // Paging: the cells scroll over and the platter resizes (PAD_PAGING); a pressed page button swells the whole bar.
  const clock = useClock();
  const [paging, setPaging] = useState<{ from: TopBarLayout; start: number } | null>(null);
  const [pagePress, setPagePress] = useState<{ down: number; up: number | null; atUp: number } | null>(null);
  const lastBar = useRef(bar);
  const pageClick = useRef<number | null>(null);
  useLayoutEffect(() => {
    const last = lastBar.current;
    lastBar.current = bar;
    if (last.cells[0]?.index === bar.cells[0]?.index || last.platter.y !== bar.platter.y) return;
    setPaging({ from: last, start: pageClick.current ?? clock() });
    pageClick.current = null;
    // A later tap's morph starts from where the selection now is.
    const moved = bar.cells.find((c) => c.index === shown.current?.index);
    if (shown.current && moved) shown.current.rect = moved.frame;
  }, [bar, clock]);
  const pageNow = useFrame([paging, pagePress], (time) => (paging !== null && time - paging.start < pagingDuration) || (pagePress !== null && !pageSwellSettled(pagePress, time)));
  const paged = paging && pageNow - paging.start < pagingDuration ? pagingProgress(pageNow - paging.start) : 1;
  const shownBar = paging && paged < 1 ? mixPages(paging.from, bar, paged) : null;
  const swellScale = 1 + PAD_PAGING.swell * pageSwell(pagePress, pageNow);
  const pressPage = (event: ReactPointerEvent<HTMLButtonElement>) => {
    // Not a drag of the selection.
    event.stopPropagation();
    setPagePress({ down: Math.min(event.timeStamp, clock()), up: null, atUp: 0 });
  };
  const releasePage = () =>
    setPagePress((last) => {
      if (!last || last.up !== null) return last;
      const now = clock();
      return { ...last, up: now, atUp: pageSwell(last, now) };
    });
  const turnPage = (first: number, event: { detail: number; timeStamp: number }) => {
    pageClick.current = event.detail === 0 ? clock() : Math.min(event.timeStamp, clock());
    onPage?.(first);
  };

  useLayoutEffect(() => {
    const last = shown.current;
    if (dragSelected.current === selected) {
      dragSelected.current = null;
    } else if (target && last && last.index !== selected) {
      const start = Math.min(tapStart.current ?? Infinity, performance.now());
      tapStart.current = null;
      setAnimation({ from: last.rect, to: target, start });
      setNow(performance.now());
    }
    shown.current = target ? { index: selected, rect: target } : null;
    // Only a new selection starts a morph.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  useEffect(() => {
    if (!animation) return;
    let frame = 0;
    const tick = (time: number) => {
      flushSync(() => setNow(time));
      if (time - animation.start >= PAD_TAP_DURATION) setAnimation(null);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animation]);

  useEffect(() => {
    if (state && shown.current) shown.current.rect = state.lens;
  });

  useEffect(() => {
    if (!dragging) return;
    let frame = 0;
    const tick = (time: number) => {
      const model = physics.current;
      if (!model) return;
      let next = model.advance(time);
      if (tap.current?.quick) {
        const { taller, narrower } = padTapBump(time - tap.current.down, tap.current.travel, PAD_TAP);
        const { x, y, width, height } = next.lens;
        next = { ...next, lens: { x: x + narrower / 2, y: y - taller / 2, width: width - narrower, height: height + taller } };
      }
      const released = model.takeRelease();
      const { selected: current, onSelect: select, cells } = latest.current;
      const taken = released !== null && choseAtLift.current;
      if (released !== null) choseAtLift.current = false;
      if (!taken && released !== null && cells[released] && cells[released].index !== current) {
        dragSelected.current = cells[released].index;
        select(cells[released].index);
      }
      const shine = glowClock.current;
      const glowNow = !shine ? 0 : shine.up === undefined ? glowLevel(true, time - shine.down, 0) : glowLevel(false, time - shine.up, glowLevel(true, shine.up - shine.down, 0));
      if (model.settled) {
        physics.current = null;
        flushSync(() => {
          setGlow(0);
          setDrag(null);
          setDragging(false);
          setTouchedCell(null);
        });
        if (shown.current) shown.current.rect = next.lens;
        return;
      }
      const lensAt = next.lens.x + next.lens.width / 2;
      const centerOf = (c: TopBarCell) => c.frame.x + c.frame.width / 2;
      const held = cells.find((c) => c.index === (dragInkNow.current ?? current));
      const nearest = cells.reduce((best, c) => (Math.abs(centerOf(c) - lensAt) < Math.abs(centerOf(best) - lensAt) ? c : best));
      if (!held || Math.abs(centerOf(held) - lensAt) - Math.abs(centerOf(nearest) - lensAt) > 2 * INK_HYSTERESIS) dragInkNow.current = nearest.index;
      flushSync(() => {
        setGlow(glowNow);
        setDrag(next);
        setDragInk(dragInkNow.current);
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [dragging]);

  // Under a finger the selection lifts into a clear lens at once and follows it (the iPad's fit of the
  // iPhone bar's drag physics, PAD_DRAG); a quick touch on another cell is a tap (the measured tap morph);
  // held still, the bar goes into Edit mode (with a customizable tab view).
  const holdTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(holdTimer.current), []);
  const pointer = {
    onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
      if (touch.current || !target || (event.pointerType === "mouse" && event.button !== 0)) return;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic events have no pointer to capture.
      }
      const box = event.currentTarget.getBoundingClientRect();
      const x = event.clientX - box.left + bar.platter.x;
      const y = event.clientY - box.top + bar.platter.y;
      touch.current = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, moved: 0, downX: x };
      glowClock.current = { down: event.timeStamp };
      // The cell under the finger takes the selected ink at once; the lens only follows from PRESS_SHOWS (film).
      setTouchedCell(bar.cells.find((c) => x >= c.frame.x && x < c.frame.x + c.frame.width)?.index ?? null);
      setPressShown(false);
      window.clearTimeout(pressTimer.current);
      pressTimer.current = window.setTimeout(() => setPressShown(true), PRESS_SHOWS);
      if (!physics.current) {
        // Pick the lens up from wherever it is (mid-morph or at rest).
        const from = state ? state.lens : target;
        physics.current = new DragPhysics(
          {
            tabs: bar.cells.map((c) => c.frame.x + c.frame.width / 2),
            widths: bar.cells.map((c) => c.frame.width),
            button: { width: target.width, height: target.height, cy: target.y + target.height / 2 },
            platter: { cx: bar.platter.x + bar.platter.width / 2, cy: bar.platter.y + bar.platter.height / 2, width: bar.platter.width, height: bar.platter.height },
          },
          from.x + from.width / 2,
          Math.max(0, bar.cells.findIndex((c) => c.index === selected)),
          event.timeStamp,
          PAD_DRAG,
        );
        setAnimation(null);
      } else {
        // Still settling from a tap (its stretch rings for seconds): this touch is a drag's until it turns out a tap again.
        physics.current.use(PAD_DRAG);
      }
      physics.current.input(event.timeStamp, x, y, "began");
      dragInkNow.current = null;
      tap.current = { down: event.timeStamp, travel: Math.abs(x - (target ? target.x + target.width / 2 : x)), quick: false };
      setDragging(true);
      window.clearTimeout(holdTimer.current);
      if (onHold) {
        const id = event.pointerId;
        holdTimer.current = window.setTimeout(() => {
          const active = touch.current;
          if (!active || active.id !== id || active.moved >= TOUCH_SLOP) return;
          touch.current = null;
          swallowClick.current = true;
          setTouchedCell(null);
          physics.current?.input(performance.now(), 0, 0, "cancelled");
          onHold(active.time + PAD_EDIT.hold);
        }, PAD_EDIT.hold);
      }
    },
    onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
      const active = touch.current;
      if (!active || active.id !== event.pointerId || !physics.current) return;
      const box = event.currentTarget.getBoundingClientRect();
      active.moved = Math.max(active.moved, Math.hypot(event.clientX - active.x, event.clientY - active.y));
      if (active.moved >= TOUCH_SLOP) {
        setPressShown(true);
        setTouchedCell(null);
      }
      physics.current.input(event.timeStamp, event.clientX - box.left + bar.platter.x, event.clientY - box.top + bar.platter.y, "moved");
    },
    onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
      const active = touch.current;
      if (!active || active.id !== event.pointerId) return;
      touch.current = null;
      window.clearTimeout(holdTimer.current);
      swallowClick.current = true;
      const box = event.currentTarget.getBoundingClientRect();
      // A quick touch is a press too: the lens goes to the touched cell and lifts, held up as if the finger had stayed
      // (iOS, web/scripts/pad-tap-fit.mjs: the shipped fill slide was 18.7 pt rms off, this 4.1 on true targets).
      if (event.timeStamp < active.time + PAD_TAP_HOLD) {
        physics.current?.use(PAD_TAP);
        if (tap.current) tap.current.quick = true;
      }
      if (glowClock.current) glowClock.current.up = event.timeStamp;
      physics.current?.input(Math.max(event.timeStamp, active.time + PAD_TAP_HOLD), event.clientX - box.left + bar.platter.x, event.clientY - box.top + bar.platter.y, "ended");
      // The page changes now (iOS: ~30 ms after the lift, tools/tabswitch), whatever the lens still has to do: a touch's lens is held up until PAD_TAP_HOLD.
      // A quick touch chooses the cell under it, also on a lens still lifted from the last one (a double switch, whose lens offset would keep the old cell).
      const liftX = event.clientX - box.left + bar.platter.x;
      const { selected: current, onSelect: select, cells } = latest.current;
      const under = active.moved < TOUCH_SLOP && event.timeStamp < active.time + PAD_TAP_HOLD ? cells.findIndex((c) => liftX >= c.frame.x && liftX < c.frame.x + c.frame.width) : -1;
      const chosen = under >= 0 ? under : physics.current?.chosenBy(liftX);
      choseAtLift.current = under >= 0;
      if (chosen !== undefined && cells[chosen] && cells[chosen].index !== current) {
        dragSelected.current = cells[chosen].index;
        select(cells[chosen].index);
      }
    },
    onPointerCancel(event: ReactPointerEvent<HTMLDivElement>) {
      const active = touch.current;
      if (!active || active.id !== event.pointerId) return;
      touch.current = null;
      window.clearTimeout(holdTimer.current);
      setTouchedCell(null);
      if (glowClock.current) glowClock.current.up = event.timeStamp;
      physics.current?.input(event.timeStamp, 0, 0, "cancelled");
    },
  };
  // The platter swells while the selection moves (its glass is PadTabBar's), resizes while paging, and swells
  // (contents and all) under a pressed page button.
  const drawn = shownBar ?? bar;
  const shownDrag = drag && pressShown ? drag : null;
  const dw = (shownDrag ? shownDrag.platter.dw : state ? state.platter.dw : 0) + drawn.platter.width * swellScale - bar.platter.width;
  const dh = (shownDrag ? shownDrag.platter.dh : state ? state.platter.dh : 0) + bar.platter.height * (swellScale - 1);
  const leanX = shownDrag?.platter.dx ?? 0;
  const leanY = shownDrag?.platter.dy ?? 0;
  useLayoutEffect(() => {
    if (swellSuppressed) return;
    if (!(dw || dh)) {
      swellRef?.current?.clearSwell();
    } else {
      swellRef?.current?.writeSwell({ dw, dh, dx: leanX, dy: leanY });
    }
  }, [dw, dh, leanX, leanY, swellRef, swellSuppressed, bar.platter.width, bar.platter.height]);
  // Under a finger the labels go with the glass (the lens and its fill are already drawn in its frame).
  const inkW = shownDrag ? shownDrag.platter.dw : state ? state.platter.dw : 0;
  const inkH = shownDrag ? shownDrag.platter.dh : state ? state.platter.dh : 0;

  const drawnCell = shownBar ? clipRect(shownBar.cells.find((c) => c.index === selected)?.frame ?? null, shownBar.clip) : null;
  const pill = shownDrag ? shownDrag.lens : state ? state.lens : shownBar ? drawnCell : target;
  // A finger on the bar, a quick tap included, lifts the clear lens.
  const lens = shownDrag ? shownDrag.lens : null;
  // While dragging, the cell nearest the lens takes the selected ink.
  // A quick tap's cell keeps it through the release (the selection arrives then).
  const inked = touchedCell !== null ? touchedCell : shownDrag ? (dragInk ?? selected) : selected;
  const inkedCell = drawn.cells.find((c) => c.index === inked);
  const origin = bar.platter;
  const center = { x: origin.x + origin.width / 2, y: origin.y + origin.height / 2 };
  const lensMaps = useLensMaps(padLensSize(bar, target?.height ?? 36), PAD_LENS_OPTICS);
  // The titles' copy (a filter that changes every frame anyway) and the shadow are scaled, from a size of their own, the cell's: the lens's but for its stretch and the step between cells.
  const lensShape = shownDrag?.shape;
  const copySize = padLifted((lensShape ? bar.cells.reduce((best, c) => (Math.abs(padLifted(c.frame.width, 36).width - lensShape.width) < Math.abs(padLifted(best.frame.width, 36).width - lensShape.width) ? c : best), bar.cells[0]) : (bar.cells.find((c) => c.index === selected) ?? bar.cells[0]))?.frame.width ?? 80, target?.height ?? 36);
  const copyMaps = useLensMaps(copySize, PAD_LENS_OPTICS);
  const inkScaleX = 1 + inkW / origin.width;
  const inkScaleY = 1 + inkH / origin.height;
  const inkLean = inkW || inkH || leanX || leanY ? { transform: `translate(${leanX.toFixed(2)}px, ${leanY.toFixed(2)}px) scale(${inkScaleX.toFixed(5)}, ${inkScaleY.toFixed(5)})`, transformOrigin: `${center.x}px ${center.y}px` } : undefined;
  const leanTitle = (title: ReturnType<typeof lensTitles>[number]) => ({ ...title, x: center.x + leanX + (title.x - center.x) * inkScaleX, y: center.y + leanY + (title.y - center.y) * inkScaleY, size: title.size * inkScaleX, sizeY: title.size * inkScaleY });
  return (
    <>
      <PadWarmUp busy={Boolean(drag || animation)} layoutKey={`pad ${scheme}`} bar={bar} target={target} items={items} selected={selected} search={search} scheme={scheme} />
      {glass ? (
        <GlassEffect width={origin.width} height={origin.height} className="tab-bar pad-top-bar" style={{ position: "absolute", left: origin.x, top: origin.y, boxShadow: glassShadow(origin.height, scheme) }} />
      ) : null}
      <div className="pad-scale" style={swellScale !== 1 ? { transform: `scale(${swellScale})`, transformOrigin: `${center.x}px ${center.y}px` } : undefined}>
      {pill ? (
        <SelectionPill rect={pill} radius={pill.height / 2} scheme={scheme} opacity={fade * (shownDrag ? shownDrag.pillAlpha : state ? state.pillAlpha : 1)} />
      ) : null}
      <div className="pad-lean" style={inkLean}>
        <TopBarInk hole={lens} bar={drawn} items={items} selected={inked} search={search} scheme={scheme} origin={{ x: 0, y: 0 }} selectedInk="filter" clip={shownBar?.clip} togglePressed={togglePressed} style={fade < 1 ? { opacity: fade } : undefined} />
        {inkedCell ? <SelectedTitle hole={lens} bar={bar} title={items[inked].title} x={inkedCell.selectedTitleX} y={inkedCell.titleY} scheme={scheme} clip={shownBar?.clip} opacity={fade} /> : null}
      </div>
      {glow > 0 ? <FlatGlow shape={{ x: origin.x - dw / 2 + leanX, y: origin.y - dh / 2 + leanY, width: origin.width + dw, height: origin.height + dh }} levels={PAD_GLOW_LEVELS} opacity={glow} /> : null}
      {/* iOS's titles aren't refracted: a copy of them lies over the lens, 1:1 but for its rim, where they curl. */}
      {copyMaps ? <LensShadow rect={lens ?? target ?? ZERO_RECT} maps={copyMaps} shadow={PAD_LENS_SHADOW} alpha={lens ? 1 - shownDrag!.pillAlpha : 0} /> : null}
      {lens ? <LensLayer rect={lens} maps={lensMaps} shape={lensShape} lift={1 - shownDrag!.pillAlpha} /> : null}
      {lens ? (
        <>
          <CopyLayer rect={lens} maps={copyMaps} glass={1 - shownDrag!.pillAlpha} alpha={1} scheme={scheme} glyphs={[]} plain titles={lensTitles(drawn, items, inked, false).map(leanTitle)} />
          <CopyLayer rect={lens} maps={copyMaps} glass={1 - shownDrag!.pillAlpha} alpha={1} scheme={scheme} glyphs={[]} titles={lensTitles(drawn, items, inked, true).map(leanTitle)} />
        </>
      ) : null}
      </div>
      <div
        className="tab-bar__layer"
        style={{ left: origin.x, top: origin.y, width: origin.width, height: origin.height, touchAction: "none" }}
        {...pointer}
      >
        {bar.cells.map((c) => (
          <button
            key={c.index}
            type="button"
            className="tab-bar__hit"
            aria-label={items[c.index].title}
            aria-current={c.index === selected ? "page" : undefined}
            style={{ left: c.frame.x - origin.x, top: c.frame.y - origin.y, width: c.frame.width, height: c.frame.height }}
            // Touches are the layer's (above); a click without one (the keyboard) selects.
            onClick={(event) => {
              if (swallowClick.current) swallowClick.current = false;
              else if (event.detail === 0) onSelect(c.index);
            }}
          />
        ))}
        {bar.toggle && onToggle ? (
          <button
            type="button"
            className="tab-bar__hit"
            aria-label="Show Sidebar"
            style={{ left: bar.toggle.x - origin.x, top: bar.toggle.y - origin.y, width: bar.toggle.width, height: bar.toggle.height }}
            // Not the bar's touch; acts on release in reach of it (iOS 27.2, judged on screen, tools/stretch/padtoggle.py: 78 pt below its center acts, 90 doesn't; 90 along the bar
            // acts, further unread), and a press dragged further cancels. Its glyph dims under the finger until it lifts. Moved, it no longer holds.
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              toggleDown.current = { x: event.clientX, y: event.clientY };
              setTogglePressed(true);
              pressPage(event);
              if (onToggleHold) toggleTimer.current = window.setTimeout(() => onToggleHold(performance.now()), PAD_EDIT.toggleHold);
            }}
            onPointerMove={(event) => {
              const down = toggleDown.current;
              if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > TOUCH_SLOP) window.clearTimeout(toggleTimer.current);
            }}
            onPointerUp={() => {
              window.clearTimeout(toggleTimer.current);
              setTogglePressed(false);
              releasePage();
            }}
            onPointerCancel={() => {
              window.clearTimeout(toggleTimer.current);
              setTogglePressed(false);
              releasePage();
            }}
            onClick={(event) => {
              if (event.detail === 0) return onToggle(performance.now());
              const box = event.currentTarget.getBoundingClientRect();
              if (Math.abs(event.clientX - (box.left + box.right) / 2) <= TOGGLE_REACH.x && Math.abs(event.clientY - (box.top + box.bottom) / 2) <= TOGGLE_REACH.y) onToggle(event.timeStamp);
            }}
          />
        ) : null}
        {bar.pageButton && bar.nextPage !== null && onPage ? (
          <button
            type="button"
            className="tab-bar__hit"
            aria-label="Next Page"
            style={{ left: bar.pageButton.x - origin.x - 10, top: bar.pageButton.y - origin.y, width: bar.pageButton.width + 10, height: bar.pageButton.height }}
            onPointerDown={pressPage}
            onPointerUp={releasePage}
            onPointerCancel={releasePage}
            onClick={(event) => turnPage(bar.nextPage!, event)}
          />
        ) : null}
        {bar.backButton && bar.previousPage !== null && onPage ? (
          <button
            type="button"
            className="tab-bar__hit"
            aria-label="Previous Page"
            style={{ left: bar.backButton.x - origin.x, top: bar.backButton.y - origin.y, width: bar.backButton.width + 10, height: bar.backButton.height }}
            onPointerDown={pressPage}
            onPointerUp={releasePage}
            onPointerCancel={releasePage}
            onClick={(event) => turnPage(bar.previousPage!, event)}
          />
        ) : null}
        {bar.search && onSearch ? (
          <button
            type="button"
            className="tab-bar__hit"
            aria-label={search?.title ?? "Search"}
            style={{ left: bar.search.x - origin.x, top: bar.search.y - origin.y, width: bar.search.width, height: bar.search.height }}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={onSearch}
          />
        ) : null}
      </div>
    </>
  );
}

/** How far a page's scroll has gone (0 → 1), `elapsed` ms after the click. */
/**
 * The first touch's GPU pipelines, drawn ahead (WarmRehearsal in TabBar.tsx, which see): the bar's own touch in its
 * phases, the fill sliding at its size, the lens lifted exactly in place, then stretched and swollen over the bar.
 */
/** Levels the press glow adds to the platter (over black, gray and dark over white alike, tools/scratch/glow_read.py). */
const PAD_GLOW_LEVELS = 13;

/** A lens lifted over a cell this wide. */
const padLifted = (cellWidth: number, cellHeight: number) => ({ width: cellWidth + PAD_DRAG.liftWidth + PAD_DRAG.liftWidthScale * cellWidth, height: cellHeight + PAD_DRAG.liftHeight });

/** The one capsule of a bar's lens: lifted over its widest cell (barely lifted, narrower than this at that height's scale, its glass doesn't show yet). */
function padLensSize(bar: TopBarLayout, cellHeight: number) {
  const { width, height } = padLifted(Math.max(0, ...bar.cells.map((c) => c.frame.width)), cellHeight);
  return { width: Math.ceil(width / 10) * 10 + 10, height };
}

/** Runs the iPad bar's rehearsal without making the real bar render for its frames. */
function PadWarmUp({ busy, layoutKey, bar, target, items, selected, search, scheme }: { busy: boolean; layoutKey: string; bar: TopBarLayout; target: Rect | null; items: TopItem[]; selected: number; search: TabItem | undefined; scheme: Scheme }) {
  const anchor = useRef<HTMLDivElement>(null);
  const warming = useWarmUp(layoutKey, busy, anchor);
  return (
    <>
      <div ref={anchor} className="tab-bar__warm-anchor" aria-hidden="true" />
      {warming === null || !target ? null : <PadRehearsal step={warming} bar={bar} target={target} items={items} selected={selected} search={search} scheme={scheme} />}
    </>
  );
}

function PadRehearsal({ step, bar, target, items, selected, search, scheme }: { step: number; bar: TopBarLayout; target: Rect; items: TopItem[]; selected: number; search: TabItem | undefined; scheme: Scheme }) {
  const opaque = step >= WARM.frames / 2;
  const u = opaque ? step - WARM.frames / 2 : step;
  const phase = Math.min(2, Math.floor((u / (WARM.frames / 2)) * 3));
  const t = (u / (WARM.frames / 2)) * 3 - phase;
  const ghost = opaque ? undefined : WARM.alpha;
  const [first, last] = [bar.cells[0].frame, bar.cells[bar.cells.length - 1].frame];
  const across = phase === 1 ? 0 : t;
  const off = phase === 1 ? 0 : 0.37;
  const cx = first.x + first.width / 2 + (last.x + last.width / 2 - first.x - first.width / 2) * across + off;
  const cy = first.y + first.height / 2 + off;
  const stretch = phase === 2 ? Math.sin(Math.PI * 2 * t) * 0.22 : 0;
  const rise = phase === 0 ? 0 : phase === 1 ? Math.min(1, t * 1.5) : 1;
  const lens = { width: target.width * (1 + 0.2 * rise) * (1 + stretch), height: target.height * (1 + 0.2 * rise) * (1 - stretch / 2) };
  const swell = phase === 2 ? 1 + 0.02 * Math.sin(Math.PI * t) : 1;
  const origin = bar.platter;
  const rect = { x: cx - lens.width / 2, y: cy - lens.height / 2, ...lens };
  const maps = useLensMaps(padLensSize(bar, target.height), PAD_LENS_OPTICS);
  const copyMaps = useLensMaps(padLifted(target.width, target.height), PAD_LENS_OPTICS);
  const shape = { width: lens.width / (1 + stretch), height: lens.height / (1 - stretch / 2) };
  return (
    <div className="tab-bar__rehearsal" inert style={opaque ? { clipPath: `xywh(${cx}px ${cy}px ${1 / devicePixelRatio}px ${1 / devicePixelRatio}px)` } : undefined}>
      <div className="pad-scale" style={swell !== 1 ? { transform: `scale(${swell})`, transformOrigin: `${origin.x + origin.width / 2}px ${origin.y + origin.height / 2}px` } : undefined}>
        <SelectionPill rect={phase === 0 ? { x: cx - target.width / 2, y: cy - target.height / 2, width: target.width, height: target.height } : { x: cx - lens.width / 2, y: cy - lens.height / 2, ...lens }} radius={target.height / 2} scheme={scheme} opacity={(ghost ?? 1) * (phase === 0 ? 0.3 + 0.7 * t : 1 - rise / 2)} />
        <TopBarInk hole={phase > 0 ? rect : null} bar={bar} items={items} selected={selected} search={search} scheme={scheme} origin={{ x: 0, y: 0 }} selectedInk="filter" style={{ opacity: ghost }} />
        {phase > 0 ? (
          <>
            <FlatGlow shape={origin} levels={PAD_GLOW_LEVELS} opacity={ghost ?? 1} />
            {copyMaps ? <LensShadow rect={rect} maps={copyMaps} shadow={PAD_LENS_SHADOW} alpha={(ghost ?? 1) * rise} /> : null}
            <LensLayer rect={rect} maps={maps} shape={shape} lift={rise} alpha={ghost} />
            <CopyLayer rect={rect} maps={copyMaps} glass={rise} alpha={ghost ?? 1} scheme={scheme} glyphs={[]} plain titles={lensTitles(bar, items, selected, false)} />
            <CopyLayer rect={rect} maps={copyMaps} glass={rise} alpha={ghost ?? 1} scheme={scheme} glyphs={[]} titles={lensTitles(bar, items, selected, true)} />
          </>
        ) : null}
      </div>
    </div>
  );
}

function pagingProgress(elapsed: number) {
  const t = elapsed - PAD_PAGING.delay;
  return t <= 0 ? 0 : 1 - Math.exp(-t / PAD_PAGING.tau);
}
/** Within 0.2% of the end (a fraction of a point on the widest page). */
const pagingDuration = PAD_PAGING.delay + PAD_PAGING.tau * Math.log(500);

/** The swell (0-1) of the bar under a pressed page button. */
function pageSwell(press: { down: number; up: number | null; atUp: number } | null, now: number) {
  if (!press) return 0;
  const { press: down, release } = PAD_PAGING;
  if (press.up === null) return springProgress(now - press.down - down.delay, down.response, down.damping);
  return press.atUp * (1 - springProgress(now - press.up - release.delay, release.response, release.damping));
}

function pageSwellSettled(press: { up: number | null }, now: number) {
  const { release } = PAD_PAGING;
  return press.up !== null && springSettled(now - press.up - release.delay, release.response, release.damping);
}

/** `rect` cut to `clip`'s x extent (null when nothing is left). */
function clipRect(rect: Rect | null, clip: Rect): Rect | null {
  if (!rect) return null;
  const left = Math.max(rect.x, clip.x);
  const right = Math.min(rect.x + rect.width, clip.x + clip.width);
  return right - left > 0.5 ? { ...rect, x: left, width: right - left } : null;
}

/**
 * The top bar part way (p, 0 → 1) through a page change: the cells scroll
 * over together (clipped to the cells' region, which follows the platter);
 * the platter resizes; a page button coming or going slides in or out past
 * the platter's edge (its ink is clipped to the platter).
 */
function mixPages(from: TopBarLayout, to: TopBarLayout, p: number): TopBarLayout & { clip: Rect } {
  const lerp = (a: number, b: number) => a + (b - a) * p;
  const common = to.cells.find((c) => from.cells.some((f) => f.index === c.index));
  const shift = common ? common.frame.x - from.cells.find((f) => f.index === common.index)!.frame.x : to.platter.x - from.platter.x;
  const move = (c: TopBarCell, dx: number): TopBarCell => ({
    ...c,
    frame: { ...c.frame, x: c.frame.x + dx },
    titleX: c.titleX + dx,
    selectedTitleX: c.selectedTitleX + dx,
    badge: c.badge ? { ...c.badge, x: c.badge.x + dx } : null,
  });
  const indices = [...new Set([...from.cells, ...to.cells].map((c) => c.index))].sort((a, b) => a - b);
  const cells = indices.map((index) => {
    const a = from.cells.find((c) => c.index === index);
    const b = to.cells.find((c) => c.index === index);
    const base = (b ?? a)!;
    const start = a ? a.frame.x : b!.frame.x - shift;
    const end = b ? b.frame.x : a!.frame.x + shift;
    return move(base, lerp(start, end) - base.frame.x);
  });
  const region = (layout: TopBarLayout) => {
    const first = layout.cells[0];
    const last = layout.cells[layout.cells.length - 1];
    return first ? { x: first.frame.x, width: last.frame.x + last.frame.width - first.frame.x } : { x: layout.platter.x, width: 0 };
  };
  const ra = region(from);
  const rb = region(to);
  const platter = { ...to.platter, x: lerp(from.platter.x, to.platter.x), width: lerp(from.platter.width, to.platter.width) };
  const w = PAD_TOP_BAR.pageButtonWidth;
  // A page button's offset from its platter edge; one coming or going sits a button's width past it.
  const button = (a: Rect | null, b: Rect | null, edge: (l: Rect) => number, out: number) => {
    if (!a && !b) return null;
    const offA = a ? a.x - edge(from.platter) : b!.x - edge(to.platter) + out;
    const offB = b ? b.x - edge(to.platter) : a!.x - edge(from.platter) + out;
    return { ...(b ?? a)!, x: edge(platter) + lerp(offA, offB) };
  };
  return {
    ...to,
    platter,
    cells,
    pageButton: button(from.pageButton, to.pageButton, (l) => l.x + l.width, w),
    backButton: button(from.backButton, to.backButton, (l) => l.x, -w),
    clip: { x: lerp(ra.x, rb.x), y: to.platter.y, width: lerp(ra.width, rb.width), height: to.platter.height },
  };
}

/**
 * The bar's ink: titles (selected one tinted, Semibold), the toggle glyph,
 * the search icon, page chevron, badges. Drawn as SVG so baselines land
 * where UIKit's do (Chrome snaps HTML text to whole CSS pixels). `origin` is
 * subtracted from every position (TabView coordinates by default).
 */
function TopBarInk({
  bar,
  items,
  selected,
  search,
  scheme,
  origin,
  selectedInk = "solid",
  style,
  clip,
  togglePressed,
  hole,
}: {
  /** The lens: its titles are the copy over it (`CopyLayer`), none under it. */
  hole?: Rect | null;
  bar: TopBarLayout;
  items: TopItem[];
  selected: number;
  search: TabItem | undefined;
  scheme: Scheme;
  origin: { x: number; y: number };
  /**
   * The selected title: drawn here in a flat approximation of its ink, or
   * left to `SelectedTitle` (exact, but a backdrop filter, which sees nothing
   * inside a translucent group like the morph's fading layers).
   */
  selectedInk?: "solid" | "filter";
  style?: CSSProperties;
  /** While paging: the cells' region (titles and badges are cut to it; page chevrons to the platter). */
  /** The toggle under a finger. */
  togglePressed?: boolean;
  clip?: Rect;
}) {
  const clipId = `top-ink-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const ink = scheme === "dark" ? "#fff" : "#000";
  const tint = SELECTED_TITLE[scheme];
  const m = PAD_TOP_BAR;
  const box = bar.platter;
  // An SVG the size of the bar (with room for badges above it), in TabView coordinates. Chrome
  // places an SVG box at whole CSS pixels: put it on one and shift the view box instead.
  const pad = 8;
  const left = Math.floor(box.x - pad - origin.x);
  const top = Math.floor(box.y - pad - origin.y);
  const width = Math.ceil(box.width + pad * 2) + 1;
  const height = Math.ceil(box.height + pad * 2) + 1;
  return (
    <svg
      className="pad-ink"
      width={width}
      height={height}
      viewBox={`${left + origin.x} ${top + origin.y} ${width} ${height}`}
      style={{ left, top, ...style }}
      aria-hidden="true"
    >
      {hole ? (
        <defs>
          <clipPath id={`${clipId}-hole`}>
            <path
              clipRule="evenodd"
              d={`M${left + origin.x} ${top + origin.y}h${width}v${height}h${-width}Z M${hole.x + hole.height / 2} ${hole.y}h${hole.width - hole.height}a${hole.height / 2} ${hole.height / 2} 0 0 1 0 ${hole.height}h${hole.height - hole.width}a${hole.height / 2} ${hole.height / 2} 0 0 1 0 ${-hole.height}Z`}
            />
          </clipPath>
        </defs>
      ) : null}
      {clip ? (
        <defs>
          {/* Badges overhang the cells: the cells' clip reaches past the bar's height. */}
          <clipPath id={`${clipId}-cells`}>
            <rect x={clip.x} y={box.y - pad} width={clip.width} height={box.height + pad * 2} />
          </clipPath>
          <clipPath id={`${clipId}-platter`}>
            <rect x={box.x} y={box.y} width={box.width} height={box.height} />
          </clipPath>
        </defs>
      ) : null}
      <g clipPath={hole ? `url(#${clipId}-hole)` : undefined}>
      <g clipPath={clip ? `url(#${clipId}-cells)` : undefined}>
      {bar.cells.map((c) =>
        c.index === selected && selectedInk === "filter" ? null : (
        <text
          key={c.index}
          x={c.index === selected ? c.selectedTitleX : c.titleX}
          y={baselineOf(c.titleY, m.titleSize)}
          fill={c.index === selected ? tint : ink}
          fontFamily="Inter"
          fontSize={m.titleSize}
          fontWeight={c.index === selected ? m.selectedTitleWeight : m.titleWeight}
        >
          {items[c.index].title}
        </text>
        ),
      )}
      </g>
      </g>
      {bar.toggle ? (
        <g transform={`translate(${bar.toggle.x + 16} ${bar.toggle.y + 9})`} color={ink} opacity={togglePressed ? PAD_TOGGLE_PRESSED : undefined}>
          <SidebarGlyph />
        </g>
      ) : null}
      {bar.search && search ? (
        <svg x={bar.search.x + 12} y={bar.search.y + 10} width={24} height={24} viewBox="0 0 24 24" overflow="visible" color={ink}>
          {search.icon}
        </svg>
      ) : null}
      <g clipPath={clip ? `url(#${clipId}-platter)` : undefined}>
      {bar.pageButton ? (
        <g transform={`translate(${bar.pageButton.x + 2} ${bar.pageButton.y + 9})`} color={ink}>
          <ChevronGlyph direction="right" />
        </g>
      ) : null}
      {bar.backButton ? (
        <g transform={`translate(${bar.backButton.x + 12} ${bar.backButton.y + 9})`} color={ink}>
          <ChevronGlyph direction="left" />
        </g>
      ) : null}
      </g>
      <g clipPath={clip ? `url(#${clipId}-cells)` : undefined}>
      {bar.cells.map((c) =>
        c.badge ? (
          <g key={`badge-${c.index}`}>
            <rect x={c.badge.x} y={c.badge.y} width={c.badge.width} height={c.badge.height} rx={c.badge.height / 2} fill={m.badge.color} />
            <text
              x={c.badge.x + c.badge.width / 2}
              y={c.badge.y + c.badge.height / 2 + (m.badge.size * (INTER_ASCENT - 494 / 2048)) / 2}
              textAnchor="middle"
              fill="#fff"
              fontFamily="Inter"
              fontSize={m.badge.size}
              fontWeight={m.badge.weight}
            >
              {c.badge.text}
            </text>
          </g>
        ) : null,
      )}
      </g>
    </svg>
  );
}

/**
 * A flat stand-in for the selected title's ink (over a white backdrop) where
 * the filter cannot run; `SelectedTitle` is the real thing.
 */
const SELECTED_TITLE = { light: "rgb(0, 130, 248)", dark: "rgb(58, 203, 255)" };

/**
 * The selected title: the color under it (the pill over the glass) through
 * the same affine ink as the iPhone bar's selection (refit on iPad over six
 * solid backdrops, tools/fit_pad_ink.py: within 0.6 / 2.4 levels of `INK`),
 * as a backdrop filter masked to the glyphs.
 */
function SelectedTitle({
  bar,
  title,
  x,
  y,
  scheme,
  clip,
  opacity = 1,
  hole,
}: {
  /** The lens: this title's copy is over it (`CopyLayer`), none under it. */
  hole?: Rect | null;
  bar: TopBarLayout;
  title: string;
  x: number;
  y: number;
  scheme: Scheme;
  clip?: Rect;
  opacity?: number;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const box = bar.platter;
  const m = PAD_TOP_BAR;
  const image = titleImage(title, m.selectedTitleWeight);
  const k = m.titleSize / TITLE_IMAGE_SIZE;
  // The ink only through the title, in one filter: no way to draw it without it (a CSS mask is a tile of its own, and without it some
  // Chromium builds draw the whole box solid). The lens's hole is a clip of this box.
  const holePath = hole
    ? `M0 0H${box.width}V${box.height}H0Z M${hole.x - box.x + hole.height / 2} ${hole.y - box.y}h${hole.width - hole.height}a${hole.height / 2} ${hole.height / 2} 0 0 1 0 ${hole.height}h${hole.height - hole.width}a${hole.height / 2} ${hole.height / 2} 0 0 1 0 ${-hole.height}Z`
    : null;
  const filter = useMemo(
    () => (
      <SrgbFilter id={`ink-${id}`} x={clip ? clip.x - box.x : 0} y={0} width={clip ? clip.width : box.width} height={box.height} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse">
        <feColorMatrix type="matrix" values={inkMatrix(scheme)} result="ink" />
        <feImage
          href={image.url}
          x={x - box.x - TITLE_IMAGE_PAD * k}
          y={baselineOf(y, m.titleSize) - box.y - m.titleSize * TITLE_MIDDLE - (image.height * k) / 2}
          width={image.width * k}
          height={image.height * k}
          preserveAspectRatio="none"
          result="title"
        />
        <feComposite in="ink" in2="title" operator="in" />
      </SrgbFilter>
    ),
    [id, scheme, image, x, y, box.x, box.y, box.width, box.height, clip, k, m.titleSize],
  );
  return (
    <div
      className="tab-bar__ink"
      style={{
        inset: "auto",
        left: box.x,
        top: box.y,
        width: box.width,
        height: box.height,
        backdropFilter: `url(#ink-${id})`,
        clipPath: holePath ? `path(evenodd, "${holePath}")` : undefined,
        opacity,
      }}
    >
      <svg className="tab-bar__defs" width="0" height="0" aria-hidden="true">
        {filter}
      </svg>
    </div>
  );
}

/** The selection under the selected cell: the iPhone bar's gray pill (a filter of the glass under it). */
function SelectionPill({ rect, radius, scheme, opacity = 1 }: { rect: Rect; radius: number; scheme: Scheme; opacity?: number }) {
  const id = `pill-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <div
      className="tab-bar__pill"
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, borderRadius: radius, backdropFilter: `url(#${id})`, opacity }}
    >
      <svg className="tab-bar__defs" width="0" height="0" aria-hidden="true">
        <PillFilter id={id} scheme={scheme} />
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Sidebar
 * --------------------------------------------------------------------------------------------- */

function Sidebar({
  side,
  items,
  selected,
  onSelect,
  onToggleSection,
  edit,
  scheme,
}: {
  side: SidebarLayout;
  items: TabItem[];
  scheme: Scheme;
  selected: number;
  onSelect: (index: number, time: number) => void;
  onToggleSection: (title: string) => void;
  edit: EditControls;
}) {
  const { panel } = side;
  const editing = edit.state.chrome;
  // A lifted row's copy: its checkmark, icon and title, as the row draws them in Edit mode.
  const rowContents = (row: { frame: Rect; index: number; lines?: string[] }, tab: TabItem) => {
    const m = PAD_SIDEBAR;
    const e = PAD_EDIT;
    const h = row.frame.height;
    const kind = rowKind(tab);
    const checked = edit.checked(row.index);
    const lead = kind.check || tab.sidebarItem?.onDelete ? e.indent : 0;
    const lines = row.lines ?? [tab.title];
    return (
      <svg className="pad-ink" width={row.frame.width} height={h} style={{ left: 0, top: 0 }} aria-hidden="true">
        {kind.check ? (
          <g transform={`translate(${e.check.x} ${(h - e.check.size) / 2})`}>
            <CheckGlyph checked={checked} tint={m.tint[scheme]} off={e.checkOff[scheme]} />
          </g>
        ) : null}
        {tab.sidebarItem?.onDelete ? (
          <g transform={`translate(${e.check.x + e.check.size / 2} ${h / 2})`}>
            <circle r={e.minus.r} fill={e.minus.color[scheme]} />
            <rect x={-e.minus.bar / 2} y={-1} width={e.minus.bar} height={2} rx={1} fill="#fff" />
          </g>
        ) : null}
        {kind.handle ? (
          <g stroke={e.handle.color[scheme]} strokeWidth={1} strokeLinecap="round">
            {[-1, 0, 1].map((k) => (
              <line key={k} x1={e.handle.x} x2={e.handle.x + e.handle.width} y1={h / 2 + k * e.handle.step} y2={h / 2 + k * e.handle.step} />
            ))}
          </g>
        ) : null}
        {tab.sidebarItem?.thumbnail ? (
          <image href={tab.sidebarItem.thumbnail} x={lead + m.iconX} y={(h - 24) / 2} width={24} height={24} />
        ) : (
          <svg x={lead + m.iconX} y={(h - 24) / 2} width={24} height={24} viewBox="0 0 24 24" overflow="visible" color={m.tint[scheme]}>
            {tab.icon}
          </svg>
        )}
        {lines.map((line, k) => (
          <text key={k} x={lead + m.titleX} y={(h - m.titleSize * 1.235 - (lines.length - 1) * e.lineStep) / 2 + m.titleSize * INTER_ASCENT + k * e.lineStep} fill={scheme === "dark" ? "#fff" : "#000"} fontFamily="Inter" fontSize={m.titleSize} fontWeight={m.titleWeight}>
            {line}
          </text>
        ))}
      </svg>
    );
  };
  return (
    <>
      <div
        className="tab-bar__layer pad-sidebar__hits"
        style={{ left: 0, top: 0, width: panel.width, height: panel.height, touchAction: "none", clipPath: edit.scroller.y > 0 ? `inset(${side.edit.y + side.edit.height}px 0 0 0)` : undefined }}
        onWheel={edit.scroller.onWheel}
        onPointerDown={edit.scroller.press}
      >
        {side.rows.filter((row) => !(row.kind === "tab" && row.gone)).map((row) =>
          row.kind === "tab" ? (
            <button
              key={`tab-${row.index}`}
              type="button"
              className="tab-bar__hit"
              aria-label={items[row.index].title}
              aria-current={!editing && row.index === selected ? "page" : undefined}
              aria-pressed={editing ? edit.checked(row.index) : undefined}
              style={{ left: row.frame.x, top: row.frame.y, width: row.frame.width, height: row.frame.height }}
              // In Edit mode a row checks or unchecks its tab.
              onClick={(event) => {
                if (edit.scroller.takeClick()) return;
                if (!editing) return onSelect(row.index, event.detail === 0 ? performance.now() : event.timeStamp);
                if (!edit.takeRowClick() && rowKind(items[row.index]).check) edit.toggle(row.index);
              }}
              // Any row but a fixed one can be dragged, unchecked ones too: at once from its handle, or by moving or holding its body.
              onPointerDown={
                editing && rowKind(items[row.index]).draggable
                  ? (event) => {
                      event.stopPropagation();
                      edit.press(row.index);
                      const handle = rowKind(items[row.index]).handle && event.clientX - event.currentTarget.getBoundingClientRect().x > PAD_EDIT.handle.x - 8;
                      edit.pressRow(row.index, row.frame, rowContents(row, items[row.index]), handle, event);
                    }
                  : undefined
              }
            />
          ) : (
            <button
              key={`header-${row.title}`}
              type="button"
              className="tab-bar__hit"
              aria-label={row.title}
              aria-expanded={!row.collapsed}
              style={{ left: row.frame.x, top: row.frame.y, width: row.frame.width, height: row.frame.height }}
              onClick={() => onToggleSection(row.title)}
            />
          ),
        )}
        {editing
          ? side.rows.map((row) =>
              row.kind === "tab" && !row.gone && items[row.index].sidebarItem?.onDelete ? (
                <button
                  key={`delete-${row.index}`}
                  type="button"
                  className="tab-bar__hit"
                  aria-label={`Delete ${items[row.index].title}`}
                  style={{ left: row.frame.x, top: row.frame.y, width: PAD_EDIT.check.x + PAD_EDIT.check.size + 8, height: row.frame.height }}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => edit.deleteRow(row.index)}
                />
              ) : null,
            )
          : null}
      </div>
    </>
  );
}

/** Everything on the sidebar's glass: the navigation bar's buttons and the rows. */
function SidebarContents({
  side,
  items,
  selected,
  scheme,
  measure,
  vibrant = true,
  alpha = 1,
  style,
  edit,
  onHide,
}: {
  side: SidebarLayout;
  items: TabItem[];
  selected: number;
  scheme: Scheme;
  measure: MeasureText;
  /** Edit mode (absent: never shown). */
  /** Hide the sidebar (its toggle), at this event time. */
  onHide?: (time: number) => void;
  edit?: EditControls;
  /** Vibrant fills and secondary text (backdrop filters); flat stand-ins otherwise (inside translucent groups). */
  vibrant?: boolean;
  /** Fade (applied to each piece: an opacity group around glass would cut it off from the page). */
  alpha?: number;
  style?: CSSProperties;
}) {
  const m = PAD_SIDEBAR;
  const e = PAD_EDIT;
  const fade = { "--pad-glass-alpha": alpha } as CSSProperties;
  // Fading, the rows are soft and slide (SIDEBAR_FADE): only their ink's masks and text, never a backdrop filter's parent.
  const sigma = SIDEBAR_FADE.blur * (1 - alpha);
  const slide = SIDEBAR_FADE.slide * (1 - alpha);
  const moved = slide > 0 ? `translateY(${slide}px)` : undefined;
  const editState = edit?.state ?? { rows: 0, bar: 0, indent: 0, chrome: false };
  const editing = editState.chrome;
  const focus = edit?.selectionFocus ?? false;
  const blue = (index: number) => focus && index === selected && (!editing || ((edit?.checked(index) ?? true) && rowKind(items[index]).capsule));
  const blueFill = editState.selectionFill ?? m.focusFill[scheme];
  // A lifted row stays dimmed where it was.
  // A lifted row is a gap over the list, dimmed at home while its copy is out of it.
  const rowAlpha = (row: { index: number; alpha?: number }) => (row.alpha ?? 1) * (edit?.liftedRow === row.index ? (edit.rowDragOut ? e.drag.sourceAlpha : 0) : editing && edit?.pressedRow === row.index ? e.drag.pressedAlpha : 1);
  // Edit mode moves each row's icon and title over for its checkmark.
  const indentOf = (tab: TabItem) => (rowKind(tab).check || tab.sidebarItem?.onDelete ? e.indent * editState.indent : 0);
  // The buttons' labels and targets are their glass's children: pressed, all of it grows, glows and stretches as one
  // (`.interactive()`, as the buttons demo's; iOS: Edit, Done, Reset, the toggle ~1.4x, the label dimmed by the glow).
  const labelStyle: CSSProperties = { position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none", userSelect: "none", opacity: alpha, filter: sigma > 0 ? `blur(${sigma}px)` : undefined };
  const buttonLabel = (text: string, rect: Rect) => (
    <svg aria-hidden="true" width={rect.width} height={rect.height} style={labelStyle}>
      <text x={(rect.width - measure(text, m.headerWeight, m.titleSize)) / 2} y={labelTop(rect) + baseline} fill={ink} fontFamily="Inter" fontSize={m.titleSize} fontWeight={m.headerWeight}>
        {text}
      </text>
    </svg>
  );
  // Acts on release over the button (pressed glass captures the pointer, so a click comes wherever it lifts).
  const target = (label: string, action: (time: number) => void) => (
    <button
      type="button"
      className="tab-bar__hit"
      aria-label={label}
      style={{ left: 0, top: 0, width: "100%", height: "100%" }}
      onClick={(event) => {
        if (event.detail === 0) return action(performance.now());
        const box = event.currentTarget.getBoundingClientRect();
        if (event.clientX >= box.left - BUTTON_SLOP && event.clientX <= box.right + BUTTON_SLOP && event.clientY >= box.top - BUTTON_SLOP && event.clientY <= box.bottom + BUTTON_SLOP) action(event.timeStamp);
      }}
    />
  );
  const ink = scheme === "dark" ? "#fff" : "#000";
  const secondary = vibrant ? "#fff" : m.secondary[scheme];
  const tint = m.tint[scheme];
  const baseline = m.titleSize * INTER_ASCENT;
  const editWidth = measure("Edit", m.headerWeight, m.titleSize);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  // The vibrant layers cover only what they mask (each is a backdrop filter, re-run every frame of a morph).
  const tabs = side.rows.filter((row) => row.kind === "tab");
  const tabsTop = Math.min(...tabs.map((row) => row.frame.y));
  const iconBox = tabs.length
    ? { x: tabs[0].frame.x + m.iconX - 2, y: tabsTop, width: 28 + e.indent, height: Math.max(...tabs.map((row) => row.frame.y + row.frame.height)) - tabsTop }
    : null;
  const secondaryRows = side.rows.filter((row) => row.kind === "header" || badgeText(items[row.index].badge) || items[row.index].sidebarItem?.locked);
  const secondaryBox = secondaryRows.length
    ? {
        x: secondaryRows[0].frame.x,
        y: Math.min(...secondaryRows.map((row) => row.frame.y)),
        width: secondaryRows[0].frame.width,
        height: Math.max(...secondaryRows.map((row) => row.frame.y + row.frame.height)) - Math.min(...secondaryRows.map((row) => row.frame.y)),
      }
    : null;
  // The capsules by what differs: strength, and the focused selection's solid blue.
  const capsuleGroups: { opacity: number; solid?: string; path: string }[] = [];
  if (editing) {
    for (const row of side.rows) {
      if (row.kind !== "tab") continue;
      const kind = rowKind(items[row.index]);
      const shown = edit?.checked(row.index);
      if (!kind.capsule || !(shown || (focus && row.index === selected))) continue;
      const opacity = alpha * rowAlpha(row) * (shown ? 1 : e.drag.sourceAlpha);
      const solid = blue(row.index) ? blueFill : undefined;
      let group = capsuleGroups.find((g) => g.opacity === opacity && g.solid === solid);
      if (!group) capsuleGroups.push((group = { opacity, solid, path: "" }));
      const { x, y, width: w, height: h } = row.frame;
      const r = PAD_EDIT.rowRadius;
      group.path += `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
    }
  }
  // Rows scrolled up stop at the navigation bar.
  const scrolledUnder = edit && edit.scroller.y > 0 ? side.edit.y + side.edit.height : 0;
  const ids = { fill: `fill-${uid}`, secondary: `secondary-${uid}`, mask: `vibrant-${uid}`, ink: `ink-${uid}`, icons: `icons-${uid}` };
  return (
    <div className="pad-sidebar__contents" style={{ width: side.panel.width, height: side.panel.height, ...style }}>
      {/* The panel takes what its buttons and rows don't: nothing goes through to the scrim or the page. */}
      {onHide ? <div style={{ position: "absolute", inset: 0, pointerEvents: "auto" }} /> : null}
      {/* The navigation bar's buttons, far enough apart never to merge, even pressed: glass of their own. In one
          container, a press rebuilt the shared layer's maps every frame (a worker busy all through it, 326 render passes
          a frame against 105 at rest). All four stay mounted; the hidden ones are left out of the glass. */}
      <div className="pad-fade" style={{ position: "absolute", inset: 0, pointerEvents: "none", transform: moved, ...fade }}>
        <GlassEffect
          standalone
          glass={{ tint: e.doneTint[scheme], interactive: true }}
          shape={{ type: "circle" }}
          width={side.done.width}
          height={side.done.height}
          className="pad-fade"
          style={{ position: "absolute", left: side.done.x, top: side.done.y, pointerEvents: "auto", ...fade, ...shownIf(editing) }}
        >
          {/* Dark: iOS's prominent glass is a flat fill, under its checkmark. */}
          {e.doneFill[scheme] && editing ? <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: e.doneFill[scheme]!, opacity: alpha }} /> : null}
          <svg aria-hidden="true" width={side.done.width} height={side.done.height} style={labelStyle}>
            <g transform={`translate(${side.done.width / 2} ${side.done.height / 2})`}>
              <DoneGlyph />
            </g>
          </svg>
          {onHide && edit && editing ? target("Done", edit.exit) : null}
        </GlassEffect>
        <GlassEffect
          standalone
          glass={{ interactive: true }}
          width={side.reset.width}
          height={side.reset.height}
          className="pad-fade"
          style={{ position: "absolute", left: side.reset.x, top: side.reset.y, pointerEvents: "auto", ...fade, ...shownIf(editing) }}
        >
          {buttonLabel("Reset", side.reset)}
          {onHide && edit && editing ? target("Reset", () => edit.reset()) : null}
        </GlassEffect>
        <GlassEffect
          standalone
          glass={{ interactive: true }}
          width={side.edit.width}
          height={side.edit.height}
          className="pad-fade"
          style={{ position: "absolute", left: side.edit.x, top: side.edit.y, pointerEvents: "auto", ...fade, ...shownIf(!editing && (edit?.available ?? false)) }}
        >
          {edit?.available ? buttonLabel("Edit", side.edit) : null}
          {onHide && edit?.available && !editing ? target("Edit", edit.enter) : null}
        </GlassEffect>
        <GlassEffect
          standalone
          glass={{ interactive: true }}
          shape={{ type: "circle" }}
          width={side.toggle.width}
          height={side.toggle.height}
          className="pad-fade"
          style={{ position: "absolute", left: side.toggle.x, top: side.toggle.y, pointerEvents: "auto", ...fade, ...shownIf(!editing) }}
        >
          <svg aria-hidden="true" width={side.toggle.width} height={side.toggle.height} color={ink} style={labelStyle}>
            {side.variant === "duo" ? (
              // sidebar.left, centered (its ink spans 2.1-21.5 x 1.5-16.9), drawn into a 30.67 x 24 view: 1.29x.
              <g transform={`translate(${side.toggle.width / 2} ${side.toggle.height / 2}) scale(1.29) translate(-11.8 -9.2)`}>
                <SidebarGlyph />
              </g>
            ) : (
              <g transform="translate(6.5 10)">
                <HideSidebarGlyph />
              </g>
            )}
          </svg>
          {onHide && !editing ? target("Hide Sidebar", onHide) : null}
        </GlassEffect>
      </div>
      {editing && edit?.flashRow != null
        ? side.rows.map((row) =>
            row.kind === "tab" && row.index === edit.flashRow && rowKind(items[row.index]).capsule ? (
              <div key="flash" className="pad-sidebar__selection pad-sidebar__flash" style={{ left: row.frame.x, top: row.frame.y, width: row.frame.width, height: row.frame.height, borderRadius: e.rowRadius }} />
            ) : null,
          )
        : null}
      {/* Edit mode: rows with a capsule of fill, all in one filter (a long list paid one each); a row at another strength in another. */}
      {editing
        ? capsuleGroups.map(({ opacity, path, solid }) => (
            <div
              key={`${opacity}-${solid ?? ""}`}
              className="pad-sidebar__selection"
              style={{
                left: 0,
                top: 0,
                width: side.panel.width,
                height: side.panel.height,
                clipPath: `path("${path}")`,
                opacity,
                ...(solid ? { background: solid } : vibrant ? { backdropFilter: `url(#${ids.fill})` } : { background: m.selectedFill[scheme] }),
              }}
            />
          ))
        : null}
      {side.rows.map((row) =>
        !editing && row.kind === "tab" && row.index === selected ? (
          <div
            key="selected"
            className="pad-sidebar__selection"
            style={{
              left: row.frame.x,
              top: row.frame.y,
              width: row.frame.width,
              height: row.frame.height,
              borderRadius: row.frame.height / 2,
              opacity: alpha,
              transform: moved,
              ...(blue(row.index) ? { background: blueFill } : vibrant ? { backdropFilter: `url(#${ids.fill})` } : { background: m.selectedFill[scheme] }),
            }}
          />
        ) : null,
      )}
      {vibrant ? (
        <>
          <svg className="tab-bar__defs" width="0" height="0" aria-hidden="true">
            <OffsetFilter id={ids.fill} offset={m.selectedOffset[scheme]} />
            <OffsetFilter id={ids.secondary} offset={m.secondaryOffset[scheme]} />
            {/* A mask's user space is the masked element's box: shift the ink to it. */}
            {sigma > 0 ? (
              <filter id={`${ids.mask}-soft`} x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation={sigma} />
              </filter>
            ) : null}
            <mask id={ids.mask} maskUnits="userSpaceOnUse" x="0" y="0" width={side.panel.width} height={side.panel.height}>
              <g transform={secondaryBox ? `translate(${-secondaryBox.x} ${-secondaryBox.y + slide})` : undefined} filter={sigma > 0 ? `url(#${ids.mask}-soft)` : undefined}>
                <SecondaryInk side={side} items={items} fill="#fff" editing={editing} />
              </g>
            </mask>
            <SrgbFilter id={ids.ink}>
              <feColorMatrix type="matrix" values={inkMatrix(scheme)} />
            </SrgbFilter>
            <mask id={ids.icons} maskUnits="userSpaceOnUse" x="0" y="0" width={side.panel.width} height={side.panel.height} style={{ color: "#fff" }}>
              <g transform={iconBox ? `translate(${-iconBox.x} ${-iconBox.y + slide})` : undefined} filter={sigma > 0 ? `url(#${ids.mask}-soft)` : undefined}>
              {side.rows.map((row) =>
                row.kind === "tab" && !blue(row.index) && !items[row.index].sidebarItem?.thumbnail ? (
                  <svg key={row.index} opacity={rowAlpha(row)} x={row.frame.x + indentOf(items[row.index]) + m.iconX} y={row.frame.y + (row.frame.height - 24) / 2} width={24} height={24} viewBox="0 0 24 24" overflow="visible">
                    {items[row.index].icon}
                  </svg>
                ) : null,
              )}
              </g>
            </mask>
          </svg>
          {secondaryBox ? (
            <div
              className="pad-sidebar__vibrant"
              style={{
                left: secondaryBox.x,
                top: secondaryBox.y,
                width: secondaryBox.width,
                height: secondaryBox.height,
                backdropFilter: `url(#${ids.secondary})`,
                mask: `url(#${ids.mask})`,
                opacity: alpha,
              }}
            />
          ) : null}
          {/* Row icons: the tint as the selected tab ink of the bars (inkMatrix), a function of the glass under them. */}
          {iconBox ? (
            <div
              className="pad-sidebar__vibrant"
              style={{
                left: iconBox.x,
                top: iconBox.y,
                width: iconBox.width,
                height: iconBox.height,
                backdropFilter: `url(#${ids.ink})`,
                mask: `url(#${ids.icons})`,
                opacity: alpha,
              }}
            />
          ) : null}
        </>
      ) : null}
      <svg className="pad-ink" width={side.panel.width} height={side.panel.height} style={{ left: 0, top: 0, opacity: alpha, transform: moved, clipPath: scrolledUnder ? `inset(${scrolledUnder}px 0 0 0)` : undefined, filter: sigma > 0 ? `blur(${sigma}px)` : undefined }} aria-hidden="true">
        {editing ? (
          <g fill={e.hintColor[scheme]} opacity={editState.rows}>
            {wrapText(e.hint.text, e.hint.width, (line) => measure(line, 400, e.hint.size)).map((line, i) => (
              <text key={i} x={side.hint.x} y={side.hint.y + i * e.hint.lineHeight + e.hint.size * INTER_ASCENT} fontFamily="Inter" fontSize={e.hint.size} fontWeight={400}>
                {line}
              </text>
            ))}
          </g>
        ) : null}
        {/* Edit mode's checkmarks and delete controls slide in from the leading edge; its handles fade in at the trailing one. */}
        {editState.indent > 0
          ? side.rows.map((row) => {
              if (row.kind !== "tab") return null;
              const tab = items[row.index];
              const kind = rowKind(tab);
              const y = row.frame.y + (row.frame.height - e.check.size) / 2;
              const at = row.frame.x + e.check.x - e.check.from * (1 - editState.indent);
              const middle = row.frame.y + row.frame.height / 2;
              return (
                <g key={`edit-${row.index}`} opacity={editState.indent * rowAlpha(row)}>
                  {kind.check ? (
                    <g transform={`translate(${at} ${y})`}>
                      <CheckGlyph checked={edit?.checked(row.index) ?? true} tint={blue(row.index) ? "#fff" : m.tint[scheme]} off={e.checkOff[scheme]} mark={blue(row.index) ? m.focusFill[scheme] : "#fff"} />
                    </g>
                  ) : null}
                  {tab.sidebarItem?.onDelete ? (
                    <g transform={`translate(${at + e.check.size / 2} ${middle})`}>
                      <circle r={e.minus.r} fill={e.minus.color[scheme]} />
                      <rect x={-e.minus.bar / 2} y={-1} width={e.minus.bar} height={2} rx={1} fill="#fff" />
                    </g>
                  ) : null}
                  {kind.handle ? (
                    <g stroke={e.handle.color[scheme]} strokeWidth={1} strokeLinecap="round">
                      {[-1, 0, 1].map((k) => (
                        <line key={k} x1={row.frame.x + e.handle.x} x2={row.frame.x + e.handle.x + e.handle.width} y1={middle + k * e.handle.step} y2={middle + k * e.handle.step} />
                      ))}
                    </g>
                  ) : null}
                </g>
              );
            })
          : null}
        {vibrant ? null : <SecondaryInk side={side} items={items} fill={secondary} editing={editing} />}
        {side.rows.map((row) => {
          if (row.kind === "header") return null;
          const tab = items[row.index];
          return (
            <g key={`tab-${row.index}`}>
              {tab.sidebarItem?.thumbnail ? (
                <image href={tab.sidebarItem.thumbnail} x={row.frame.x + indentOf(tab) + m.iconX} y={row.frame.y + (row.frame.height - 24) / 2} width={24} height={24} opacity={rowAlpha(row)} preserveAspectRatio="xMidYMid slice" />
              ) : null}
              {(vibrant && !blue(row.index)) || tab.sidebarItem?.thumbnail ? null : (
                <svg x={row.frame.x + indentOf(tab) + m.iconX} y={row.frame.y + (row.frame.height - 24) / 2} width={24} height={24} viewBox="0 0 24 24" overflow="visible" color={blue(row.index) ? "#fff" : tint}>
                  {tab.icon}
                </svg>
              )}
              {(row.lines ?? [tab.title]).map((line, k) => (
                <text
                  key={k}
                  x={row.frame.x + indentOf(tab) + m.titleX}
                  // The selected (Medium) title's UILabel is 20.5 tall, not 21: centered, it lands ½ pt lower. Edit mode selects nothing.
                  y={row.titleY + baseline + k * e.lineStep + (!editing && row.index === selected ? 0.5 : 0)}
                  fill={blue(row.index) ? "#fff" : ink}
                  opacity={rowAlpha(row)}
                  fontFamily="Inter"
                  fontSize={m.titleSize}
                  fontWeight={!editing && row.index === selected ? m.selectedTitleWeight : m.titleWeight}
                >
                  {line}
                </text>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** The sidebar's secondary ink: section headers and their chevrons, badges. In `fill`. */
function SecondaryInk({ side, items, fill, editing }: { side: SidebarLayout; items: TabItem[]; fill: string; editing: boolean }) {
  const m = PAD_SIDEBAR;
  const baseline = m.titleSize * INTER_ASCENT;
  return (
    <g fill={fill} color={fill}>
      {side.rows.map((row) => {
        if (row.kind === "header") {
          return (
            <g key={`header-${row.title}`}>
              <text x={row.frame.x + m.iconX} y={row.titleY + baseline} fontFamily="Inter" fontSize={m.titleSize} fontWeight={m.headerWeight}>
                {row.title}
              </text>
              <g transform={`translate(${row.frame.x + m.chevronX} ${row.frame.y + row.frame.height / 2 - 5.25})`}>
                {/* Pointing down, turned sideways as it collapses. */}
                <g transform={`rotate(${-90 * (row.turn ?? (row.collapsed ? 1 : 0))} 7 5.25)`}>
                  <ChevronGlyph direction="down" />
                </g>
              </g>
            </g>
          );
        }
        const badge = badgeText(items[row.index].badge);
        if (items[row.index].sidebarItem?.locked) {
          return (
            <g key={`lock-${row.index}`} transform={`translate(${row.frame.x + (editing ? PAD_EDIT.lock.edit : PAD_EDIT.lock.rest)} ${row.frame.y + row.frame.height / 2})`}>
              <path d="M-6.5 -1.5a2 2 0 0 1 2 -2h9a2 2 0 0 1 2 2v7a2 2 0 0 1 -2 2h-9a2 2 0 0 1 -2 -2Z M-4 -3.5v-2.5a4 4 0 0 1 8 0v2.5h-1.6v-2.5a2.4 2.4 0 0 0 -4.8 0v2.5Z" />
            </g>
          );
        }
        return badge ? (
          <text
            key={`badge-${row.index}`}
            x={row.frame.x + row.frame.width - m.badgeTrailing}
            y={row.titleY + baseline}
            textAnchor="end"
            fontFamily="Inter"
            fontSize={m.titleSize}
            fontWeight={m.titleWeight}
          >
            {badge}
          </text>
        ) : null;
      })}
    </g>
  );
}

/** A filter adding `offset` (0-1) to every channel, clamped: vibrant fills and text on the sidebar's glass. */
function OffsetFilter({ id, offset }: { id: string; offset: number }) {
  return (
    <SrgbFilter id={id}>
      <feComponentTransfer>
        <feFuncR type="linear" slope={1} intercept={offset} />
        <feFuncG type="linear" slope={1} intercept={offset} />
        <feFuncB type="linear" slope={1} intercept={offset} />
      </feComponentTransfer>
    </SrgbFilter>
  );
}

/** Turns the bars' glass the web renders into the sidebar's material (PAD_SIDEBAR.glassLight / glassDark), over `rect`: iPad and Duo alike. */
function SidebarGlassCorrection({ rect, scheme, opacity = 1 }: { rect: Rect; scheme: Scheme; opacity?: number }) {
  const id = `sidebar-glass-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const m = PAD_SIDEBAR;
  const rows = (matrix: number[][]) => `${matrix.map(([r, g, b, k]) => `${r} ${g} ${b} 0 ${k}`).join("  ")}  0 0 0 1 0`;
  return (
    <div
      className="pad-sidebar__vibrant"
      data-role="sidebar-material"
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, backdropFilter: `url(#${id})`, opacity }}
    >
      <svg className="tab-bar__defs" width="0" height="0" aria-hidden="true">
        <SrgbFilter id={id}>
          <feColorMatrix type="matrix" values={rows(scheme === "light" ? m.glassLight : m.glassDark)} />
        </SrgbFilter>
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * The morph between the top bar and the sidebar
 * --------------------------------------------------------------------------------------------- */

function morphProgress(kind: "open" | "close", elapsed: number) {
  const t = elapsed - SIDEBAR_MORPH.latency;
  if (kind === "open") {
    const { slide, grow } = SIDEBAR_MORPH.open;
    return { first: springProgress(t, slide.response, slide.damping), second: springProgress(t - grow.delay, grow.response, grow.damping) };
  }
  const { shrink, slide } = SIDEBAR_MORPH.close;
  return { first: springProgress(t, shrink.response, shrink.damping), second: springProgress(t - slide.delay, slide.response, slide.damping) };
}

function morphDone(kind: "open" | "close", elapsed: number) {
  const t = elapsed - SIDEBAR_MORPH.latency;
  const m = SIDEBAR_MORPH;
  return kind === "open"
    ? springSettled(t - m.open.grow.delay, m.open.grow.response, m.open.grow.damping) && springSettled(t, m.open.slide.response, m.open.slide.damping)
    : springSettled(t - m.close.slide.delay, m.close.slide.response, m.close.slide.damping) && springSettled(t, m.close.shrink.response, m.close.shrink.damping);
}

/**
 * The rows fade in soft and sliding up, the bar's labels blur out as they fade (blur σ pt and slide pt at no
 * opacity, in proportion). Measured from the opening's strobe shots, independent of their timing
 * (tools/lensfix/sidebar_blur.py): alpha 0.56 / 0.78 / 0.97 ↔ σ 4 / 2 / 0.5 pt, 16 / 8 / 2 pt below.
 */
const SIDEBAR_FADE = { blur: 9, slide: 36, barBlur: 6 };

/** Where the morph is: its rect and corner radius, and the weights of its glass pieces and inks (0-1). */
type MorphState = {
  rect: Rect;
  radius: number;
  /** The bar's capsule glass (scaled), the sidebar-wide capsule (scaled), the panel (revealed). */
  barGlass: number;
  capsuleGlass: number;
  panelGlass: number;
  barInk: number;
  sidebarInk: number;
  scrim: number;
};

const BAR_STATE = { barGlass: 1, capsuleGlass: 0, panelGlass: 0, scrim: 0 };
const SIDEBAR_STATE = { barGlass: 0, capsuleGlass: 0, panelGlass: 1, scrim: 1 };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * The glass morph (iPadOS's, traced): opening, the bar's
 * capsule slides to the sidebar's x and width while the bar's ink fades, then
 * grows to the window's height as the sidebar's contents fade in; closing,
 * the reverse (the sidebar's contents fade within ~100 ms). Over the
 * content, a scrim fades with it.
 */
function morphGeometry(kind: "open" | "close", elapsed: number, from: Rect, to: Rect): MorphState {
  const { first, second } = morphProgress(kind, elapsed);
  let rect: Rect;
  let barInk: number;
  let sidebarInk: number;
  let scrim: number;
  if (kind === "open") {
    rect = {
      x: from.x + (to.x - from.x) * first,
      width: from.width + (to.width - from.width) * first,
      y: from.y + (to.y - from.y) * second,
      height: from.height + (to.height - from.height) * second,
    };
    // iOS's labels are still there, blurred, ~230 ms in.
    barInk = clamp01(1 - first) ** 0.7;
    // iOS's rows: alpha 0.56 at 290 ms, 0.78 at 350, 0.97 at 470.
    sidebarInk = clamp01(second) ** 0.7;
    scrim = clamp01(first);
  } else {
    rect = {
      y: to.y + (from.y - to.y) * first,
      height: to.height + (from.height - to.height) * first,
      x: to.x + (from.x - to.x) * second,
      width: to.width + (from.width - to.width) * second,
    };
    // The bar's titles come in late in the slide (the capsule is still narrower than they are);
    // the sidebar's contents fade as it collapses.
    barInk = clamp01((second - 0.4) / 0.5);
    sidebarInk = clamp01(1 - first * 2);
    scrim = 1 - clamp01(second);
  }
  // How far it has narrowed from the bar to the sidebar's width, and grown down from a capsule.
  const narrowed = clamp01((from.width - rect.width) / (from.width - to.width || 1));
  const grown = clamp01((rect.height - from.height) / (to.height - from.height || 1));
  // The fixed-size glass pieces (no per-frame rebuild): the bar's capsule hands over to the
  // sidebar-wide capsule as it narrows, which hands over to the panel within ~60 pt of growth.
  const panelGlass = clamp01((rect.height - from.height) / 60);
  const capsule = 1 - panelGlass;
  // A capsule while it is a bar; corners square up as it becomes the panel.
  const radius = Math.min(from.height / 2, rect.width / 2) * (1 - grown);
  return {
    rect,
    radius,
    barGlass: capsule * (1 - narrowed),
    capsuleGlass: capsule * narrowed,
    panelGlass,
    barInk,
    sidebarInk,
    scrim,
  };
}

/**
 * The glass of the top bar, the sidebar, and the morph between them, as three
 * fixed-size pieces (rebuilding a glass's maps every frame is far too slow):
 * the bar's capsule and a sidebar-wide capsule, translated and scaled to the
 * morph's rect and cross-faded; and the sidebar's panel, revealed through a
 * rounded clip as the morph grows. Faded through their filter layers only
 * (`.pad-fade`): an opacity or clip-path group around glass is a backdrop root.
 */
type MorphGlassHandle = { writeSwell: (swell: { dw: number; dh: number; dx?: number; dy?: number }) => void; clearSwell: () => void };

function MorphGlass({
  ref,
  bar,
  panel,
  state,
  adaptable,
  scheme,
}: {
  ref?: Ref<MorphGlassHandle>;
  bar: Rect;
  panel: Rect;
  variant: "pad" | "duo";
  state: Partial<MorphState> & { barGlass: number; capsuleGlass: number; panelGlass: number };
  adaptable: boolean;
  scheme: Scheme;
}) {
  const rect = state.rect;
  const capsule = { width: panel.width, height: bar.height };
  const fade = (alpha: number) => ({ "--pad-glass-alpha": alpha, visibility: alpha > 0 ? "visible" : "hidden" }) as CSSProperties;
  const scaled = (base: { width: number; height: number }) =>
    rect
      ? {
          left: rect.x + rect.width / 2 - base.width / 2,
          top: rect.y,
          transform: `scale(${rect.width / base.width}, 1)`,
        }
      : null;
  const glassHost = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({
    writeSwell: (swell) => {
      const element = glassHost.current?.firstElementChild as HTMLElement | null;
      if (element) element.style.transform = `translate(${swell.dx ?? 0}px, ${swell.dy ?? 0}px) scale(${1 + swell.dw / bar.width}, ${1 + swell.dh / bar.height})`;
    },
    clearSwell: () => {
      const element = glassHost.current?.firstElementChild as HTMLElement | null;
      if (element) element.style.transform = "";
    },
  }));
  return (
    <>
      <div ref={glassHost} style={{ display: "contents" }}>
        <GlassEffect
          width={bar.width}
          height={bar.height}
          className="tab-bar pad-top-bar pad-fade"
          scales
          style={{
            position: "absolute",
            left: bar.x,
            top: bar.y,
            ...scaled(bar),
            ...fade(state.barGlass),
          }}
        />
      </div>
      {adaptable ? (
        <GlassEffect
          width={capsule.width}
          height={capsule.height}
          margin={12}
          className="pad-fade"
          style={{ position: "absolute", left: panel.x, top: bar.y, ...scaled(capsule), ...fade(state.capsuleGlass) }}
        />
      ) : null}
      {adaptable || state.panelGlass > 0 ? (
        <div
          className="pad-sidebar__panel-clip"
          style={
            rect
              ? { left: rect.x, top: rect.y, width: rect.width, height: rect.height, borderRadius: state.radius, visibility: state.panelGlass > 0 ? "visible" : "hidden" }
              : { left: panel.x, top: panel.y, width: panel.width, height: panel.height, visibility: state.panelGlass > 0 ? "visible" : "hidden" }
          }
        >
          <div style={{ position: "absolute", left: panel.x - (rect ? rect.x : panel.x), top: panel.y - (rect ? rect.y : panel.y) }}>
            <GlassEffect
              shape={{ type: "rect", cornerRadius: 0 }}
              width={panel.width}
              height={panel.height}
              className="pad-sidebar pad-fade"
              style={{ position: "absolute", left: 0, top: 0, ...fade(state.panelGlass) }}
            />
            <SidebarGlassCorrection rect={{ x: 0, y: 0, width: panel.width, height: panel.height }} scheme={scheme} opacity={state.panelGlass} />
          </div>
        </div>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------------------------------------
 * System glyphs (SF Symbols iOS draws itself), traced from 2x screenshots
 * --------------------------------------------------------------------------------------------- */

/** `sidebar.left`, as the top bar's toggle draws it: 24 × 18.5. */
function SidebarGlyph() {
  return (
    <g fill="none" stroke="currentColor" strokeLinecap="round">
      <rect x={2.9} y={2.3} width={17.8} height={13.8} rx={3.3} strokeWidth={1.6} />
      <line x1={9.25} y1={2.6} x2={9.25} y2={15.8} strokeWidth={1.5} />
      {[5.5, 7.75, 10].map((y) => (
        <line key={y} x1={5} y1={y} x2={7} y2={y} strokeWidth={1.1} />
      ))}
    </g>
  );
}

/** The sidebar's hide toggle: a window with a bar across its top, 30.5 × 24. */
function HideSidebarGlyph() {
  return (
    <g fill="none" stroke="currentColor" strokeLinecap="round">
      <rect x={3.3} y={2.8} width={23.65} height={18.3} rx={3.6} strokeWidth={1.6} />
      <line x1={10.7} y1={6.25} x2={19.7} y2={6.25} strokeWidth={1.4} />
    </g>
  );
}

/** `chevron.right` / `chevron.down` (page buttons 12.5 × 18; disclosure 14 × 10.5). */
function ChevronGlyph({ direction }: { direction: "right" | "left" | "down" }) {
  return direction === "left" ? (
    <path d="M9 2.5 L3 9 L9 15.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  ) : direction === "right" ? (
    <path d="M3.5 2.5 L9.5 9 L3.5 15.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  ) : (
    <path d="M1.5 2.5 L7 8 L12.5 2.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  );
}
