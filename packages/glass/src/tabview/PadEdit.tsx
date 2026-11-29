"use client";

import { type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { GlassEffect } from "../GlassEffect";
import type { MeasureText } from "./layout";
import { INTER_ASCENT, PAD_EDIT, PAD_TOP_BAR, pillMatrix, pillTable, PILL_BLUR } from "./metrics";
import { ceilPixel, topBarLayout } from "./padLayout";
import { springProgress, springSettled } from "./spring";
import { SrgbFilter } from "../SrgbFilter";

type Scheme = "light" | "dark";
type Spring = { delay: number; response: number; damping: number };

/* ------------------------------------------------------------------------------------------------
 * Timing
 * --------------------------------------------------------------------------------------------- */

type FrameSubscription = { paint: (time: number) => void; running: (now: number) => boolean; active: boolean };
const frameSubscriptions = new Set<FrameSubscription>();
let editFrame = 0;

function editFrameTick(time: number) {
  editFrame = 0;
  const due = [...frameSubscriptions].filter((subscription) => subscription.active);
  flushSync(() => {
    for (const subscription of due) subscription.paint(time);
  });
  for (const subscription of due) subscription.active = subscription.running(time);
  if (!editFrame && [...frameSubscriptions].some((subscription) => subscription.active)) editFrame = requestAnimationFrame(editFrameTick);
}

function scheduleEditFrame() {
  if (!editFrame && frameSubscriptions.size) editFrame = requestAnimationFrame(editFrameTick);
}

/**
 * Re-renders every animation frame from when any of `tokens` changes (an
 * animation starts) for as long as `running(time)` holds; returns the time of
 * the frame drawn.
 */
export function useFrame(tokens: readonly unknown[], running: (now: number) => boolean) {
  const [now, setNow] = useState(0);
  const keepGoing = useRef(running);
  useEffect(() => {
    keepGoing.current = running;
  });
  useEffect(() => {
    if (tokens.every((token) => token === null || token === undefined)) return;
    const subscription: FrameSubscription = { paint: setNow, running: (time) => keepGoing.current(time), active: true };
    frameSubscriptions.add(subscription);
    scheduleEditFrame();
    return () => {
      frameSubscriptions.delete(subscription);
      if (!frameSubscriptions.size && editFrame) {
        cancelAnimationFrame(editFrame);
        editFrame = 0;
      }
    };
    // The tokens are the dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, tokens);
  return now;
}

/** The current time (for effects and handlers). */
const clock = () => performance.now();

/** The current time, for effects and handlers (a stable function). */
export function useClock() {
  return clock;
}

const progress = (spring: Spring, elapsed: number) => springProgress(elapsed - spring.delay, spring.response, spring.damping);
const settled = (spring: Spring, elapsed: number) => springSettled(elapsed - spring.delay, spring.response, spring.damping);

/** Entering or leaving Edit mode, from the click on Edit or Done. */
export type EditTransition = { kind: "enter" | "exit"; start: number };

/**
 * How far into Edit mode each part is (0 → 1): the sidebar's rows (moving to
 * make room for the hint), the top bar and dim (fading and scaling in), the
 * rows' contents (sliding over for the checkmarks); and whether the
 * navigation bar shows Done and Reset.
 */
export type EditState = { rows: number; bar: number; indent: number; chrome: boolean; selectionFill?: string };

export function editState(transition: EditTransition | null, editing: boolean, now: number): EditState {
  if (!transition || editSettled(transition, now)) return editing ? { rows: 1, bar: 1, indent: 1, chrome: true } : { rows: 0, bar: 0, indent: 0, chrome: false };
  const elapsed = now - transition.start;
  const c = transition.kind === "enter" ? PAD_EDIT.enter : PAD_EDIT.exit;
  const to = (value: number) => (transition.kind === "enter" ? value : 1 - value);
  return {
    rows: to(progress(c.rows, elapsed)),
    bar: to(progress(c.bar, elapsed)),
    indent: to(progress(c.indent, elapsed)),
    chrome: transition.kind === "enter" ? elapsed >= c.nav : elapsed < c.nav,
    selectionFill: transition.kind === "exit" ? doneFlash(elapsed) : undefined,
  };
}

/** Done turns the selected row near black for a moment, before it's blue again (PAD_EDIT.doneFlash). */
function doneFlash(elapsed: number) {
  const { from, to, start, end } = PAD_EDIT.doneFlash;
  if (elapsed < start || elapsed >= end) return undefined;
  const u = (elapsed - start) / (end - start);
  return `rgb(${from.map((value, i) => Math.round(value + (to[i] - value) * u)).join(", ")})`;
}

export function editSettled(transition: EditTransition, now: number) {
  const elapsed = now - transition.start;
  const c = transition.kind === "enter" ? PAD_EDIT.enter : PAD_EDIT.exit;
  return elapsed > c.nav && (transition.kind === "enter" || elapsed >= PAD_EDIT.doneFlash.end) && settled(c.rows, elapsed) && settled(c.bar, elapsed) && settled(c.indent, elapsed);
}

/* ------------------------------------------------------------------------------------------------
 * The top bar in Edit mode
 * --------------------------------------------------------------------------------------------- */

export type EditBarItem = { key: string; title: string; badge?: string; cellWidth?: number; /** `.customizationBehavior(.disabled, …)`: no pill, no jiggle, no drag, secondary ink. */ fixed?: boolean };

type CellHandlers = { onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void };

type Placed = {
  platter: { x: number; width: number };
  cells: Map<string, { x: number; width: number }>;
  titles: Map<string, string>;
  /** The width the glass was rasterized at (it is scaled to the platter's). */
  glassWidth: number;
};

/** How far past the bar the shared pill filter's box reaches (a jiggling cell at the edge). */
const PILL_REACH = 6;

/** A pseudo-random phase (0-1) per item and motion, fixed for the item. */
function phase(key: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10007) / 10007;
}

/** What a sidebar row hands the bar when it is held: where it is and what its lifted copy shows. */
export type RowDrag = {
  index: number;
  key: string;
  frame: { x: number; y: number; width: number; height: number };
  contents: ReactNode;
  /** On the reorder control: it's the drag's at once, it never pans the list. */
  onHandle: boolean;
  /** `.sidebarOnly`: over the bar it shows it can't be dropped there. */
  noBar: boolean;
  title: string;
  /** The list can scroll: a finger going up or down on the row's body pans it. */
  pans: boolean;
};

export type EditBarHandle = {
  /** A press on a shown row in Edit mode: held still, it lifts and the drag is the bar's to run. */
  pressRow: (row: RowDrag, event: ReactPointerEvent<HTMLElement>) => void;
  /** The click that ends a press that lifted a row isn't a click. Clears the flag. */
  takeRowClick: () => boolean;
};

/** A press on an item, a held item, or (once it moves) the system drag iOS runs for it. */
type Drag = {
  key: string;
  row: RowDrag | null;
  pointerId: number;
  x0: number;
  y0: number;
  /** When it was held still long enough, and when it started moving. */
  held: number | null;
  moved: number | null;
  /** Over the bar's drop zone, with the item at its slot in `order`. */
  over: boolean;
  order: string[];
  /** A row's copy stays a row over the sidebar. */
  capsule: boolean;
  /** A row that can't go to the bar, over it. */
  overNoBar?: boolean;
};

/** A dropped item: flying to its slot or back to its row, or lifting away when it left the bar. */
type Landing = { key: string; kind: "slot" | "row" | "gone"; row: RowDrag | null; capsule: boolean; x: number; y: number; start: number };

/**
 * The top bar while the tab view is customized: centered on the window
 * without the sidebar toggle, `PAD_EDIT.barScale` × about its center, every
 * item on its own pill and jiggling. Held, an item lifts; moved, it is a drag
 * over the whole window: the bar opens a gap at the item under the finger,
 * dropped off the bar it leaves the bar, and a sidebar row can be dragged in.
 * Checking or unchecking a tab slides the cells over (`PAD_EDIT.customize`).
 */
export function EditTopBar({
  ref,
  items,
  pool,
  rowFrame,
  onRowMove,
  onRowDrop,
  onPan,
  search,
  width,
  safeTop,
  sidebarWidth,
  measure,
  scheme,
  appear,
  glassAppear = appear,
  onDrop,
  onRowLift,
}: {
  ref?: Ref<EditBarHandle>;
  items: EditBarItem[];
  /** Every item a drag can bring to the bar (the shown tabs). */
  pool: EditBarItem[];
  search: boolean;
  width: number;
  safeTop: number;
  /** The sidebar's width: a row's copy turns into a capsule past it. */
  sidebarWidth: number;
  measure: MeasureText;
  scheme: Scheme;
  /** Edit mode's bar progress: fades and scales the bar in (0-1). */
  appear: number;
  /** Its glass's opacity (the top bar's own, when the bar alone goes into Edit mode). */
  glassAppear?: number;
  /** A drop: the bar's new order, and the item that left it (dropped off the bar). */
  onDrop: (order: string[], left: string | null) => void;
  /** The row a drag lifted (its own row dims), or null once it's back. */
  onRowLift: (index: number | null) => void;
  /** Where a row is now, for its copy to land on. */
  rowFrame: (index: number) => RowDrag["frame"] | null;
  /** A lifted row's copy moved to (x, y): over the list, the rows make room. */
  onRowMove: (index: number, x: number, y: number) => void;
  /** Let go: `committed` keeps the list's new order (over the list, in its own section), else it goes back. */
  onRowDrop: (index: number, committed: boolean) => void;
  /** A press on a row's body turned out to be a pan of the list. */
  onPan: (event: PointerEvent) => void;
}) {
  const m = PAD_TOP_BAR;
  const e = PAD_EDIT;
  const [drag, setDrag] = useState<Drag | null>(null);
  const [landing, setLanding] = useState<Landing | null>(null);
  const item = (key: string) => pool.find((i) => i.key === key) ?? items.find((i) => i.key === key);
  const moving = drag !== null && drag.moved !== null;
  // Over the bar the item keeps a gap; off it, a cell has left (a row's tab stays where it is till it's dropped there).
  const keys = useMemo(() => (!moving || !drag ? items.map((i) => i.key) : drag.over ? drag.order : items.map((i) => i.key)), [moving, drag, items]);
  const ordered = useMemo(() => keys.map((key) => (pool.find((i) => i.key === key) ?? items.find((i) => i.key === key))!).filter(Boolean), [keys, pool, items]);
  const layoutItems = useMemo(() => ordered.map((i) => ({ title: i.title, badge: i.badge })), [ordered]);
  const layoutWidths = useMemo(
    () => ordered.map((i) => i.cellWidth ?? ceilPixel(m.sfScale * measure(i.title, m.selectedTitleWeight, m.titleSize) + m.sfMargin) + (i.fixed ? 0 : e.cellExtra)),
    [ordered, measure, m.sfScale, m.selectedTitleWeight, m.titleSize, m.sfMargin, e.cellExtra],
  );
  const bar = useMemo(() => topBarLayout(layoutItems, { toggle: false, search }, { width }, safeTop, measure, 0, layoutWidths), [layoutItems, search, width, safeTop, measure, layoutWidths]);
  const target: Placed = {
    platter: { x: bar.platter.x, width: bar.platter.width },
    cells: new Map(bar.cells.map((c) => [ordered[c.index].key, { x: c.frame.x, width: c.frame.width }])),
    titles: new Map(pool.map((i) => [i.key, i.title])),
    glassWidth: bar.platter.width,
  };
  const signature = `${bar.platter.x}:${bar.platter.width}|${[...target.cells].map(([k, c]) => `${k}@${c.x}`).join(",")}`;

  // Changes of layout animate from what was last drawn (in flight included).
  const drawn = useRef<Placed | null>(null);
  const [anim, setAnim] = useState<{ from: Placed; removed: Map<string, { x: number; width: number; title: string }>; start: number; signature: string } | null>(null);
  const lastSignature = useRef(signature);
  useLayoutEffect(() => {
    if (lastSignature.current === signature) return;
    lastSignature.current = signature;
    const from = drawn.current;
    if (!from) return;
    const removed = new Map<string, { x: number; width: number; title: string }>();
    for (const [key, cell] of from.cells) if (!target.cells.has(key) && key !== drag?.key && key !== landing?.key) removed.set(key, { ...cell, title: from.titles.get(key) ?? "" });
    setAnim({ from, removed, start: clock(), signature });
    // Only a new layout starts an animation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  const c = e.customize;
  const d = e.drag;
  const animating = (time: number) => anim !== null && !(settled(c.slide, time - anim.start) && settled(c.fade, time - anim.start));
  const lifting = (time: number) => drag !== null && drag.row === null && drag.held !== null && time - (drag.moved ?? drag.held) < 600;
  const landingFor = (l: Landing) => (l.kind === "gone" ? d.goneMs : d.landMs + d.landFadeMs);
  const landed = (time: number) => landing !== null && time - landing.start < landingFor(landing);
  const now = useFrame([anim, drag?.held, drag?.moved, landing], (time) => animating(time) || lifting(time) || landed(time));
  const live = anim !== null && animating(now) ? anim : null;
  const elapsed = live ? now - live.start : Infinity;
  const slide = live ? progress(c.slide, elapsed) : 1;
  const fade = live ? progress(c.fade, elapsed) : 1;
  const lerp = (a: number, b: number) => a + (b - a) * slide;
  const platter = live
    ? { x: lerp(live.from.platter.x, target.platter.x), width: lerp(live.from.platter.width, target.platter.width) }
    : target.platter;
  // The glass keeps its size while the bar resizes (rasterizing a new one stalls the main thread), scaled to
  // fit; it takes the new size once the animation that follows a change has settled.
  const [glassWidth, setGlassWidth] = useState(target.platter.width);
  const [firstSignature] = useState(signature);
  if (!live && !moving && (anim ? anim.signature : firstSignature) === signature && glassWidth !== target.platter.width) setGlassWidth(target.platter.width);
  const cells = bar.cells.map((cell) => {
    const key = ordered[cell.index].key;
    const from = live?.from.cells.get(key);
    const x = live ? lerp(from ? from.x : cell.frame.x + (live.from.platter.x - target.platter.x), cell.frame.x) : cell.frame.x;
    return { key, cell, x, alpha: live && !from ? fade : 1 };
  });
  const gone = live
    ? [...live.removed].map(([key, cell]) => ({ key, x: cell.x + (platter.x - live.from.platter.x), width: cell.width, title: cell.title, alpha: 1 - fade }))
    : [];
  useEffect(() => {
    drawn.current = { platter, titles: target.titles, glassWidth, cells: new Map(cells.map((cell) => [cell.key, { x: cell.x, width: cell.cell.frame.width }])) };
  });

  // Held, an item grows the bar a little more (a quick spring); moved, it has left and the bar goes back.
  const heldUp = drag && !drag.row && drag.held !== null ? springProgress(now - drag.held, 0.3, 1) : 0;
  const lift = drag?.moved != null ? heldUp * (1 - springProgress(now - drag.moved, 0.3, 1)) : heldUp;
  const scale = 1 + (e.barScale - 1) * appear + (d.lift - 1) * lift;
  const cx = bar.platter.x + bar.platter.width / 2;
  const cy = bar.platter.y + bar.platter.height / 2;
  const ink = scheme === "dark" ? "#fff" : "#000";

  // The drag follows the finger on the window: the cell it began on goes away under it.
  const preview = useRef<HTMLDivElement>(null);
  const at = useRef({ x: 0, y: 0, grabX: 0, grabY: 0 });
  const box = useRef<DOMRect | null>(null);
  const rowClick = useRef(false);
  const holdTimer = useRef(0);
  const latest = useRef({ drag, target, scale, cx, items });
  useLayoutEffect(() => {
    latest.current = { drag, target, scale, cx, items };
  });
  const press = (key: string, row: RowDrag | null, event: ReactPointerEvent<HTMLElement>) => {
    if (latest.current.drag || (event.pointerType === "mouse" && event.button !== 0)) return;
    box.current = event.currentTarget.closest(".tab-view")!.getBoundingClientRect();
    rowClick.current = false;
    setDrag({ key, row, pointerId: event.pointerId, x0: event.clientX, y0: event.clientY, held: null, moved: null, over: false, order: [], capsule: row === null });
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => {
      if (row) {
        rowClick.current = true;
        onRowLift(row.index);
      }
      setDrag((last) => (last && last.key === key ? { ...last, held: performance.now() } : last));
    }, row ? d.holdRow : d.hold);
  };
  useImperativeHandle(ref, () => ({
    pressRow: (row, event) => press(row.key, row, event),
    takeRowClick: () => {
      const taken = rowClick.current;
      rowClick.current = false;
      return taken;
    },
  }));
  // While it moves, the copy's position is the drag's alone (a render doesn't touch it).
  useLayoutEffect(() => {
    if (moving && preview.current) preview.current.style.transform = `translate(${at.current.x}px, ${at.current.y}px)`;
  });
  const pointerId = drag?.pointerId;
  useEffect(() => {
    if (pointerId === undefined) return;
    const place = () => {
      if (preview.current) preview.current.style.transform = `translate(${at.current.x}px, ${at.current.y}px)`;
    };
    const onMove = (event: PointerEvent) => {
      const { target: placed, scale: s, cx: middle } = latest.current;
      let last = latest.current.drag;
      if (!last || event.pointerId !== last.pointerId) return;
      const distance = Math.hypot(event.clientX - last.x0, event.clientY - last.y0);
      if (last.held === null) {
        // Moving before the hold is up starts the drag at once, as on a real iPad.
        if (distance < d.start) return;
        window.clearTimeout(holdTimer.current);
        // But a finger going up or down a row's body pans a list that can scroll; its handle never does (iOS 27.2: the handle takes the touch in ~17 ms).
        if (last.row?.pans && !last.row.onHandle && event.pointerType === "touch" && Math.abs(event.clientY - last.y0) > Math.abs(event.clientX - last.x0)) {
          rowClick.current = true;
          setDrag(null);
          onPan(event);
          return;
        }
        if (last.row) {
          rowClick.current = true;
          onRowLift(last.row.index);
        }
        last = { ...last, held: performance.now() };
      }
      const x = event.clientX - box.current!.left;
      const y = event.clientY - box.current!.top;
      if (last.moved === null && distance < d.start) return;
      let next = last;
      if (last.moved === null) {
        // The copy starts where the item is, the finger keeps its place on it (a row's capsule comes to sit above the finger).
        const startX = last.row ? last.row.frame.x + last.row.frame.width / 2 : middle + ((placed.cells.get(last.key)?.x ?? 0) + (placed.cells.get(last.key)?.width ?? 0) / 2 - middle) * s;
        const startY = last.row ? last.row.frame.y + last.row.frame.height / 2 : latest.current.drag ? bar.cells[0].frame.y + m.cellHeight / 2 : y;
        at.current = { x: startX, y: startY, grabX: last.x0 - box.current!.left - startX, grabY: last.y0 - box.current!.top - startY };
        next = { ...last, moved: performance.now(), order: latest.current.items.map((i) => i.key) };
      }
      const capsule = next.row ? x > sidebarWidth + d.capsuleAfter : true;
      at.current.x = x - (capsule && next.row ? 0 : at.current.grabX);
      at.current.y = y - (capsule && next.row ? d.rowCapsuleAbove : at.current.grabY);
      place();
      const over = y <= d.barZone && !next.row?.noBar;
      if (next.row) onRowMove(next.row.index, at.current.x, at.current.y);
      let order = next.order;
      if (over) {
        // The item goes ahead of the cell under the finger (past a cell's far edge, it's past it).
        const fx = middle + (x - middle) / s;
        const others = (order.includes(next.key) ? order : latest.current.items.map((i) => i.key)).filter((k) => k !== next.key);
        // Never ahead of a fixed item.
        let slot = 0;
        for (const k of others) {
          const cell = placed.cells.get(k);
          if (cell && (fx > cell.x + cell.width || latest.current.items.find((i) => i.key === k)?.fixed)) slot++;
        }
        order = [...others.slice(0, slot), next.key, ...others.slice(slot)];
        if (order.join() === next.order.join()) order = next.order;
      }
      const overNoBar = y <= d.barZone && Boolean(next.row?.noBar);
      if (next !== last || over !== last.over || capsule !== last.capsule || order !== last.order || overNoBar !== last.overNoBar) setDrag({ ...next, over, capsule, order, overNoBar });
    };
    const finish = (event: PointerEvent, dropped: boolean) => {
      const { drag: last, items: current } = latest.current;
      if (!last || event.pointerId !== last.pointerId) return;
      window.clearTimeout(holdTimer.current);
      setDrag(null);
      if (last.held === null) return;
      const start = performance.now();
      const shown = current.map((i) => i.key);
      if (last.moved === null) {
        // Held and let go where it was.
        setLanding({ key: last.key, kind: last.row ? "row" : "slot", row: last.row, capsule: !last.row, x: at.current.x, y: at.current.y, start: start - d.landMs });
      } else if (dropped && last.over) {
        setLanding({ key: last.key, kind: "slot", row: last.row, capsule: true, x: at.current.x, y: at.current.y, start });
        onDrop(last.order, null);
        if (last.row) onRowDrop(last.row.index, false);
      } else if (dropped && !last.row) {
        setLanding({ key: last.key, kind: "gone", row: null, capsule: true, x: at.current.x, y: at.current.y, start });
        onDrop(shown.filter((key) => key !== last.key), last.key);
      } else {
        setLanding({ key: last.key, kind: "row", row: last.row, capsule: last.capsule, x: at.current.x, y: at.current.y, start });
        if (last.row) onRowDrop(last.row.index, dropped);
      }
    };
    const onUp = (event: PointerEvent) => finish(event, true);
    const onCancel = (event: PointerEvent) => finish(event, false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
    // Bound for one press; what changes during it comes through `latest`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointerId]);
  useEffect(() => () => window.clearTimeout(holdTimer.current), []);
  // A landing ends; a row's copy gone back, its own row comes back.
  useEffect(() => {
    if (!landing) return;
    const timer = window.setTimeout(() => {
      setLanding(null);
      if (landing.row) onRowLift(null);
    }, landing.start + landingFor(landing) - performance.now());
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landing]);

  // The jiggle: three near-sine motions per item, a random phase each. One filter draws all the pills, clipped to where
  // they are this frame (one each was 25 passes a frame more, under everything else Edit mode redraws); the titles follow.
  const pillLayer = useRef<HTMLDivElement>(null);
  const jiggled = useRef(new Map<string, HTMLDivElement>());
  const phases = useRef(new Map<string, [number, number, number]>());
  const placedPills = useRef<{ key: string; x: number; y: number; width: number; alpha: number }[]>([]);
  const layerAt = useRef({ x: 0, y: 0 });
  const jiggleRef = (key: string, element: HTMLDivElement | null) => {
    if (element) jiggled.current.set(key, element);
    else jiggled.current.delete(key);
  };
  const barShown = appear > 0 || glassAppear > 0;
  useEffect(() => {
    if (!barShown) return;
    const j = e.jiggle;
    let frame = 0;
    const tick = (time: number) => {
      const seconds = time / 1000;
      let path = "";
      for (const cell of placedPills.current) {
        let own = phases.current.get(cell.key);
        if (!own) {
          own = [phase(cell.key, 1), phase(cell.key, 2), phase(cell.key, 3)];
          phases.current.set(cell.key, own);
        }
        const dx = j.shift * -Math.cos(2 * Math.PI * (j.xHz * seconds + own[0]));
        const dy = j.shift * -Math.cos(2 * Math.PI * (j.yHz * seconds + own[1]));
        const degrees = j.degrees * -Math.cos(2 * Math.PI * (j.hz * seconds + own[2]));
        const element = jiggled.current.get(cell.key);
        if (element) element.style.transform = `translate(${dx.toFixed(3)}px, ${dy.toFixed(3)}px) rotate(${degrees.toFixed(3)}deg)`;
        if (cell.alpha < 1) continue;
        const r = m.cellHeight / 2;
        const half = cell.width / 2 - e.pillInset - r;
        const cos = Math.cos((degrees * Math.PI) / 180);
        const sin = Math.sin((degrees * Math.PI) / 180);
        const ox = cell.x + cell.width / 2 + dx - layerAt.current.x;
        const oy = cell.y + r + dy - layerAt.current.y;
        const point = (u: number, v: number) => `${(ox + u * cos - v * sin).toFixed(2)} ${(oy + u * sin + v * cos).toFixed(2)}`;
        path += `M${point(-half, -r)}L${point(half, -r)}A${r} ${r} 0 0 1 ${point(half, r)}L${point(-half, r)}A${r} ${r} 0 0 1 ${point(-half, -r)}Z`;
      }
      // An empty path is invalid: the last clip would stay, or none at all (the whole box filtered).
      if (pillLayer.current) pillLayer.current.style.clipPath = path ? `path("${path}")` : "inset(100%)";
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [barShown]);

  const titleOf = (cellKey: string) => item(cellKey)?.title ?? "";
  const fadeGlass = { "--pad-glass-alpha": glassAppear, visibility: glassAppear > 0 ? "visible" : "hidden" } as CSSProperties;
  const handlers = (key: string) => ({ onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => press(key, null, event) });

  // The copy on top: a press held in place, the drag, or the landing.
  const cellOf = (key: string) => target.cells.get(key);
  const slotOf = (key: string) => {
    const cell = cellOf(key);
    return cell ? { x: cx + (cell.x + cell.width / 2 - cx) * scale, y: bar.platter.y + bar.platter.height / 2 } : null;
  };
  const noDrop = moving && Boolean(drag?.overNoBar);
  let copy: { item: string; row: RowDrag | null; capsule: boolean; x: number; y: number; alpha: number; scale: number; pale: boolean } | null = null;
  if (moving && drag) copy = { item: drag.key, row: drag.row, capsule: drag.capsule, x: 0, y: 0, alpha: 1, scale: 1, pale: false };
  else if (drag?.row && drag.held !== null) copy = { item: drag.key, row: drag.row, capsule: false, x: drag.row.frame.x + drag.row.frame.width / 2, y: drag.row.frame.y + drag.row.frame.height / 2, alpha: 1, scale: 1, pale: false };
  else if (landing && landed(now)) {
    const t = now - landing.start;
    if (landing.kind === "gone") {
      const u = Math.min(1, t / d.goneMs);
      copy = { item: landing.key, row: null, capsule: true, x: landing.x, y: landing.y, alpha: 1 - u * u * (3 - 2 * u) * 0.999, scale: 1 + (d.goneScale - 1) * (1 - (1 - u) ** 2), pale: false };
    } else {
      const landsOn = landing.kind === "row" && landing.row ? (rowFrame(landing.row.index) ?? landing.row.frame) : null;
      const to = landsOn ? { x: landsOn.x + landsOn.width / 2, y: landsOn.y + landsOn.height / 2 } : slotOf(landing.key);
      const u = springProgress(t, d.landResponse, 1);
      const out = Math.min(1, Math.max(0, (t - d.landMs) / d.landFadeMs));
      if (to) copy = { item: landing.key, row: landing.row, capsule: landing.kind === "row" ? false : true, x: landing.x + (to.x - landing.x) * u, y: landing.y + (to.y - landing.y) * u, alpha: 1 - out, scale: 1, pale: true };
    }
  }
  // A cell is under the copy once the copy has reached its slot.
  const landingCell = landing && landing.kind === "slot" && landed(now) && now - landing.start < d.landMs ? landing.key : null;
  const heldCell = drag && !drag.row && drag.held !== null && !moving ? drag.key : null;
  const cellLook = (key: string) => (heldCell === key ? lift : 0);

  const fixedKeys = new Set(pool.filter((i) => i.fixed).map((i) => i.key));
  const shownCells = [...gone.map((g) => ({ ...g, cellY: bar.platter.y + m.padding })), ...cells.map(({ key, cell, x, alpha }) => ({ key, x, width: cell.frame.width, title: titleOf(key), alpha, cellY: cell.frame.y }))].filter(
    (cell) => !(moving && drag?.key === cell.key && (drag.over || !drag.row)) && cell.key !== landingCell,
  );
  const layerBox = { x: Math.min(platter.x, target.platter.x) - PILL_REACH, y: bar.platter.y - PILL_REACH, width: Math.max(platter.width, target.platter.width) + PILL_REACH * 2, height: bar.platter.height + PILL_REACH * 2 };
  useLayoutEffect(() => {
    placedPills.current = shownCells.filter((cell) => cell.key !== heldCell && !fixedKeys.has(cell.key)).map((cell) => ({ key: cell.key, x: cell.x, y: cell.cellY, width: cell.width, alpha: cell.alpha }));
    layerAt.current = layerBox;
  });

  return (
    <>
      <EditPillFilter scheme={scheme} />
      <div
        className="pad-edit"
        style={{ transform: `scale(${scale})`, transformOrigin: `${cx}px ${cy}px`, visibility: appear > 0 || glassAppear > 0 ? "visible" : "hidden" }}
      >
        <div
          style={{
            position: "absolute",
            left: platter.x,
            top: bar.platter.y,
            width: platter.width,
            height: bar.platter.height,
            borderRadius: bar.platter.height / 2,
            boxShadow: e.barShadow[scheme],
            opacity: glassAppear,
            pointerEvents: "none",
          }}
        />
        <GlassEffect
          width={glassWidth}
          height={bar.platter.height}
          className="pad-top-bar pad-fade"
          // A fixed reach past the shape: cut to the viewport, it would change (and rasterize anew) as the bar scales.
          margin={30}
          scales
          style={{
            position: "absolute",
            left: platter.x + platter.width / 2 - glassWidth / 2,
            top: bar.platter.y,
            transform: platter.width !== glassWidth ? `scale(${platter.width / glassWidth}, 1)` : undefined,
            ...fadeGlass,
          }}
        />
        <div
          ref={pillLayer}
          className="tab-bar__pill"
          style={{ left: layerBox.x, top: layerBox.y, width: layerBox.width, height: layerBox.height, backdropFilter: `url(#edit-pill-${scheme})`, opacity: appear, pointerEvents: "none", clipPath: "inset(100%)" }}
        />
        {shownCells
          .map((cell) =>
            fixedKeys.has(cell.key) ? (
              <FixedCell key={cell.key} x={cell.x} y={cell.cellY} width={cell.width} title={cell.title} alpha={cell.alpha * appear} scheme={scheme} measure={measure} />
            ) : heldCell === cell.key ? (
              <LiftedCell key={cell.key} x={cell.x} y={cell.cellY} width={cell.width} title={cell.title} lift={cellLook(cell.key)} scheme={scheme} measure={measure} ink={ink} handlers={handlers(cell.key)} />
            ) : (
              <EditCell key={cell.key} cellKey={cell.key} x={cell.x} y={cell.cellY} width={cell.width} title={cell.title} alpha={cell.alpha < 1 ? cell.alpha * appear : cell.alpha} inkAlpha={appear} scheme={scheme} measure={measure} ink={ink} handlers={handlers(cell.key)} jiggle={jiggleRef} />
            ),
          )}
      </div>
      {copy ? (
        <DragCopy ref={preview} {...copy} noDrop={noDrop} title={copy.row?.title ?? titleOf(copy.item)} width={item(copy.item)?.cellWidth ?? ceilPixel(m.sfScale * measure(titleOf(copy.item), m.selectedTitleWeight, m.titleSize) + m.sfMargin) + e.cellExtra} scheme={scheme} measure={measure} ink={ink} />
      ) : null}
    </>
  );
}

/**
 * What the finger carries: a frosted capsule of the cell, or, over the sidebar,
 * a frosted copy of the row (`PAD_EDIT.drag`); centered on (x, y), which the drag
 * moves without a render.
 */
function DragCopy({ ref, row, capsule, x, y, alpha, scale, pale, title, width, scheme, measure, ink, noDrop }: {
  noDrop: boolean;
  ref: Ref<HTMLDivElement>;
  item: string;
  row: RowDrag | null;
  capsule: boolean;
  x: number;
  y: number;
  alpha: number;
  scale: number;
  pale: boolean;
  title: string;
  width: number;
  scheme: Scheme;
  measure: MeasureText;
  ink: string;
}) {
  const m = PAD_TOP_BAR;
  const e = PAD_EDIT;
  const d = e.drag;
  const cellWidth = (width - e.pillInset * 2) * e.barScale;
  const cellHeight = m.cellHeight * e.barScale;
  const w = capsule || !row ? cellWidth : row.frame.width * d.rowScale;
  const h = capsule || !row ? cellHeight : row.frame.height * d.rowScale;
  const titleWidth = measure(title, m.titleWeight, m.titleSize);
  return (
    <div ref={ref} className="pad-edit__copy" style={{ transform: `translate(${x}px, ${y}px)`, opacity: alpha }}>
      <div
        className="pad-edit__copy-body"
        style={{
          width: w,
          height: h,
          left: -w / 2,
          top: -h / 2,
          borderRadius: h / 2,
          transform: scale !== 1 ? `scale(${scale})` : undefined,
          background: (row ? d.copy : d.cellCopy)[scheme],
          boxShadow: pale ? "none" : d.copyShadow,
        }}
      >
        <svg className="pad-ink" width={w} height={h} style={{ left: 0, top: 0, opacity: capsule || !row ? 1 : 0 }} aria-hidden="true">
          <g transform={`translate(${w / 2} ${h / 2}) scale(${e.barScale}) translate(${-titleWidth / 2} ${-m.cellHeight / 2 + m.titleTop + m.titleSize * INTER_ASCENT})`}>
            <text fill={ink} fontFamily="Inter" fontSize={m.titleSize} fontWeight={m.titleWeight}>
              {title}
            </text>
          </g>
        </svg>
        {row ? (
          <div className="pad-edit__copy-row" style={{ opacity: capsule ? 0 : 1, transform: `scale(${d.rowScale})`, width: row.frame.width, height: row.frame.height, left: (w - row.frame.width) / 2, top: (h - row.frame.height) / 2 }}>
            {row.contents}
          </div>
        ) : null}
      </div>
      {noDrop ? (
        <svg className="pad-ink" width={18} height={18} style={{ left: w / 2 - 12, top: -h / 2 - 8 }} viewBox="0 0 18 18" aria-hidden="true">
          <circle cx={9} cy={9} r={9} fill={d.copy[scheme]} />
          <circle cx={9} cy={9} r={5.75} fill="none" stroke={ink} strokeWidth={1.5} />
          <line x1={5} y1={5} x2={13} y2={13} stroke={ink} strokeWidth={1.5} />
        </svg>
      ) : null}
    </div>
  );
}

/**
 * One item in the Edit-mode bar: its title, jiggling with the shared pills (`EditTopBar`'s frame loop moves it). A cell
 * fading in or out has its own pill.
 */
function EditCell({
  cellKey,
  x,
  y,
  width,
  title,
  alpha,
  inkAlpha,
  scheme,
  measure,
  ink,
  handlers,
  jiggle,
}: {
  cellKey: string;
  x: number;
  y: number;
  width: number;
  title: string;
  alpha: number;
  /** The title's: fades with the bar, whose pills fade in one layer. */
  inkAlpha: number;
  scheme: Scheme;
  measure: MeasureText;
  ink: string;
  handlers: CellHandlers;
  jiggle: (key: string, element: HTMLDivElement | null) => void;
}) {
  const m = PAD_TOP_BAR;
  const height = m.cellHeight;
  const titleWidth = measure(title, m.titleWeight, m.titleSize);
  return (
    <div className="pad-edit__cell" style={{ left: x, top: y, width, height, touchAction: "none" }} {...handlers}>
      <div ref={(element) => jiggle(cellKey, element)}>
        {alpha < 1 ? <div className="tab-bar__pill" style={{ left: PAD_EDIT.pillInset, top: 0, width: width - PAD_EDIT.pillInset * 2, height, borderRadius: height / 2, backdropFilter: `url(#edit-pill-${scheme})`, opacity: alpha }} /> : null}
        <svg className="pad-ink" width={width} height={height} style={{ left: 0, top: 0, opacity: alpha < 1 ? alpha : inkAlpha }} aria-hidden="true">
          <text x={(width - titleWidth) / 2} y={m.titleTop + m.titleSize * INTER_ASCENT} fill={ink} fontFamily="Inter" fontSize={m.titleSize} fontWeight={m.titleWeight}>
            {title}
          </text>
        </svg>
      </div>
    </div>
  );
}

/** A fixed item: it stays put, its title an offset of the glass under it (`PAD_EDIT.fixedBarOffset`). */
function FixedCell({ x, y, width, title, alpha, scheme, measure }: { x: number; y: number; width: number; title: string; alpha: number; scheme: Scheme; measure: MeasureText }) {
  const m = PAD_TOP_BAR;
  const id = `fixed-title-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const titleWidth = measure(title, m.titleWeight, m.titleSize);
  return (
    <div className="pad-edit__cell" style={{ left: x, top: y, width, height: m.cellHeight }}>
      <svg className="tab-bar__defs" width="0" height="0" aria-hidden="true">
        <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={m.cellHeight}>
          <text x={(width - titleWidth) / 2} y={m.titleTop + m.titleSize * INTER_ASCENT} fill="#fff" fontFamily="Inter" fontSize={m.titleSize} fontWeight={m.titleWeight}>
            {title}
          </text>
        </mask>
      </svg>
      <div className="pad-sidebar__vibrant" style={{ width, height: m.cellHeight, backdropFilter: `url(#edit-fixed-${scheme})`, mask: `url(#${id})`, opacity: alpha }} />
    </div>
  );
}

/** The held item: a light capsule over the bar, following the finger. */
function LiftedCell({
  x,
  y,
  width,
  title,
  lift,
  scheme,
  measure,
  ink,
  handlers,
}: {
  x: number;
  y: number;
  width: number;
  title: string;
  lift: number;
  scheme: Scheme;
  measure: MeasureText;
  ink: string;
  handlers: CellHandlers;
}) {
  const m = PAD_TOP_BAR;
  const titleWidth = measure(title, m.titleWeight, m.titleSize);
  const inset = PAD_EDIT.pillInset;
  return (
    <div className="pad-edit__cell" style={{ left: x, top: y, width, height: m.cellHeight, touchAction: "none" }} {...handlers}>
      <div
        className="pad-edit__lifted"
        style={{
          left: inset,
          width: width - inset * 2,
          height: m.cellHeight,
          background: scheme === "dark" ? `rgba(120, 120, 128, ${0.5 * lift})` : `rgba(255, 255, 255, ${0.85 * lift})`,
          boxShadow: `0 ${2 * lift}px ${10 * lift}px rgba(0, 0, 0, ${0.12 * lift})`,
        }}
      />
      <svg className="pad-ink" width={width} height={m.cellHeight} style={{ left: 0, top: 0 }} aria-hidden="true">
        <text x={(width - titleWidth) / 2} y={m.titleTop + m.titleSize * INTER_ASCENT} fill={ink} fontFamily="Inter" fontSize={m.titleSize} fontWeight={m.titleWeight}>
          {title}
        </text>
      </svg>
    </div>
  );
}

/** The bars' gray selection pill: a filter of the glass under it. */
function EditPillFilter({ scheme }: { scheme: Scheme }) {
  return (
    <svg className="tab-bar__defs" width="0" height="0" aria-hidden="true">
      <SrgbFilter id={`edit-fixed-${scheme}`}>
        <feComponentTransfer>
          <feFuncR type="linear" slope={1} intercept={PAD_EDIT.fixedBarOffset[scheme]} />
          <feFuncG type="linear" slope={1} intercept={PAD_EDIT.fixedBarOffset[scheme]} />
          <feFuncB type="linear" slope={1} intercept={PAD_EDIT.fixedBarOffset[scheme]} />
        </feComponentTransfer>
      </SrgbFilter>
      <SrgbFilter id={`edit-pill-${scheme}`}>
        <feGaussianBlur stdDeviation={PILL_BLUR} edgeMode="duplicate" />
        {scheme === "light" ? (
          <feColorMatrix type="matrix" values={pillMatrix()} />
        ) : (
          <feComponentTransfer>
            <feFuncR type="table" tableValues={pillTable()} />
            <feFuncG type="table" tableValues={pillTable()} />
            <feFuncB type="table" tableValues={pillTable()} />
          </feComponentTransfer>
        )}
      </SrgbFilter>
    </svg>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Glyphs (SF Symbols iOS draws itself), traced from 2x screenshots
 * --------------------------------------------------------------------------------------------- */

/** `checkmark.circle.fill` (systemBlue disc 21.5 across, white check) or `circle` (a tertiary ring): a 26 pt box. */
export function CheckGlyph({ checked, tint, off, mark = "#fff" }: { checked: boolean; tint: string; off: string; mark?: string }) {
  return checked ? (
    <g>
      <circle cx={13} cy={13} r={10.75} fill={tint} />
      <path d="M8 14.25 L11.5 17.4 L17.4 8.6" fill="none" stroke={mark} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  ) : (
    <circle cx={13} cy={13} r={10} fill="none" stroke={off} strokeWidth={1.5} />
  );
}

/** Done's `checkmark` (17 × 16.5), around the button's center. */
export function DoneGlyph() {
  return <path d="M-9 1 L-3 8 L8 -8.5" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />;
}

/** Greedy word wrap of `text` into lines no wider than `width`. */
export function wrapText(text: string, width: number, measure: (line: string) => number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

