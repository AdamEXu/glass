"use client";

import {
  Fragment,
  memo,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import { flushSync } from "react-dom";
import { GlassEffect } from "../GlassEffect";
import { useGlassSettings } from "../GlassProvider";
import { DRAG, DUO_DRAG, type DragFrame, type DragGeometry, DragPhysics } from "./dragPhysics";
import { STRIP_EXPAND, stripExpandAt } from "./stripExpand";
import { type BarLayout, type ItemFrame, type MeasureText, padCompactLayout, phoneBarLayout, verticalBarLayout } from "./layout";
import { barMinimizeState, MinimizedChrome, useMinimizeProgress } from "./Minimize";
import { useTintDimmed } from "../presentation/layer";
import { BADGE, INK, INTER_ASCENT, inkMatrix, PAD_COMPACT, PILL_BLUR, pillMatrix, pillTable, TITLE_NUDGE } from "./metrics";
import type { TabItem } from "./TabView";
import { type Rect, sampleTap, TAP_DURATION, type TapState } from "./tapAnimation";
import { SrgbFilter, useFilterSpace } from "../SrgbFilter";
import { P3_TO_SRGB } from "../engine/colorSpace";
import { watchNear } from "../engine/warmup";
import { glassShadow, glowLevel } from "../container/motion";
import { LENS_BLEED, LENS_MAGNIFY, LENS_MARGIN, LENS_OPTICS, type LensMaps, type LensOptics, lensGlass, lensMaps, pressLift, RELEASE_LIFT_DURATION, releaseLift, TAP_LIFT_DURATION, TAP_LIFT_PEAK, tapLift } from "./lens";

/** iPhone shows at most this many items; past it the fifth becomes More. */
const MAX_PHONE_ITEMS = 5;
export const MORE_VALUE = "__more__";

type BarItem = { value: string | number; title: string; icon: ReactNode; badge?: string; iconWidth?: number };

type TabBarProps = {
  tabs: TabItem[];
  selection: string | number | undefined;
  onSelect: (value: string | number) => void;
  /** iPhone Duo: "vertical", the icon-only strip at the trailing edge. */
  layout: "stacked" | "inline" | "vertical";
  width: number;
  height: number;
  /** An iPad window of compact width: the same bar with the iPad's spacing, above this bottom safe-area inset. */
  padSafeBottom?: number;
  /** `.tabBarMinimizeBehavior`: minimized by scrolling (iPhone, portrait). */
  minimized?: boolean;
  onExpand?: () => void;
  /** `.tabViewBottomAccessory { }` (iPhone, portrait). */
  accessory?: ReactNode;
  /** The More tab is showing (its list, or a tab pushed from it): the lens rests on More. */
  moreActive?: boolean;
};

/** The floating Liquid Glass tab bar of an iPhone `TabView` (and of a compact-width iPad window). */
export function TabBar({ tabs, selection, onSelect, layout, width, height, padSafeBottom, minimized = false, onExpand, accessory, moreActive = false }: TabBarProps) {
  const measure = useInterMeasure();
  const { scheme } = useGlassSettings();
  const progress = useMinimizeProgress(minimized);
  const items = useMemo(() => barItems(tabs, layout === "vertical"), [tabs, layout]);
  const bar = useMemo(() => {
    if (!measure) return null;
    if (padSafeBottom !== undefined) {
      const metrics = { ...PAD_COMPACT, bottomInset: PAD_COMPACT.bottomGap(padSafeBottom) };
      return padCompactLayout(items, { width, height }, metrics, measure);
    }
    if (layout === "vertical") return verticalBarLayout(items, { width, height });
    return phoneBarLayout(layout, items, { width, height }, measure);
  }, [measure, layout, items, width, height, padSafeBottom]);
  // The phone's other layout (a rotation: stacked ⇄ inline), so its glyph images are ready before it is needed.
  const alternate = useMemo(() => {
    if (!measure || padSafeBottom !== undefined || layout === "vertical") return null;
    return phoneBarLayout(layout === "stacked" ? "inline" : "stacked", items, { width: height, height: width }, measure);
  }, [measure, layout, items, width, height, padSafeBottom]);
  if (!bar) return null;

  const hasMore = items.length === MAX_PHONE_ITEMS && tabs.length > MAX_PHONE_ITEMS;
  const selectedIndex = hasMore && moreActive ? MAX_PHONE_ITEMS - 1 : Math.max(
    0,
    items.findIndex((item) => item.value === selection),
    // A tab past the fourth lives under More.
    items.length === MAX_PHONE_ITEMS && tabs.length > MAX_PHONE_ITEMS && tabs.findIndex((t) => t.value === selection) >= 4 ? 4 : -1,
  );
  const screen = { width, height };
  const search = tabs.find((tab) => tab.role === "search");
  const chrome = minimized || progress.bar > 0 || accessory;
  return (
    <>
      <AnimatedBar bar={bar} alternate={alternate} items={items} selectedIndex={selectedIndex} scheme={scheme} onSelect={onSelect} minimize={{ m: progress.bar, screen }} />
      {chrome ? (
        <MinimizedChrome
          bar={bar}
          screen={screen}
          progress={progress}
          selectedIcon={items[selectedIndex].icon}
          searchIcon={search?.icon}
          searchSelected={search !== undefined && search.value === selection}
          accessory={accessory}
          scheme={scheme}
          onExpand={() => onExpand?.()}
          onSearch={() => search && onSelect(search.value)}
        />
      ) : null}
    </>
  );
}

/**
 * The iPhone Duo's vertical strip: iOS runs the bar's tap morph turned on its side (the lens travels along y,
 * stretching along its travel and swelling across it; the fill fades and returns alike: frames/audit/gestures/duo).
 * So the measured horizontal morph, transposed. (It swells less across than iOS, ~+6.5 vs +15 pt.)
 */
function sampleVerticalTap(from: Rect, to: Rect, elapsed: number): TapState {
  const state = sampleTap(flipRect(from), flipRect(to), elapsed);
  return { ...state, lens: flipRect(state.lens), platter: { dw: state.platter.dh, dh: state.platter.dw } };
}

/** A rect with x and y swapped. */
const flipRect = (r: Rect): Rect => ({ x: r.y, y: r.x, width: r.height, height: r.width });

/**
 * A short touch that doesn't change the selection lifts the lens as if the finger stayed this long (ms
 * from touch-down): on the simulator a 50 ms press swells the lens to 110.8 × 69.6 pt by ~250 ms and a
 * 150 ms one to 114.5 × 71.4, both letting go at ~240-270 ms, while a 600 ms one lets go ~30 ms after
 * lift-off (tools/lensfix/bulge_specs.py swell sets).
 */
const SHORT_PRESS = 210;

/** A touch counts as a tap (the measured tap morph) if it lifts this soon (ms) ... */
const TAP_TIME = 250;
/** ... having strayed less than this (pt) from where it landed. */
const TAP_SLOP = 10;

/** `from`: the lens as drawn when the finger came down (TabView coordinates). */
type Touch = { id: number; downTime: number; downX: number; downY: number; moved: number; from: Rect };

/**
 * The lens's lift (lens.ts): a tap's, or a press's (`up` once lifted off).
 * `down` may be shifted back so a press that interrupts a lifted lens
 * continues from its lift.
 */
type LiftClock = { kind: "tap"; down: number } | { kind: "press"; down: number; up?: number };

function liftAt(clock: LiftClock | null, time: number): number {
  if (!clock) return 0;
  if (clock.kind === "tap") return tapLift(time - clock.down);
  // Still pressed, or a short touch's lift-off not reached yet (SHORT_PRESS).
  if (clock.up === undefined || time < clock.up) return pressLift(time - clock.down);
  return releaseLift(pressLift(clock.up - clock.down), time - clock.up);
}

/** Whether the lift is still rising (or held) at `time`. */
const liftRising = (clock: LiftClock | null, time: number) => !!clock && (clock.kind === "tap" ? time - clock.down < TAP_LIFT_PEAK : clock.up === undefined || time < clock.up);

const liftDone = (clock: LiftClock, time: number) =>
  clock.kind === "tap" ? time - clock.down >= TAP_LIFT_DURATION : clock.up !== undefined && time - clock.up >= RELEASE_LIFT_DURATION;

/**
 * The platter's press glow (iOS's interactive glass, container/motion.ts): up
 * within 100 ms of touch-down, held ~80 ms past lift-off, eased out over
 * ~220 ms. Measured on the tab bar (tools/lensfix): over black the light
 * platter goes 102 → ~111 away from the finger, ~124 under it.
 */
type GlowClock = { down: number; up?: number; x: number; y: number; startX: number; startY: number; touched: number; early?: number };

function glowAt(clock: GlowClock | null, time: number): number {
  if (!clock) return 0;
  if (clock.up === undefined) return glowLevel(true, time - clock.down, 0);
  return glowLevel(false, time - clock.up, glowLevel(true, clock.up - clock.down, 0));
}

const glowDone = (clock: GlowClock, time: number) => clock.up !== undefined && time - clock.up >= 300;

/** A press clock at `time` whose lift continues from `lift`. */
function pressFrom(lift: number, time: number): LiftClock {
  let elapsed = 0;
  while (elapsed < 400 && pressLift(elapsed) < lift) elapsed += 2;
  return { kind: "press", down: time - elapsed };
}

/** The Duo strip's frost is a long shape's, not a 48 pt one's, which has none (rest error against iOS, light 11.8 -> 8.6, dark 10.8 -> 5.4). */
const STRIP_FROST = 175;

const rectOf = (r: Rect): Rect => ({ x: r.x, y: r.y, width: r.width, height: r.height });
const pt3 = (n: number) => n.toFixed(3);

/** The titles' images for the lens's copy, drawn once per text and weight, each stretched to its size now. */
const titleCache = new Map<string, { url: string; width: number; height: number }>();
const TITLE_BASE = 16;
export function titleImage(text: string, weight: number) {
  const key = `${weight} ${text}`;
  let image = titleCache.get(key);
  if (!image) {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d")!;
    const scale = 4;
    const font = `${weight} ${TITLE_BASE * scale}px Inter`;
    context.font = font;
    canvas.width = Math.ceil(context.measureText(text).width) + 8;
    canvas.height = TITLE_BASE * scale * 2;
    context.font = font;
    context.fillStyle = "#fff";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, canvas.width / 2, canvas.height / 2);
    image = { url: canvas.toDataURL("image/png"), width: canvas.width / scale, height: canvas.height / scale };
    titleCache.set(key, image);
  }
  return image;
}
function useTitleImages(titles?: { text: string; x: number; y: number; size: number; sizeY?: number; weight: number; alpha: number }[]) {
  return (titles ?? []).map((title) => {
    const image = titleImage(title.text, title.weight);
    return { url: image.url, x: title.x, y: title.y, width: (image.width * title.size) / TITLE_BASE, height: (image.height * (title.sizeY ?? title.size)) / TITLE_BASE, alpha: title.alpha };
  });
}

/** The Duo strip's buttons along the strip (pt). */
const DUO_BUTTON_ALONG = 58;

/** The Duo strip's lens, widened with the strip and carried with its growth along itself (the physics has the first swell, `grown`). */
function stripLens(lens: Rect, platter: Rect, grown: number, expand: number): Rect {
  const width = lens.width + STRIP_EXPAND.lensWidth * expand;
  const cy = platter.y + platter.height / 2;
  const y = lens.y + lens.height / 2;
  const stretch = Math.max(0, lens.height - DUO_BUTTON_ALONG - DUO_DRAG.liftWidth);
  const at = cy + (y - cy) * (1 + (STRIP_EXPAND.height * expand) / (platter.height + grown)) + STRIP_EXPAND.shift * expand + STRIP_EXPAND.stretchShift * stretch;
  return { x: lens.x + lens.width / 2 - width / 2, y: at - lens.height / 2, width, height: lens.height };
}

/**
 * Runs the selection morph measured on iOS (tapAnimation.ts) whenever the
 * selected index changes, from where the lens is drawn at that moment (or,
 * for a tap, where it was when the finger came down); and, under a finger,
 * the drag physics fit to iOS (dragPhysics.ts): press, drag, hold, swing,
 * and lift-off onto the nearest tab, which becomes the selection. A new
 * layout (a resize) drops whatever was in flight: iOS re-lays out at once,
 * the lens at rest on the selected tab.
 */
function AnimatedBar({
  bar,
  alternate,
  items,
  selectedIndex,
  scheme,
  onSelect,
  minimize,
}: {
  bar: BarLayout;
  alternate?: BarLayout | null;
  items: BarItem[];
  selectedIndex: number;
  scheme: "light" | "dark";
  onSelect: (value: string | number) => void;
  minimize?: { m: number; screen: { width: number; height: number } };
}) {
  const target = bar.items[selectedIndex];
  const layoutKey = useMemo(() => JSON.stringify([bar.kind, bar.platter, bar.items.map((i) => [i.x, i.y, i.width, i.height])]), [bar]);
  const [animation, setAnimation] = useState<{ from: Rect; to: Rect; start: number } | null>(null);
  const [drag, setDrag] = useState<DragFrame | null>(null);
  const [liftClock, setLiftClock] = useState<LiftClock | null>(null);
  const [glowClock, setGlowClock] = useState<GlowClock | null>(null);
  const [running, setRunning] = useState(false);
  const [now, setNow] = useState(0);
  const physics = useRef<DragPhysics | null>(null);
  const touch = useRef<Touch | null>(null);
  const motionTuple = useRef("");
  const glowPoint = useRef<{ x: number; y: number; early?: number } | null>(null);
  const [glowFrame, setGlowFrame] = useState<{ x: number; y: number; early?: number } | null>(null);
  /** A selection made by a drag's lift-off: the physics animates it, not the tap morph. */
  const dragSelected = useRef<number | null>(null);
  /** A tap's morph, waiting for the selection it asked for: where it starts, and when. */
  const tapMorph = useRef<{ from: Rect; start: number; down: number } | null>(null);
  /** The lens as last drawn, in which layout, for which selection. */
  const drawn = useRef<{ rect: Rect; key: string; index: number } | null>(null);
  const live = useRef({ selectedIndex, items, onSelect, animation, liftClock, glowClock, bar });
  useLayoutEffect(() => {
    live.current = { selectedIndex, items, onSelect, animation, liftClock, glowClock, bar };
  });

  const vertical = bar.kind === "vertical";
  const state = animation ? (vertical ? sampleVerticalTap : sampleTap)(animation.from, animation.to, now - animation.start) : null;
  // The Duo's strip runs the physics with x and y swapped (DUO_DRAG): what comes out is swapped back here.
  const dragPlatter = drag ? (vertical ? { dw: drag.platter.dh, dh: drag.platter.dw, dx: drag.platter.dy, dy: drag.platter.dx } : drag.platter) : null;
  const stripExpand = vertical && glowClock ? stripExpandAt({ down: glowClock.touched, up: glowClock.up, early: glowFrame?.early }, now) : 0;
  const dragLens = drag ? (vertical ? stripLens(flipRect(drag.lens), bar.platter, dragPlatter!.dh, stripExpand) : drag.lens) : null;
  const pill = dragLens ?? (state ? state.lens : target);
  const lift = liftAt(liftClock, now);
  const glass = lensGlass(lift, liftRising(liftClock, now), liftClock?.kind === "tap");

  // A new selection morphs; a new layout rests (before paint, so no frame shows the lens elsewhere).
  useLayoutEffect(() => {
    const last = drawn.current;
    const time = performance.now();
    if (!last || last.key !== layoutKey) {
      physics.current = null;
      touch.current = null;
      tapMorph.current = null;
      dragSelected.current = null;
      setDrag(null);
      setAnimation(null);
      setLiftClock(null);
      setGlowClock(null);
      return;
    }
    if (last.index === selectedIndex) return;
    if (dragSelected.current === selectedIndex) {
      dragSelected.current = null;
      return;
    }
    const tap = tapMorph.current;
    tapMorph.current = null;
    physics.current = null;
    setDrag(null);
    setAnimation({ from: tap ? tap.from : last.rect, to: rectOf(target), start: tap ? tap.start : time });
    // A tap keeps its press's clock (the same rise); a selection from elsewhere (the keyboard) lifts from now.
    setLiftClock(tap ? { kind: "tap", down: tap.down } : { kind: "tap", down: time - DRAG.latency });
    setNow(time);
    setRunning(true);
    // Only a new selection or layout starts or drops a morph.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIndex, layoutKey]);

  useLayoutEffect(() => {
    drawn.current = { rect: rectOf(pill), key: layoutKey, index: selectedIndex };
  });

  const copyTuple = useCallback((frame: DragFrame, time: number) => {
    const { liftClock: clock, glowClock: shine, animation: morph } = live.current;
    const point = glowPoint.current;
    const strip = vertical && shine ? stripExpandAt({ down: shine.touched, up: shine.up, early: point?.early }, time) : 0;
    return [
      frame.lens.x,
      frame.lens.y,
      frame.lens.width,
      frame.lens.height,
      frame.platter.dw,
      frame.platter.dh,
      frame.platter.dx,
      frame.platter.dy,
      frame.pillAlpha,
      liftAt(clock, time),
      shine ? glowAt(shine, time) : 0,
      point?.x ?? 0,
      point?.y ?? 0,
      strip,
      morph ? time - morph.start : 0,
    ].map(pt3).join(",");
  }, [vertical]);

  // One loop for the morph, the physics and the lift, every frame until all three rest.
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    const tick = (time: number) => {
      const model = physics.current;
      let next: DragFrame | null = null;
      if (model) {
        next = model.advance(time);
        const released = model.takeRelease();
        const { selectedIndex: selected, items: list, onSelect: select } = live.current;
        if (released !== null && released !== selected) {
          dragSelected.current = released;
          select(list[released].value);
        }
      }
      const tuple = next ? copyTuple(next, time) : "";
      const quiet =
        next !== null &&
        tuple === motionTuple.current &&
        !model?.settled &&
        !(live.current.animation && time - live.current.animation.start >= TAP_DURATION) &&
        !(live.current.liftClock && liftDone(live.current.liftClock, time)) &&
        !(live.current.glowClock && glowDone(live.current.glowClock, time));
      if (quiet) {
        frame = requestAnimationFrame(tick);
        return;
      }
      motionTuple.current = tuple;
      flushSync(() => {
        setGlowFrame(glowPoint.current ? { ...glowPoint.current } : null);
        setNow(time);
        if (model && model.settled) {
          physics.current = null;
          setDrag(null);
          // A selection the owner did not take: morph back to the one it kept.
          const { selectedIndex: kept, bar: layout } = live.current;
          if (model.restIndex !== kept) {
            dragSelected.current = null;
            setAnimation({ from: layout.kind === "vertical" ? flipRect(next!.lens) : next!.lens, to: rectOf(layout.items[kept]), start: time });
          }
        } else if (model) setDrag(next);
        const { animation: morph, liftClock: clock, glowClock: shine } = live.current;
        if (morph && time - morph.start >= TAP_DURATION) setAnimation(null);
        if (clock && liftDone(clock, time)) setLiftClock(null);
        if (shine && glowDone(shine, time)) setGlowClock(null);
      });
      const { animation: morph, liftClock: clock, glowClock: shine } = live.current;
      if (physics.current || morph || clock || shine) frame = requestAnimationFrame(tick);
      else setRunning(false);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, copyTuple]);

  // The finger in the physics' axes (the Duo's strip: x along it).
  const point = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - box.left + bar.platter.x;
    const y = event.clientY - box.top + bar.platter.y;
    return vertical ? { x: y, y: x } : { x, y };
  };
  const along = (r: Rect) => (vertical ? r.y + r.height / 2 : r.x + r.width / 2);
  const geometry = (): DragGeometry =>
    vertical
      ? {
          tabs: bar.items.map(along),
          widths: bar.items.map((item) => item.height),
          button: { width: target.height, height: target.width, cy: target.x + target.width / 2 },
          platter: { cx: bar.platter.y + bar.platter.height / 2, cy: bar.platter.x + bar.platter.width / 2, width: bar.platter.height, height: bar.platter.width },
        }
      : {
          tabs: bar.items.map(along),
          button: { width: target.width, height: target.height, cy: target.y + target.height / 2 },
          platter: {
            cx: bar.platter.x + bar.platter.width / 2,
            cy: bar.platter.y + bar.platter.height / 2,
            width: bar.platter.width,
            height: bar.platter.height,
          },
        };
  const tabAt = (x: number) => {
    let best = 0;
    bar.items.forEach((item, i) => {
      if (Math.abs(along(item) - x) < Math.abs(along(bar.items[best]) - x)) best = i;
    });
    return best;
  };

  const pointer = {
    onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
      if (touch.current || (event.pointerType === "mouse" && event.button !== 0)) return;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic events have no pointer to capture.
      }
      const { x, y } = point(event);
      // Pick the lens up from where it is drawn (mid-morph or at rest).
      const from = drawn.current && drawn.current.key === layoutKey ? drawn.current.rect : rectOf(target);
      touch.current = { id: event.pointerId, downTime: event.timeStamp, downX: x, downY: y, moved: 0, from };
      tapMorph.current = null;
      if (!physics.current) {
        physics.current = new DragPhysics(geometry(), along(from), selectedIndex, event.timeStamp, vertical ? DUO_DRAG : DRAG);
        setAnimation(null);
      }
      physics.current.input(event.timeStamp, x, y, "began");
      setLiftClock(pressFrom(liftAt(liftClock, event.timeStamp), event.timeStamp));
      const [gx, gy] = vertical ? [y, x] : [x, y];
      glowPoint.current = { x: gx, y: gy };
      setGlowFrame({ x: gx, y: gy });
      setGlowClock({ down: event.timeStamp - 100 * glowAt(glowClock, event.timeStamp), x: gx, y: gy, startX: gx, startY: gy, touched: event.timeStamp });
      setRunning(true);
    },
    onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
      const active = touch.current;
      if (!active || active.id !== event.pointerId || !physics.current) return;
      const { x, y } = point(event);
      active.moved = Math.max(active.moved, Math.hypot(x - active.downX, y - active.downY));
      physics.current.input(event.timeStamp, x, y, "moved");
      const early = vertical && x - active.downX >= STRIP_EXPAND.early;
      const glowAtPoint = glowPoint.current;
      if (glowAtPoint) {
        glowAtPoint.x = vertical ? y : x;
        glowAtPoint.y = vertical ? x : y;
        glowAtPoint.early ??= early ? event.timeStamp : undefined;
      }
    },
    onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
      const active = touch.current;
      if (!active || active.id !== event.pointerId) return;
      touch.current = null;
      const { x, y } = point(event);
      const glowAtPoint = glowPoint.current;
      if (glowAtPoint) {
        glowAtPoint.x = vertical ? y : x;
        glowAtPoint.y = vertical ? x : y;
        setGlowFrame({ ...glowAtPoint });
      }
      setGlowClock((clock) => (clock ? { ...clock, up: event.timeStamp } : clock));
      const tab = tabAt(active.downX);
      const down = liftClock?.kind === "press" ? liftClock.down : active.downTime;
      if (event.timeStamp - active.downTime < TAP_TIME && active.moved < TAP_SLOP && tab !== selectedIndex) {
        // A tap on another tab: iOS's measured tap morph from where the lens was, timed from the touch-down.
        physics.current = null;
        setDrag(null);
        tapMorph.current = { from: active.from, start: active.downTime + DRAG.latency, down };
        setLiftClock({ kind: "tap", down });
        onSelect(items[tab].value);
        return;
      }
      // A short touch swells on (iOS holds the lens up as if the finger had stayed: SHORT_PRESS); the physics
      // get the lift-off then.
      const up = Math.max(event.timeStamp, active.downTime + SHORT_PRESS);
      physics.current?.input(up, x, y, "ended");
      setLiftClock({ kind: "press", down, up });
    },
    onPointerCancel(event: ReactPointerEvent<HTMLDivElement>) {
      const active = touch.current;
      if (!active || active.id !== event.pointerId) return;
      touch.current = null;
      const { x, y } = point(event);
      physics.current?.input(event.timeStamp, x, y, "cancelled");
      const glowAtPoint = glowPoint.current;
      if (glowAtPoint) {
        glowAtPoint.x = vertical ? y : x;
        glowAtPoint.y = vertical ? x : y;
        setGlowFrame({ ...glowAtPoint });
      }
      setGlowClock((clock) => (clock ? { ...clock, up: event.timeStamp } : clock));
      setLiftClock({ kind: "press", down: liftClock?.kind === "press" ? liftClock.down : active.downTime, up: event.timeStamp });
    },
  };

  return (
    <>
    <TabWarmUp busy={running} layoutKey={`${bar.kind} ${scheme}`} bar={bar} items={items} selectedIndex={selectedIndex} pill={pill} scheme={scheme} />
    <BarContents
      bar={bar}
      alternate={alternate}
      items={items}
      selectedIndex={selectedIndex}
      pill={pill}
      // The gray fill gives way only as the glass comes in (iOS: still the full fill 66 ms into a press, gone by
      // ~130 ms); on the way back it returns at its own pace.
      pillAlpha={Math.max(drag ? drag.pillAlpha : state ? state.pillAlpha : 1, liftRising(liftClock, now) ? 1 - glass : 0)}
      lift={lift}
      glass={glass}
      stripExpand={stripExpand}
      glow={glowClock ? { level: glowAt(glowClock, now), x: glowFrame?.x ?? glowClock.x, y: glowFrame?.y ?? glowClock.y, moved: Math.hypot((glowFrame?.x ?? glowClock.x) - glowClock.startX, (glowFrame?.y ?? glowClock.y) - glowClock.startY) } : undefined}
      platterGrowth={dragPlatter ?? (state ? state.platter : { dw: 0, dh: 0 })}
      scheme={scheme}
      onSelect={onSelect}
      pointer={pointer}
      minimize={minimize}
    />
    </>
  );
}

/** Runs the bar's rehearsal without making the real bar render for its frames. */
function TabWarmUp({ busy, layoutKey, bar, items, selectedIndex, pill, scheme }: { busy: boolean; layoutKey: string; bar: BarLayout; items: BarItem[]; selectedIndex: number; pill: Rect; scheme: "light" | "dark" }) {
  const anchor = useRef<HTMLDivElement>(null);
  const warming = useWarmUp(layoutKey, busy, anchor);
  return (
    <>
      <div ref={anchor} className="tab-bar__warm-anchor" aria-hidden="true" />
      {warming === null ? null : <WarmRehearsal step={warming} bar={bar} items={items} selectedIndex={selectedIndex} pill={pill} scheme={scheme} />}
    </>
  );
}

/**
 * The first touch in a new browser process waited on Chrome's GPU process, its
 * main thread blocked while Dawn and Metal built the pipelines of the states a
 * touch brings (screen recording: 300-600 ms with no change on screen when
 * Metal has to compile them; a process keeps them, so a reload didn't bring it
 * back). They can't be named, only drawn, and which ones depends on the whole
 * draw (a truly swollen platter, a lens off the pixel grid, the glow over them),
 * which the bar at rest can't show. So once the page is idle a second bar runs
 * through a touch's states, whole, over a backdrop of its own, at about one
 * level of opacity: WarmRehearsal. The GPU process is equally stalled for that,
 * but nothing is moving then.
 */
// A stalled GPU process drops frames, and with them states, so passes repeat until one had no stall (a gap over
// `stall` ms), up to `passes` and `budget` ms (a machine this slow all the time gets no more): one pass when Chrome
// already has it all. `pace`: display frames per state.
export const WARM = { alpha: 0.004, frames: 96, pace: 2, passes: 5, stall: 40, budget: 10_000 };
/** How long after the layout settles the rehearsal starts (ms; a touch first cancels it). */
const WARM_DELAY = 1000;

/**
 * A touch in its phases, as a frame of `WARM.frames`: pressed (the glow on the platter as it is, the fill), lifted in
 * place (the glass coming in, no swell yet), dragged (swollen, off the pixel grid), released (all of it going back),
 * tapped (sliding between tabs at a low lift, no swell), settled (the fill sliding and fading back at its own size).
 */
function WarmRehearsal({ step, bar, items, selectedIndex, pill, scheme }: { step: number; bar: BarLayout; items: BarItem[]; selectedIndex: number; pill: Rect; scheme: "light" | "dark" }) {
  // Twice: all of it at about a level, then opaque (Skia's draws at opacity 1 are others) through one device pixel.
  const opaque = step >= WARM.frames / 2;
  const u = opaque ? step - WARM.frames / 2 : step;
  const phase = Math.min(5, Math.floor((u / (WARM.frames / 2)) * 6));
  const t = (u / (WARM.frames / 2)) * 6 - phase;
  // Lifted in place ends with the lens exactly at its lifted size, on the pixel grid (a held press: scale 1).
  const lift = [0.15 * t, Math.min(1, t * 1.5), 1, 1 - t, 0.5 * Math.sin(Math.PI * t), 0][phase];
  const across = [0, 0, t, 1, 1 - t, t][phase];
  const swell = [0, 0, Math.sin((Math.PI * t) / 2), 1 - t, 0, 0][phase];
  const off = phase > 1 && t < 0.9 ? 0.37 : 0;
  const [first, last] = [bar.items[0], bar.items[bar.items.length - 1]];
  const size = liftedSize(first, bar.kind === "vertical");
  // The droplet stretches and squashes with its speed, through sizes Graphite samples differently.
  const stretch = phase === 2 ? Math.sin(Math.PI * 4 * t) * 0.22 : 0;
  const width = (pill.width + (size.width - pill.width) * lift) * (1 + stretch);
  const height = (pill.height + (size.height - pill.height) * lift) * (1 - stretch / 2);
  const cx = first.x + first.width / 2 + (last.x + last.width / 2 - first.x - first.width / 2) * across + off;
  const cy = first.y + first.height / 2 + (last.y + last.height / 2 - first.y - first.height / 2) * across + off;
  return (
    <div className="tab-bar__rehearsal" inert style={opaque ? { clipPath: `xywh(${cx}px ${cy}px ${1 / devicePixelRatio}px ${1 / devicePixelRatio}px)` } : undefined}>
      <BarContents
        bar={bar}
        items={items}
        selectedIndex={selectedIndex}
        pill={{ x: cx - width / 2, y: cy - height / 2, width, height }}
        // Faint, it stays drawn as it grows: its growth is its own pipeline (a filter's output resampled), which it would
        // miss by fading with the lift as a touch's does.
        pillAlpha={opaque ? (phase === 5 ? t : 1 - lift) : 1}
        lift={lift}
        // Pressed: the glass's first frames, so faint that Skia folds its blur away (another graph, another pipeline).
        glass={phase === 0 ? 0.002 + 0.02 * t : lift * lift}
        glow={{ level: phase === 3 || phase === 4 ? 1 - t : phase === 0 ? t : 1, x: cx, y: cy, moved: 30 * across }}
        platterGrowth={{ dw: 14 * swell, dh: 10 * swell, dx: 3.3 * swell, dy: 0 }}
        scheme={scheme}
        ghost={opaque ? undefined : WARM.alpha}
      />
    </div>
  );
}

/** The rehearsal's frame now, if any: once per kind of bar and scheme, after the bar has been still WARM_DELAY ms on or near the screen. */
export function useWarmUp(layoutKey: string, busy: boolean, anchor: RefObject<Element | null>): number | null {
  const [warmed, setWarmed] = useState<string | null>(null);
  const [warming, setWarming] = useState<number | null>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = anchor.current;
    return el ? watchNear(el, setNear) : undefined;
  }, [anchor]);
  useEffect(() => {
    if (busy || !near || warmed === layoutKey || new URLSearchParams(window.location.search).has("nowarm")) return;
    let frame = 0;
    let count = 0;
    let passes = 0;
    let first = 0;
    let last = 0;
    let stalled = false;
    let timer = 0;
    const begin = () => {
      const tick = (now: number) => {
        stalled ||= last > 0 && now - last > WARM.stall;
        first ||= now;
        last = now;
        count += 1;
        const over = now - first > WARM.budget;
        if (over || count > WARM.frames * WARM.pace) {
          passes += 1;
          if (over || !stalled || passes >= WARM.passes) {
            setWarming(null);
            setWarmed(layoutKey);
            return;
          }
          count = 1;
          stalled = false;
        }
        setWarming(Math.floor((count - 1) / WARM.pace));
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    // The page is scrolling: what this costs goes to it. It starts over once that's stopped.
    const scrolled = () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      count = 0;
      passes = 0;
      first = 0;
      last = 0;
      stalled = false;
      setWarming(null);
      timer = window.setTimeout(begin, WARM_DELAY);
    };
    timer = window.setTimeout(begin, WARM_DELAY);
    window.addEventListener("wheel", scrolled, { capture: true, passive: true });
    window.addEventListener("scroll", scrolled, { capture: true, passive: true });
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("wheel", scrolled, true);
      window.removeEventListener("scroll", scrolled, true);
      setWarming(null);
    };
  }, [layoutKey, busy, near, warmed]);
  return busy ? null : warming;
}

/**
 * The bar, bottom to top: the platter's glass; the gray selection fill; the
 * ink (icons, titles, badges; laid out in the platter as it swells), black
 * outside the lens and the selected color inside it, magnified with the
 * lift; the lens, clear glass refracting all of that (lens.ts); and the
 * touch targets. The ink and the lens are siblings of the glass, not inside
 * it: blending inside the glass's isolated group would cut its backdrop
 * filter off from the page. The lens's element is always there, its refraction
 * scaled by the glass, its filter off with no glass, so it is never shown from a
 * stale frame; Chrome compiles the filter during the rehearsal, not on the first touch.
 */
export function BarContents({
  bar,
  alternate,
  items,
  selectedIndex,
  pill,
  pillAlpha = 1,
  lift = 0,
  glass = lift,
  glow,
  ghost,
  stripExpand = 0,
  platterGrowth: growth = { dw: 0, dh: 0 },
  scheme,
  onSelect,
  pointer,
  minimize,
}: {
  bar: BarLayout;
  /** The bar's other layout (stacked ⇄ inline), whose glyph images are drawn ahead, so a rotation has them at once. */
  alternate?: BarLayout | null;
  items: BarItem[];
  selectedIndex: number;
  /** Minimizing (`m` 0 → 1): the bar's glass shrinks into the selected tab's circle as its ink fades. */
  minimize?: { m: number; screen: { width: number; height: number } };
  /** The selection: the gray fill and the lens (TabView coordinates). */
  pill: Rect;
  pillAlpha?: number;
  /** The lens's lift, 0 (at rest) to 1 (lifted): its copy's magnification. */
  lift?: number;
  /** How much of the lens's glass shows (refraction, rim, shadow; lens.ts lensGlass), 0-1; the lift by default. */
  glass?: number;
  /** The warm-up's bar (WarmRehearsal): every layer at this alpha, over the page as they are in a touch, no group. */
  ghost?: number;
  /** The Duo's strip, widened and titled while touched (STRIP_EXPAND), 0-1. */
  stripExpand?: number;
  /** The press glow: its level (0-1) and the finger (TabView coordinates; `moved` pt from where it came down). */
  glow?: { level: number; x: number; y: number; moved: number };
  /** iOS swells the platter while the selection moves, and shifts it toward a dragging finger (pt). */
  platterGrowth?: { dw: number; dh: number; dx?: number; dy?: number };
  scheme: "light" | "dark";
  onSelect?: (value: string | number) => void;
  /** Pointer handlers for the bar (touches, drags); clicks on the buttons then only come from the keyboard. */
  pointer?: {
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => void;
  };
}) {
  const origin = bar.platter;
  const frames = useMemo(() => bar.items.map((frame) => localFrame(frame, origin)), [bar, origin]);
  const platterGrowth = stripExpand > 0 ? { ...growth, dw: growth.dw + STRIP_EXPAND.width * stripExpand, dh: growth.dh + STRIP_EXPAND.height * stripExpand, dy: (growth.dy ?? 0) + STRIP_EXPAND.shift * stripExpand } : growth;
  // iOS lays the buttons out in the swollen platter: each glyph keeps its size, its center moves with the swell.
  const sx = 1 + platterGrowth.dw / origin.width;
  const sy = 1 + platterGrowth.dh / origin.height;
  const offsets = frames.map((frame) => ({
    x: (platterGrowth.dx ?? 0) + (frame.x + frame.width / 2 - origin.width / 2) * (sx - 1),
    y: (platterGrowth.dy ?? 0) + (frame.y + frame.height / 2 - origin.height / 2) * (sy - 1),
  }));
  // The strip's icons rise as its titles come in.
  const inkOffsets = stripExpand > 0 ? offsets.map((o) => ({ x: o.x, y: o.y - STRIP_EXPAND.iconRise * stripExpand })) : offsets;
  const lens = { x: pill.x - origin.x, y: pill.y - origin.y, width: pill.width, height: pill.height };
  const ink = INK[scheme];
  const dimmed = useTintDimmed();
  const pillId = `pill-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const shrink = minimize && minimize.m > 0 ? barMinimizeState(bar, minimize.screen, minimize.m) : null;
  const inkAlpha = shrink ? shrink.inkAlpha : 1;
  // Each of the layer's children fades on its own: opacity on the layer would make it a backdrop root, where the selected ink and the glow read nothing.
  const shown = inkAlpha * (ghost ?? 1);
  const underBadges = inkAlpha === 1;
  // The glyph copy is drawn magnified 1.16× about each button (iOS's copy in the lens), placed and stretched
  // so the lens's refraction takes it there (`unwarp`, lens.ts); the lens never shows anything from past its
  // edge (its rim samples inward), so the ink is clipped to it.
  const magnify = 1 + LENS_MAGNIFY * lift;
  const [glyphs, setGlyphs] = useState<GlyphImage[] | null>(null);
  const maps = useLensMaps(liftedSize(bar.items[selectedIndex] ?? bar.items[0], bar.kind === "vertical"));
  const radius = lens.height / 2;
  const inside = `inset(${lens.y}px ${origin.width - lens.x - lens.width}px ${origin.height - lens.y - lens.height}px ${lens.x}px round ${radius}px)`;
  const outside = `path(evenodd, "M0 0H${origin.width}V${origin.height}H0Z ${capsulePath(lens)}")`;
  const platterTransform = shrink
    ? `translate(${shrink.rect.x + shrink.rect.width / 2 - origin.x - origin.width / 2}px, ${shrink.rect.y + shrink.rect.height / 2 - origin.y - origin.height / 2}px) scale(${shrink.rect.width / origin.width}, ${shrink.rect.height / origin.height})`
    : platterGrowth.dw || platterGrowth.dh || platterGrowth.dx || platterGrowth.dy
      ? `translate(${platterGrowth.dx ?? 0}px, ${platterGrowth.dy ?? 0}px) scale(${sx}, ${sy})`
      : undefined;
  // The press glow: iOS brightens the whole platter, glyphs and all, by a few levels (added, not white over
  // it), more around the finger; under the lens's copy, which stays crisp.
  const glowLayer = () => {
    if (!glow || glow.level <= 0 || inkAlpha <= 0) return null;
    // The swollen (or shrinking) platter, in the layer: where the glow goes, without a transform.
    const shape = shrink
      ? { x: shrink.rect.x - origin.x, y: shrink.rect.y - origin.y, width: shrink.rect.width, height: shrink.rect.height }
      : { x: origin.width / 2 + (platterGrowth.dx ?? 0) - (origin.width * sx) / 2, y: origin.height / 2 + (platterGrowth.dy ?? 0) - (origin.height * sy) / 2, width: origin.width * sx, height: origin.height * sy };
    const scale = shape.width / origin.width;
    return <PressGlow shape={shape} x={shape.x + (glow.x - origin.x) * scale} y={shape.y + (glow.y - origin.y) * (shape.height / origin.height)} moved={glow.moved} scale={scale} opacity={glow.level * shown} />;
  };
  return (
    <>
      <GlassEffect
        width={origin.width}
        height={origin.height}
        className="tab-bar pad-fade"
        scales
        frostSize={bar.kind === "vertical" ? STRIP_FROST : undefined}
        style={{
          position: "absolute",
          left: origin.x,
          top: origin.y,
          transform: platterTransform,
          // iOS's faint shadow under the bar (the engine draws glass's own from 80 pt); moved by the transform, so rastered once.
          boxShadow: glassShadow(Math.min(origin.width, origin.height), scheme),
          ...({ "--pad-glass-alpha": (shrink ? shrink.glassAlpha : 1) * (ghost ?? 1), visibility: shrink && shrink.glassAlpha <= 0 ? "hidden" : undefined } as CSSProperties),
        }}
      />
      <div
        className="tab-bar__pill"
        style={{
          left: pill.x,
          top: pill.y,
          width: pill.width,
          height: pill.height,
          borderRadius: radius,
          backdropFilter: `url(#${pillId})`,
          opacity: pillAlpha * shown,
        }}
      >
        <svg className="tab-bar__defs" width="0" height="0" aria-hidden="true">
          <PillFilter id={pillId} scheme={scheme} />
        </svg>
      </div>
      <div
        className="tab-bar__layer"
        style={{
          left: origin.x,
          top: origin.y,
          width: origin.width,
          height: origin.height,
          pointerEvents: "none",
          visibility: inkAlpha <= 0 ? "hidden" : undefined,
        }}
      >
        <Ink frames={frames} offsets={inkOffsets} items={items} bar={bar} weight={bar.titleWeight} selected={false} underBadges={underBadges} style={{ color: ink.unselected, clipPath: outside, opacity: faded(shown * (dimmed ? DIMMED_INK : 1)) }} />
        {stripExpand > 0 ? (
          <div style={{ position: "absolute", inset: 0, clipPath: `path(evenodd, "M-40 -40H${origin.width + 40}V${origin.height + 40}H-40Z ${capsulePath(lens)}")`, opacity: stripExpand * inkAlpha, filter: `blur(${STRIP_EXPAND.titleBlur * (1 - stripExpand)}px)` }}>
            {frames.map((frame, i) => (
              <span
                key={i}
                style={{
                  position: "absolute",
                  left: frame.x + frame.width / 2 + offsets[i].x,
                  top: frame.y + frame.height / 2 + offsets[i].y + STRIP_EXPAND.titleDrop,
                  transform: "translate(-50%, -50%)",
                  whiteSpace: "nowrap",
                  fontSize: STRIP_EXPAND.titleSize,
                  fontWeight: bar.titleWeight,
                  color: ink.unselected,
                }}
              >
                {items[i].title}
              </span>
            ))}
          </div>
        ) : null}
        {glowLayer()}
        <SelectedInk
          dimmed={dimmed}
          frames={frames}
          offsets={offsets}
          magnify={magnify}
          glass={glass}
          alpha={shown}
          underBadges={underBadges}
          items={items}
          bar={bar}
          alternate={alternate}
          scheme={scheme}
          lens={lens}
          clipPath={inside}
          onGlyphs={setGlyphs}
        />
        {frames.map((frame, i) =>
          frame.badge ? (
            <span
              key={`badge-${i}`}
              className="tab-bar__badge"
              style={{
                left: frame.badge.x,
                top: frame.badge.y,
                width: frame.badge.width,
                height: frame.badge.height,
                transform: `translate(${offsets[i].x}px, ${offsets[i].y}px)`,
                borderRadius: frame.badge.height / 2,
                background: BADGE.color,
                fontSize: BADGE.size,
                lineHeight: `${frame.badge.height}px`,
                opacity: faded(inkAlpha),
              }}
            >
              {items[i].badge}
            </span>
          ) : null,
        )}
      </div>
      {maps ? (
        <LensShadow rect={pill} maps={maps} alpha={inkAlpha > 0 ? glass * (ghost ?? 1) : 0} />
      ) : null}
      <LensLayer rect={pill} maps={maps} lift={inkAlpha > 0 ? glass : 0} alpha={ghost} />
      {glass > 0.001 && inkAlpha > 0 && glyphs ? (
        <CopyLayer
          rect={pill}
          maps={maps}
          glass={glass}
          alpha={ghost}
          scheme={scheme}
          glyphs={glyphs.map((glyph, i) => {
            // Each button's copy: where the swollen platter puts it, `magnify` about its centre (TabView coordinates).
            const frame = frames[i];
            const { width, height } = glyph.box;
            const cx = origin.x + frame.x + glyph.box.x + width / 2 + offsets[i].x;
            const cy = origin.y + frame.y + glyph.box.y + height / 2 + offsets[i].y;
            return { url: glyph.url, x: cx - (width * magnify) / 2, y: cy - (height * magnify) / 2 - STRIP_EXPAND.iconRise * magnify * stripExpand, width: width * magnify, height: height * magnify };
          })}
          titles={
            stripExpand > 0
              ? frames.map((frame, i) => ({
                  text: items[i].title,
                  x: origin.x + frame.x + frame.width / 2 + offsets[i].x,
                  y: origin.y + frame.y + frame.height / 2 + offsets[i].y + STRIP_EXPAND.titleDrop * magnify,
                  size: STRIP_EXPAND.titleSize * magnify,
                  weight: bar.selectedTitleWeight,
                  alpha: stripExpand,
                }))
              : undefined
          }
        />
      ) : null}
      <div
        className="tab-bar__layer tab-bar__hits"
        style={{ left: origin.x, top: origin.y, width: origin.width, height: origin.height, touchAction: pointer ? "none" : undefined, visibility: inkAlpha <= 0 ? "hidden" : undefined }}
        {...pointer}
      >
        <HitButtons frames={frames} items={items} selectedIndex={selectedIndex} onSelect={onSelect} interactive={Boolean(pointer)} />
      </div>
    </>
  );
}

export const PillFilter = memo(function PillFilter({ id, scheme }: { id: string; scheme: "light" | "dark" }) {
  return (
    <SrgbFilter id={id}>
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
  );
});

const HitButtons = memo(function HitButtons({ frames, items, selectedIndex, onSelect, interactive }: { frames: ItemFrame[]; items: BarItem[]; selectedIndex: number; onSelect?: (value: string | number) => void; interactive: boolean }) {
  if (!onSelect) return null;
  return (
    <>
      {frames.map((frame, i) => (
        <button
          key={`hit-${i}`}
          type="button"
          className="tab-bar__hit"
          aria-label={items[i].title}
          aria-current={i === selectedIndex ? "page" : undefined}
          style={{ left: frame.x, top: frame.y, width: frame.width, height: frame.height }}
          // With pointer handlers, a pointer's click was already handled as a touch: only keyboard clicks (detail 0) select here.
          onClick={(event) => {
            if (!interactive || event.detail === 0) onSelect(items[i].value);
          }}
        />
      ))}
    </>
  );
});

/** A bar item's frame in its platter's coordinates. */
function localFrame(frame: ItemFrame, origin: { x: number; y: number }): ItemFrame {
  return {
    ...frame,
    x: frame.x - origin.x,
    y: frame.y - origin.y,
    icon: { ...frame.icon, x: frame.icon.x - origin.x, y: frame.icon.y - origin.y },
    title: { ...frame.title, x: frame.title.x - origin.x, y: frame.title.y - origin.y },
    selectedTitle: { ...frame.selectedTitle, x: frame.selectedTitle.x - origin.x },
    badge: frame.badge ? { ...frame.badge, x: frame.badge.x - origin.x, y: frame.badge.y - origin.y } : null,
  };
}

const faded = (alpha: number) => (alpha < 1 ? alpha : undefined);

/** The lifted lens's size for a button (iOS's lens bounds; its deformation is a scale on them). */
const liftedSize = (button: { width: number; height: number }, vertical = false) =>
  vertical
    ? // As the strip has widened, as it is for most of a drag: the near-round shape iOS has by then, not a scaled tall capsule's caps.
      { width: button.width + DUO_DRAG.liftHeight + STRIP_EXPAND.lensWidth, height: button.height + DUO_DRAG.liftWidth }
    : {
        width: button.width * (DRAG.liftWidth / 95),
        height: button.height * (DRAG.liftHeight / 54),
      };

/** Red and half of green; blue and the other half (opaque): added, the two displaced images make one. */
/**
 * What each of the three samples gives the picture: red and blue from their own, with `SPECTRUM_BLEED` of each channel from its neighbour
 * (iOS's spectrum is continuous, its colours tan and navy where three pure samples give yellow and cyan). The rows sum to white.
 */
const SPECTRUM_BLEED = 0.12;
const CHANNEL_ROWS = (() => {
  const b = SPECTRUM_BLEED;
  const row = (r: number, g: number, l: number) => `${r} 0 0 0 0  0 ${g} 0 0 0  0 0 ${l} 0 0  0 0 0 0 1`;
  return [row(1 - b, b, 0), row(b, 1 - 2 * b, b), row(0, b, 1 - b)];
})();

/**
 * The lifted lens's shadow (pt; alpha at full lift), fit to the simulator over white past the platter (tools/scratch/shadow_fit2.py,
 * six shots, light and dark, 0.93 levels rms): the lens's capsule grown `grow`, `below` down, blurred σ `sigma`, 4.5% black.
 */
const LENS_SHADOW = { below: 6.5, grow: 5, sigma: 2, alpha: 0.045 };

/**
 * iOS's lifted lens casts a soft shadow of its own shape, down and out; a box's shadow, so never inside it. Rastered once on a layer of its own,
 * then only moved: as a box resized each frame it was a blur mask per frame, and a pipeline a touch had to build (first tap's freeze on a cold
 * Metal cache 88 -> 175 ms).
 */
export function LensShadow({ rect, maps, alpha, shadow = LENS_SHADOW }: { rect: Rect; maps: LensMaps; alpha: number; shadow?: { below: number; grow: number; sigma: number; alpha: number } }) {
  const width = maps.width - 2 * LENS_MARGIN;
  const height = maps.height - 2 * LENS_MARGIN;
  return (
    <div
      className="tab-bar__lens-shadow"
      style={{
        width,
        height,
        borderRadius: height / 2,
        transform: `translate(${rect.x}px, ${rect.y}px) scale(${rect.width / width}, ${rect.height / height})`,
        opacity: alpha,
        boxShadow: `0 ${shadow.below}px ${2 * shadow.sigma}px ${shadow.grow}px rgba(0, 0, 0, ${shadow.alpha})`,
      }}
    />
  );
}

/**
 * The platter's press glow (pt; levels added at full glow): `base` all over, `spot` more at the finger
 * (σ pt), spreading and dimming as it travels like a button's (container/motion.ts). Measured on the
 * simulator (tools/lensfix/glow_specs.py): +11 to +12 whatever is under it (black 100 → 111, dark over
 * white 181 → 193, light over white 241 → 252, glyphs 0 → 11), ~+16 77 pt from the finger.
 */
const PRESS_GLOW = { base: 11.5, spot: 12, sigma: 51 };

/** The glow's spot: e^(-u^2 / 2) over u = 0-3.2 from the center, once for all (gray, the same in sRGB and P3). */
let glowSpot: string | null = null;
function glowSpotImage() {
  if (glowSpot) return glowSpot;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2)) * 3.2;
      const level = Math.round(255 * Math.exp(-(u * u) / 2));
      const at = (y * size + x) * 4;
      image.data[at] = image.data[at + 1] = image.data[at + 2] = level;
      image.data[at + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  glowSpot = canvas.toDataURL("image/png");
  return glowSpot;
}

/**
 * The press glow: levels added to what is under it, in a backdrop filter. `mix-blend-mode: plus-lighter` draws the same
 * and stalled the GPU process 340-400 ms, once a process, on the first press or the next (8 of 8 runs in Chrome for
 * Testing; hiding the glow, 0 of 8), whatever had been drawn ahead of it.
 */
function PressGlow({ shape, x, y, moved, scale, opacity }: { shape: Rect; x: number; y: number; moved: number; scale: number; opacity: number }) {
  const id = `glow-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  // A filter's box on whole points: transformed or off the grid, it resamples what is under it, softening every edge.
  const left = Math.floor(shape.x);
  const top = Math.floor(shape.y);
  const width = Math.ceil(shape.x + shape.width) - left;
  const height = Math.ceil(shape.y + shape.height) - top;
  const cx = Math.min(shape.x + shape.width, Math.max(shape.x, x)) - left;
  const cy = Math.min(shape.y + shape.height, Math.max(shape.y, y)) - top;
  const spread = PRESS_GLOW.sigma + 0.77 * moved;
  const spot = (PRESS_GLOW.spot * (PRESS_GLOW.sigma / spread) ** 0.6) / 255;
  const radius = spread * 3.2 * scale;
  const base = (PRESS_GLOW.base / 255) * 100;
  const clip = `inset(${shape.y - top}px ${left + width - shape.x - shape.width}px ${top + height - shape.y - shape.height}px ${shape.x - left}px round ${Math.min(shape.width, shape.height) / 2}px)`;
  return (
    <div className="tab-bar__glow" style={{ left, top, width, height, clipPath: clip, opacity, backdropFilter: `url(#${id})` }}>
      <svg className="tab-bar__defs" width="0" height="0" aria-hidden="true">
        <filter id={id} x="0" y="0" width={width} height={height} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feFlood floodColor={`rgb(${base}%, ${base}%, ${base}%)`} result="base" />
          <feImage href={glowSpotImage()} x={cx - radius} y={cy - radius} width={2 * radius} height={2 * radius} preserveAspectRatio="none" result="image" />
          <feColorMatrix in="image" type="matrix" values={`${spot} 0 0 0 0  0 ${spot} 0 0 0  0 0 ${spot} 0 0  0 0 0 1 0`} result="spot" />
          <feComposite in="base" in2="spot" operator="arithmetic" k2="1" k3="1" result="levels" />
          <feComposite in="SourceGraphic" in2="levels" operator="arithmetic" k2="1" k3="1" />
        </filter>
      </svg>
    </div>
  );
}

/**
 * The iPad bar's press glow: `levels` added all over the platter, ink and all, in a filter that never changes (iOS: +13 whatever is under it, over black, gray, dark over
 * white; only ~+3 more near the finger, left out: a spot that moves is a filter rebuilt every frame).
 */
export function FlatGlow({ shape, levels, opacity }: { shape: Rect; levels: number; opacity: number }) {
  const id = `glow-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const left = Math.floor(shape.x);
  const top = Math.floor(shape.y);
  const width = Math.ceil(shape.x + shape.width) - left;
  const height = Math.ceil(shape.y + shape.height) - top;
  const level = (levels / 255) * 100;
  const clip = `inset(${shape.y - top}px ${left + width - shape.x - shape.width}px ${top + height - shape.y - shape.height}px ${shape.x - left}px round ${Math.min(shape.width, shape.height) / 2}px)`;
  return (
    <div className="tab-bar__glow" style={{ left, top, width, height, clipPath: clip, opacity, backdropFilter: `url(#${id})` }}>
      <svg className="tab-bar__defs" width="0" height="0" aria-hidden="true">
        <filter id={id} colorInterpolationFilters="sRGB">
          <feFlood floodColor={`rgb(${level}%, ${level}%, ${level}%)`} result="levels" />
          <feComposite in="SourceGraphic" in2="levels" operator="arithmetic" k2="1" k3="1" />
        </filter>
      </svg>
    </div>
  );
}

/** `?lensoff=1`: the lens without refraction (what it refracts, for fitting it: tools/tabfix/fit_lens.py). */
let lensDebug: { search: string; strength: number } | null = null;
const lensDebugStrength = () => {
  if (typeof window === "undefined") return 1;
  if (lensDebug?.search === window.location.search) return lensDebug.strength;
  const strength = new URLSearchParams(window.location.search).has("lensoff") ? 0 : 1;
  lensDebug = { search: window.location.search, strength };
  return strength;
};

/** The lens's maps are drawn at this resolution (px per pt), whatever the display's. */
const LENS_DSF = 3;

/**
 * The lens: clear glass as a backdrop filter over everything of the bar under
 * it (lens.ts), at `rect`. Its maps are for `base` (the lifted size, where the
 * refraction shows most), scaled onto the lens, and its strength is `lift`.
 */
/** The lens's maps for `base` (the lifted size), drawn in a worker once per size (whole pt, so a live resize reuses them). */
export function useLensMaps(base: { width: number; height: number }, optics: LensOptics = LENS_OPTICS): LensMaps | null {
  const width = Math.round(base.width);
  const height = Math.round(base.height);
  const [maps, setMaps] = useState<LensMaps | null>(null);
  useEffect(() => {
    let live = true;
    lensMaps(width, height, LENS_DSF, optics).then((next) => live && setMaps(next));
    return () => {
      live = false;
    };
  }, [width, height, optics]);
  return maps;
}

/** A lens's capsule before its stretch (iOS's bounds, which change with the cell under it). */
export type LensShape = { width: number; height: number };

/**
 * A capsule of any width from the maps of one wider capsule, which are the same all along between its caps: the maps at the lens's height (as iOS's SDF, a true
 * capsule), only the stretch bending the caps.
 */
function lensCaps(rect: Rect, shape: LensShape, maps: LensMaps) {
  const width = maps.width - 2 * LENS_MARGIN;
  const height = maps.height - 2 * LENS_MARGIN;
  const sy = rect.height / height;
  // A shape wider than the maps (a lens barely lifted, its glass not showing yet) stretches them.
  const sx = Math.max((rect.width / shape.width) * (shape.height / height), rect.width / width);
  return { sx, sy, height };
}

/** Where a lens (or its copy) layer goes for `rect`: the maps' box, centred on it, scaled to it. */
function lensBox(rect: Rect, maps: LensMaps) {
  // The maps' own size (a new size's may still be on their way: these are scaled meanwhile).
  const sx = rect.width / (maps.width - 2 * LENS_MARGIN);
  const sy = rect.height / (maps.height - 2 * LENS_MARGIN);
  return {
    sx,
    sy,
    style: {
      left: rect.x + rect.width / 2 - maps.width / 2,
      top: rect.y + rect.height / 2 - maps.height / 2,
      width: maps.width,
      height: maps.height,
      transform: `scale(${sx}, ${sy})`,
      // Clipped just past the capsule: a scaled backdrop-filter box draws a seam along its own edge.
      clipPath: `inset(${LENS_MARGIN - 2}px round ${(maps.height - 2 * LENS_MARGIN) / 2 + 2}px)`,
    },
  };
}

const RED_CHANNEL_MATRIX = "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0 1";
const GREEN_CHANNEL_MATRIX = "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 0 1";
const LENS_CAP_PAST = 12;

const LensStatics = memo(function LensStatics({ maps, p3, cap, boxWidth, bleedX, bleedY, bleedWidth, bleedHeight }: { maps: LensMaps; p3: boolean; cap: boolean; boxWidth: number; bleedX: number; bleedY: number; bleedWidth: number; bleedHeight: number }) {
  const bleed = { x: bleedX, y: bleedY, width: bleedWidth, height: bleedHeight };
  return (
    <>
      {/* Red's displacement and blue's (green the mean of the two): two passes. */}
      <feImage href={maps.redX} {...bleed} preserveAspectRatio="none" result="redX" />
      <feImage href={maps.redY} {...bleed} preserveAspectRatio="none" result="redY" />
      <feColorMatrix in="redX" type="matrix" values={RED_CHANNEL_MATRIX} result="redR" />
      <feColorMatrix in="redY" type="matrix" values={GREEN_CHANNEL_MATRIX} result="redG" />
      <feComposite in="redR" in2="redG" operator="arithmetic" k2="1" k3="1" result={p3 ? "redEncoded" : "redMap"} />
      {p3 ? <feColorMatrix in="redEncoded" colorInterpolationFilters="linearRGB" type="matrix" values={P3_TO_SRGB} result="redMap" /> : null}
      <feImage href={maps.blueX} {...bleed} preserveAspectRatio="none" result="blueX" />
      <feImage href={maps.blueY} {...bleed} preserveAspectRatio="none" result="blueY" />
      <feColorMatrix in="blueX" type="matrix" values={RED_CHANNEL_MATRIX} result="blueR" />
      <feColorMatrix in="blueY" type="matrix" values={GREEN_CHANNEL_MATRIX} result="blueG" />
      <feComposite in="blueR" in2="blueG" operator="arithmetic" k2="1" k3="1" result={p3 ? "blueEncoded" : "blueMap"} />
      {p3 ? <feColorMatrix in="blueEncoded" colorInterpolationFilters="linearRGB" type="matrix" values={P3_TO_SRGB} result="blueMap" /> : null}
      {/* Green at its own place (halfway between red's and blue's maps): three passes, a continuous spectrum
          at every edge the rim magnifies (two gave blocks of orange and blue). */}
      <feImage href={maps.greenX} {...bleed} preserveAspectRatio="none" result="greenX" />
      <feImage href={maps.greenY} {...bleed} preserveAspectRatio="none" result="greenY" />
      <feColorMatrix in="greenX" type="matrix" values={RED_CHANNEL_MATRIX} result="greenR" />
      <feColorMatrix in="greenY" type="matrix" values={GREEN_CHANNEL_MATRIX} result="greenG" />
      <feComposite in="greenR" in2="greenG" operator="arithmetic" k2="1" k3="1" result={p3 ? "greenEncoded" : "greenMap"} />
      {p3 ? <feColorMatrix in="greenEncoded" colorInterpolationFilters="linearRGB" type="matrix" values={P3_TO_SRGB} result="greenMap" /> : null}
      {cap
        ? [1, 2, 3].map((n) => (
            <Fragment key={n}>
              <feOffset in="SourceGraphic" x={LENS_CAP_CUT} y={0} width={boxWidth} height={maps.height} result={`kept${n}`} />
              <feOffset in={`kept${n}`} x={-LENS_CAP_PAST} y={0} width={boxWidth + LENS_CAP_PAST} height={maps.height} dx={LENS_CAP_CUT - LENS_CAP_PAST} result={`shifted${n}`} />
              <feMerge result={`source${n}`}>
                <feMergeNode in={`shifted${n}`} />
                <feMergeNode in={`kept${n}`} />
              </feMerge>
            </Fragment>
          ))
        : null}
    </>
  );
});

export function LensLayer({ rect, maps, lift, alpha, shape, softness = LENS_OPTICS.softness }: { rect: Rect; maps: LensMaps | null; lift: number; alpha?: number; shape?: LensShape; softness?: readonly number[] }) {
  const id = `lens-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  // Chrome converts a coloured displacement map into a P3 display's before reading it, so x and y leak into each other and x
  // shrinks about 20% (tools/lensfix/crosstalk.py). Each map is converted the other way first (lens.ts MAP_SPAN keeps it in gamut).
  const p3 = useFilterSpace() === "p3";
  if (!maps) return null;
  const strength = maps.scale * lift * lensDebugStrength();
  // The maps reach past the filter's box (as drawn), so its edge pixels are the maps' (neutral) inside, not
  // blended with transparent past them (a seam all around the box).
  const bleed = { x: -LENS_BLEED, y: -LENS_BLEED, width: maps.width + 2 * LENS_BLEED, height: maps.height + 2 * LENS_BLEED };
  // No filter without glass: nothing to show, and Chrome would run every pass of it whenever what is under it
  // changes (an expand: ~84 fps with it, 105 without). The rehearsal has compiled its pipelines.
  const look = { backdropFilter: lift > 0 ? `url(#${id})` : undefined, opacity: alpha };
  // A true capsule whatever its width: each cap's half a layer of its own over a filter that doesn't change (a filter whose images move every frame took the bar to
  // ~65 fps), placed by transform, cut by a clip where the two meet.
  const caps = shape ? lensCaps(rect, shape, maps) : null;
  // `cap`: this layer reads nothing of the other under it: its first 2 pt of input are cut, and what's sampled there or past its edge reads its own next pt, shifted there
  // (dispersion samples along the rim, across the join, as far as this).
  const lensFilter = (filterId: string, boxWidth: number, bleed: { x: number; y: number; width: number; height: number }, cap = false) => (
        <filter id={filterId} x={cap ? -LENS_CAP_PAST : 0} y="0" width={boxWidth + (cap ? LENS_CAP_PAST : 0)} height={maps.height} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <LensStatics maps={maps} p3={p3} cap={cap} boxWidth={boxWidth} bleedX={bleed.x} bleedY={bleed.y} bleedWidth={bleed.width} bleedHeight={bleed.height} />
          <feDisplacementMap in={cap ? "source1" : "SourceGraphic"} in2="redMap" scale={strength} xChannelSelector="R" yChannelSelector="G" result="far" />
          <feColorMatrix in="far" type="matrix" values={CHANNEL_ROWS[0]} result="farRed" />
          <feDisplacementMap in={cap ? "source2" : "SourceGraphic"} in2="greenMap" scale={strength} xChannelSelector="R" yChannelSelector="G" result="mid" />
          <feColorMatrix in="mid" type="matrix" values={CHANNEL_ROWS[1]} result="midGreen" />
          <feDisplacementMap in={cap ? "source3" : "SourceGraphic"} in2="blueMap" scale={strength} xChannelSelector="R" yChannelSelector="G" result="near" />
          <feColorMatrix in="near" type="matrix" values={CHANNEL_ROWS[2]} result="nearBlue" />
          <feComposite in="farRed" in2="midGreen" operator="arithmetic" k2="1" k3="1" result="redGreen" />
          <feComposite in="redGreen" in2="nearBlue" operator="arithmetic" k2="1" k3="1" result="sharp" />
          {/* Softened (iOS samples the magnified rim smoothly; Chrome takes the nearest pixel), mostly across, the
              way the dispersion runs, so the three samples grade into one spectrum: the whole box, which costs one
              blur (masking it to the rim band cost five passes), with the glass: nothing at rest, where the selected
              ink lies under this layer. */}
          <feGaussianBlur in="sharp" stdDeviation={`${softness[0] * lift} ${softness[1] * lift}`} edgeMode="duplicate" result="refracted" />
          {/* The outline and the thin-film ring inside it (colours, which Chrome manages into the display's), over the refraction as it lifts. */}
          <feImage href={maps.ring} {...bleed} preserveAspectRatio="none" result="ringImage" />
          <feColorMatrix in="ringImage" type="matrix" values={`${lift} 0 0 0 0  0 ${lift} 0 0 0  0 0 ${lift} 0 0  0 0 0 0 1`} result="ring" />
          <feBlend in="refracted" in2="ring" mode="difference" result="ringed" />
          <feImage href={maps.outline} {...bleed} preserveAspectRatio="none" result="outlineImage" />
          <feColorMatrix in="outlineImage" type="matrix" values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${Math.max(lift, 0.001)} 0`} result="outline" />
          <feComposite in="outline" in2="ringed" operator="over" />
        </filter>
  );
  return (
    <div
      className={caps ? undefined : "tab-bar__lens"}
      aria-hidden="true"
      style={caps ? undefined : { ...lensBox(rect, maps).style, ...look }}
    >
      {caps ? <LensCaps rect={rect} maps={maps} caps={caps} look={look} cap={{ backdropFilter: lift > 0 ? `url(#${id}-cap)` : undefined }} /> : null}
      <svg className="tab-bar__defs" width="0" height="0" aria-hidden="true">
        {lensFilter(id, maps.width, bleed)}
        {caps ? lensFilter(`${id}-cap`, LENS_CAP_BOX(maps), { ...bleed, x: bleed.x + LENS_CAP_BOX(maps) - maps.width }, true) : null}
      </svg>
    </div>
  );
}

/** The right cap's own box: from a little before the cap to past the maps' end. It starts this far (pt) before where the layers meet. */
const LENS_CAP_LEAD = 1;
const LENS_CAP_BOX = (maps: LensMaps) => (maps.height - 2 * LENS_MARGIN) / 2 + 4 + LENS_MARGIN + LENS_CAP_LEAD;
/** How much of what's under the cap's box (pt, from its left) it doesn't read: as far as the other layer can reach, past where they meet. */
const LENS_CAP_CUT = LENS_CAP_LEAD + 1.5;

/**
 * The lens's two layers. The cap's small box never changes size and never reads what the other drew, which would refract that twice (dispersion samples along the rim,
 * across the join), and the other, under it, reaches 1 pt past where they meet: each layer's edge lands on its own fractional pixel, and with less, at some positions the two just
 * missed, a column of unrefracted page (30%).
 */
function LensCaps({ rect, maps, caps, look, cap }: { rect: Rect; maps: LensMaps; caps: ReturnType<typeof lensCaps>; look: CSSProperties; cap: CSSProperties }) {
  const { sx, sy, height } = caps;
  const top = rect.y + rect.height / 2 - maps.height / 2;
  const edge = LENS_MARGIN - 2;
  const round = height / 2 + 2;
  const box = LENS_CAP_BOX(maps);
  const join = rect.x + rect.width - (box - LENS_MARGIN - LENS_CAP_LEAD) * sx;
  const place = { top, height: maps.height, transform: `scale(${sx}, ${sy})`, transformOrigin: "0 50%" };
  const left = rect.x - LENS_MARGIN * sx;
  return (
    <>
      <div
        className="tab-bar__lens"
        style={{ ...look, ...place, left, width: maps.width, clipPath: `inset(${edge}px ${maps.width - (join - left) / sx - 1}px ${edge}px ${edge}px round ${round}px 0 0 ${round}px)` }}
      />
      <div
        className="tab-bar__lens"
        style={{ ...look, ...cap, ...place, left: join - LENS_CAP_LEAD * sx, width: box, clipPath: `inset(${edge}px ${edge}px ${edge}px ${LENS_CAP_LEAD}px round 0 ${round}px ${round}px 0)` }}
      />
    </>
  );
}

/**
 * The copy of the tab buttons over the lens's glass (iOS draws it there with
 * a field of its own: magnified hard toward the rim, where the glass under it
 * shrinks; lens.ts copy*). Its colour is the selected ink's, from what is
 * under it (`inkMatrix` as a backdrop filter); its shape a mask: the glyph
 * images, placed each frame, through the copy's displacement (a static filter
 * in the lens's box, which moves with it). It comes in with the glass, as the
 * copy under the lens (SelectedInk) gives way.
 */
const PLAIN_INK = { light: "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0 1", dark: "0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0 1" };

export function CopyLayer({
  rect,
  maps,
  glass,
  alpha,
  scheme,
  glyphs,
  titles,
  plain = false,
}: {
  /** The plain label colour, not the selected ink (the iPad's unselected titles). */
  plain?: boolean;
  rect: Rect;
  maps: LensMaps | null;
  glass: number;
  alpha?: number;
  scheme: "light" | "dark";
  /** Each button's glyph image and where it is drawn (TabView coordinates). */
  glyphs: { url: string; x: number; y: number; width: number; height: number }[];
  /** Titles drawn as text (the Duo strip's, whose images have none), centred on (x, y) (TabView coordinates). */
  titles?: { text: string; x: number; y: number; size: number; sizeY?: number; weight: number; alpha: number }[];
}) {
  const id = `copy-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const p3 = useFilterSpace() === "p3";
  const allTitles = useTitleImages(titles);
  if (!maps) return null;
  const box = lensBox(rect, maps);
  // TabView coordinates into the layer's own.
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const local = (x: number, y: number) => ({ x: maps.width / 2 + (x - cx) / box.sx, y: maps.height / 2 + (y - cy) / box.sy });
  const bleed = { x: -LENS_BLEED, y: -LENS_BLEED, width: maps.width + 2 * LENS_BLEED, height: maps.height + 2 * LENS_BLEED };
  const area = { x: 0, y: 0, width: maps.width, height: maps.height };
  // Only what reaches the box: a filter's images all go over to the GPU process every frame it changes (all four glyphs
  // made ~50 frames of a drag late).
  const reaches = (x: number, y: number, width: number, height: number) => {
    const at = local(x, y);
    return at.x < maps.width && at.y < maps.height && at.x + width / box.sx > 0 && at.y + height / box.sy > 0;
  };
  const shownGlyphs = glyphs.filter((glyph) => reaches(glyph.x, glyph.y, glyph.width, glyph.height));
  const titleImages = allTitles.filter((title) => reaches(title.x - title.width / 2, title.y - title.height / 2, title.width, title.height));
  return (
    <>
      <svg className="tab-bar__defs" width="0" height="0" aria-hidden="true">
        <SrgbFilter id={`${id}-ink`} {...area} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse">
          <feColorMatrix type="matrix" values={plain ? PLAIN_INK[scheme] : inkMatrix(scheme)} result="ink" />
          {shownGlyphs.map((glyph, i) => {
            const at = local(glyph.x, glyph.y);
            return <feImage key={i} href={glyph.url} x={pt3(at.x)} y={pt3(at.y)} width={pt3(glyph.width / box.sx)} height={pt3(glyph.height / box.sy)} preserveAspectRatio="none" result={`glyph${i}`} />;
          })}
          {titleImages.map((title, i) => {
            const at = local(title.x - title.width / 2, title.y - title.height / 2);
            return <feImage key={i} href={title.url} x={pt3(at.x)} y={pt3(at.y)} width={pt3(title.width / box.sx)} height={pt3(title.height / box.sy)} preserveAspectRatio="none" result={`title${i}`} />;
          })}
          {titleImages.length ? (
            <feMerge result="titles">
              {titleImages.map((_, i) => (
                <feMergeNode key={i} in={`title${i}`} />
              ))}
            </feMerge>
          ) : null}
          {titleImages.length ? <feColorMatrix in="titles" type="matrix" values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${titleImages[0].alpha} 0`} result="titlesFaded" /> : null}
          <feMerge result="shapes">
            {shownGlyphs.map((_, i) => (
              <feMergeNode key={i} in={`glyph${i}`} />
            ))}
            {titleImages.length ? <feMergeNode in="titlesFaded" /> : null}
          </feMerge>
          <feImage href={maps.copyX} {...bleed} preserveAspectRatio="none" result="copyX" />
          <feImage href={maps.copyY} {...bleed} preserveAspectRatio="none" result="copyY" />
          <feColorMatrix in="copyX" type="matrix" values={RED_CHANNEL_MATRIX} result="copyR" />
          <feColorMatrix in="copyY" type="matrix" values={GREEN_CHANNEL_MATRIX} result="copyG" />
          <feComposite in="copyR" in2="copyG" operator="arithmetic" k2="1" k3="1" result={p3 ? "copyEncoded" : "copyMap"} />
          {p3 ? <feColorMatrix in="copyEncoded" colorInterpolationFilters="linearRGB" type="matrix" values={P3_TO_SRGB} result="copyMap" /> : null}
          <feDisplacementMap in="shapes" in2="copyMap" scale={maps.copyScale * glass * lensDebugStrength()} xChannelSelector="R" yChannelSelector="G" result="sharp" />
          {/* Softened along the rim, where it is magnified (iOS's curls are smooth; Chrome takes the nearest pixel). */}
          <feGaussianBlur in="sharp" stdDeviation={LENS_OPTICS.copySoftness} result="soft" />
          <feImage href={maps.band} {...bleed} preserveAspectRatio="none" result="band" />
          <feComposite in="soft" in2="band" operator="in" result="softBand" />
          <feComposite in="sharp" in2="band" operator="out" result="sharpInside" />
          <feComposite in="softBand" in2="sharpInside" operator="arithmetic" k2="1" k3="1" result="warped" />
          {/* The ink only through the shapes, in one filter: no way to draw it without them (a CSS mask is a tile of its own,
              and without it some Chromium builds drew the whole lens solid blue). */}
          <feComposite in="ink" in2="warped" operator="in" />
        </SrgbFilter>
      </svg>
      <div
        className="tab-bar__copy"
        aria-hidden="true"
        style={{
          ...box.style,
          backdropFilter: `url(#${id}-ink)`,
          opacity: alpha ?? (glass < 1 ? glass : undefined),
        }}
      />
    </>
  );
}

/**
 * The selected copy of every icon and title: the color under the glyphs
 * through `inkMatrix` (a backdrop filter), cut to the glyph shapes inside the
 * filter, inside the lens. One small layer per button, its glyphs an image of
 * their own (`useGlyphImages`) in a filter that never changes; where the
 * swollen platter puts the button and the magnification (iOS magnifies its
 * copy of the buttons in the lens 1.16× as it lifts, about each button's
 * center) are a CSS transform, and the lens a clip in the layer's own
 * coordinates, so a moving lens re-renders no filter (a filter whose images
 * move every frame took the bar to ~65 fps). Buttons the lens doesn't touch
 * draw nothing. A CSS mask with its clip moving was only rasterized where the
 * pill had been, so the moving lens came out solid ink elsewhere.
 */
function SelectedInk({
  dimmed,
  frames,
  offsets,
  magnify,
  glass,
  alpha,
  underBadges,
  items,
  bar,
  alternate,
  scheme,
  lens,
  clipPath,
  onGlyphs,
}: {
  /** A presentation is up (UIKit's tint adjustment). */
  dimmed: boolean;
  frames: ItemFrame[];
  offsets: { x: number; y: number }[];
  /** The glyphs' magnification, about each button's centre. */
  magnify: number;
  /** As the lens's glass comes up, it gives way to the copy over it (CopyLayer). */
  glass: number;
  alpha: number;
  underBadges: boolean;
  items: BarItem[];
  bar: BarLayout;
  alternate?: BarLayout | null;
  scheme: "light" | "dark";
  /** The lens, in the platter's coordinates. */
  lens: Rect;
  /** The lens as a clip of the whole layer (the fallback's). */
  clipPath: string;
  /** Told the glyph images (the copy over the glass draws the same). */
  onGlyphs: (glyphs: GlyphImage[] | null) => void;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const source = useRef<SVGGElement>(null);
  const glyphs = useGlyphImages(source, frames, items, bar);
  useEffect(() => onGlyphs(glyphs), [glyphs, onGlyphs]);
  const radius = lens.height / 2;
  const fade = (1 - glass) * alpha;
  // Drawn ahead (and kept in the cache): the other layout's images, for a rotation or a resize across layouts.
  const alternateFrames = useMemo(() => (alternate ? alternate.items.map((frame) => localFrame(frame, alternate.platter)) : null), [alternate]);
  useGlyphImages(source, alternateFrames, items, alternate ?? null);
  const inkFilters = useMemo(
    () =>
      glyphs
        ? glyphs.map((glyph, i) => (
            <SrgbFilter
              key={i}
              id={`ink-${id}-${i}`}
              x="0"
              y="0"
              width={glyph.box.width}
              height={glyph.box.height}
              filterUnits="userSpaceOnUse"
              primitiveUnits="userSpaceOnUse"
            >
              <feColorMatrix type="matrix" values={dimmed ? DIMMED_SELECTED[scheme] : inkMatrix(scheme)} result="ink" />
              <feImage href={glyph.url} x="0" y="0" width={glyph.box.width} height={glyph.box.height} preserveAspectRatio="none" result="glyphs" />
              <feComposite in="ink" in2="glyphs" operator="in" />
            </SrgbFilter>
          ))
        : null,
    [glyphs, dimmed, scheme, id],
  );
  const iconSource = useMemo(
    () =>
      items.map((item, i) => (
        <svg key={i} width={24} height={24} viewBox="0 0 24 24" overflow="visible" style={{ color: "#fff" }}>
          {item.icon}
        </svg>
      )),
    [items],
  );
  return (
    <>
      <svg className="tab-bar__defs" width="0" height="0" aria-hidden="true">
        {inkFilters}
        {/* The icons, rendered once to be drawn into the glyph images. */}
        <g ref={source}>{iconSource}</g>
      </svg>
      {glyphs ? (
        glyphs.map((glyph, i) => {
          const frame = frames[i];
          // The layer's box at rest, and where the transform takes it.
          const left = frame.x + glyph.box.x;
          const top = frame.y + glyph.box.y;
          const { width, height } = glyph.box;
          // Where the swollen platter puts the button, at `magnify` (iOS: the copy at the button, 1.16×).
          const bx = left + width / 2 + offsets[i].x;
          const by = top + height / 2 + offsets[i].y;
          const cx = bx;
          const cy = by;
          const k = magnify;
          // Its ink on screen, one px over: the lens must reach that, not just the layer's box.
          const inkX = cx - (width / 2) * k + glyph.ink.x * k - 1;
          const inkY = cy - (height / 2) * k + glyph.ink.y * k - 1;
          const touches = lens.x < inkX + glyph.ink.width * k + 2 && inkX < lens.x + lens.width && lens.y < inkY + glyph.ink.height * k + 2 && inkY < lens.y + lens.height;
          if (!touches || fade <= 0) return null;
          // The lens, in the layer's own (untransformed) coordinates.
          const lx = (lens.x - cx) / k + width / 2;
          const ly = (lens.y - cy) / k + height / 2;
          const lw = lens.width / k;
          const lh = lens.height / k;
          return (
            <div
              key={i}
              className="tab-bar__ink-button"
              style={{
                left,
                top,
                width,
                height,
                transform: `translate(${cx - (left + width / 2)}px, ${cy - (top + height / 2)}px) scale(${k})`,
                backdropFilter: `url(#ink-${id}-${i})`,
                clipPath:
                  underBadges || !frame.badge
                    ? `inset(${ly}px ${width - lx - lw}px ${height - ly - lh}px ${lx}px round ${radius / k}px)`
                    : `path(evenodd, "${capsulePath({ x: lx, y: ly, width: lw, height: lh })} ${capsulePath({
                        x: (frame.badge.x + offsets[i].x - cx) / k + width / 2,
                        y: (frame.badge.y + offsets[i].y - cy) / k + height / 2,
                        width: frame.badge.width / k,
                        height: frame.badge.height / k,
                      })}")`,
                opacity: faded(fade),
              }}
            />
          );
        })
      ) : (
        // Until the images are drawn (a bar just mounted, at a size or layout not seen yet: a frame or two),
        // the same glyphs in the color the matrix gives over white (black, dark): never a frame without ink.
        <Ink frames={frames} offsets={offsets} items={items} bar={bar} weight={bar.selectedTitleWeight} selected underBadges={underBadges} style={{ color: INK_FALLBACK[scheme], clipPath, opacity: faded(alpha) }} />
      )}
    </>
  );
}

/** While a presentation is up (real tab, sampled: unselected 8 -> 53 on the pill's 229, selected blue -> 177). */
const DIMMED_INK = 0.8;
const DIMMED_SELECTED = { light: "0 0 0 0 .694  0 0 0 0 .694  0 0 0 0 .698  0 0 0 1 0", dark: "0 0 0 0 .376  0 0 0 0 .376  0 0 0 0 .38  0 0 0 1 0" };

/** INK's selected matrix over white (light) and black (dark). */
const INK_FALLBACK = { light: "rgb(0, 136, 255)", dark: "rgb(0, 144, 255)" };

/** Glyph images beyond a button's frame by this much (pt): a title wider than its button, a magnified icon. */
const GLYPH_PAD = 6;

type GlyphImage = { url: string; box: { x: number; y: number; width: number; height: number }; ink: { x: number; y: number; width: number; height: number } };

/** Images by everything drawn in them, kept for the page's life (a few per tab and layout). */
const glyphCache = new Map<string, Promise<GlyphImage>>();

/**
 * Each button's icon and selected title in white on transparent, at the
 * device's pixel density, as an image URL (the filter uses its alpha, which
 * Chrome does not color-manage), with its box relative to the button's
 * frame. Titles are drawn with the page's Inter, like the SVG text they
 * replace: UIKit's baseline, one ascender below the top. Images are cached
 * by what they draw, so a bar that only moves (a resize) never waits; null
 * while this layout's are drawing.
 */
function useGlyphImages(source: RefObject<SVGGElement | null>, frames: ItemFrame[] | null, items: BarItem[], bar: BarLayout | null) {
  const [images, setImages] = useState<{ key: string; list: GlyphImage[] } | null>(null);
  const key = frames && bar
    ? JSON.stringify([
        frames.map((f) => [f.width, f.height, f.icon.x - f.x, f.icon.y - f.y, f.icon.size, f.selectedTitle.x - f.x, f.title.y - f.y]),
        items.map((item) => item.title),
        bar.kind,
        bar.titleSize,
        bar.selectedTitleWeight,
      ])
    : null;
  useEffect(() => {
    if (!frames || !bar || !key) return;
    let cancelled = false;
    const scale = Math.max(1, Math.round(window.devicePixelRatio || 1));
    const font = `${bar.selectedTitleWeight} ${bar.titleSize}px Inter`;
    const icons = [...(source.current?.children ?? [])] as SVGSVGElement[];
    const made = frames.map((frame, i) => {
      const icon = icons[i] ? new XMLSerializer().serializeToString(icons[i]) : "";
      const imageKey = JSON.stringify([
        frame.width,
        frame.height,
        frame.icon.x - frame.x,
        frame.icon.y - frame.y,
        frame.icon.size,
        frame.selectedTitle.x - frame.x,
        frame.title.y - frame.y,
        items[i].title,
        bar.kind,
        font,
        icon,
        scale,
      ]);
      let image = glyphCache.get(imageKey);
      if (!image) {
        image = drawGlyphs(icon, items[i].title, frame, bar, font, scale);
        glyphCache.set(imageKey, image);
      }
      return image;
    });
    Promise.all(made).then((list) => {
      if (!cancelled) setImages({ key, list });
    });
    return () => {
      cancelled = true;
    };
    // The key holds everything drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // Only images drawn for this layout (another layout's put its glyphs in the wrong places): until they are,
  // the caller draws the glyphs itself.
  return images && images.key === key ? images.list : null;
}

async function drawGlyphs(icon: string, title: string, frame: ItemFrame, bar: BarLayout, font: string, scale: number): Promise<GlyphImage> {
  const box = { x: -GLYPH_PAD, y: -GLYPH_PAD, width: frame.width + 2 * GLYPH_PAD, height: frame.height + 2 * GLYPH_PAD };
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(box.width * scale);
  canvas.height = Math.round(box.height * scale);
  const context = canvas.getContext("2d")!;
  context.scale(scale, scale);
  context.translate(GLYPH_PAD, GLYPH_PAD);
  await document.fonts.load(font);
  if (icon) {
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(icon)}`;
    await image.decode();
    context.drawImage(image, frame.icon.x - frame.x, frame.icon.y - frame.y, frame.icon.size, frame.icon.size);
  }
  context.fillStyle = "#fff";
  context.font = font;
  if (bar.kind !== "vertical") context.fillText(title, frame.selectedTitle.x - frame.x, frame.title.y - frame.y + bar.titleSize * INTER_ASCENT);
  // Where there's ink at all (pt, in the image): a layer whose clip misses it draws nothing.
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  let x0 = canvas.width, y0 = canvas.height, x1 = 0, y1 = 0;
  for (let y = 0, i = 3; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++, i += 4) {
      if (!data[i]) continue;
      if (x < x0) x0 = x;
      if (x >= x1) x1 = x + 1;
      if (y < y0) y0 = y;
      if (y >= y1) y1 = y + 1;
    }
  }
  // A data URL, not an object URL: kept in the cache, and decoded once.
  return { url: canvas.toDataURL("image/png"), box, ink: { x: x0 / scale, y: y0 / scale, width: Math.max(0, x1 - x0) / scale, height: Math.max(0, y1 - y0) / scale } };
}

/** One copy of every icon and title, in one color, each moved by its offset (the platter's swell). */
function Ink({
  frames,
  offsets,
  items,
  bar,
  weight,
  selected,
  underBadges,
  style,
}: {
  frames: ItemFrame[];
  offsets: { x: number; y: number }[];
  items: BarItem[];
  bar: BarLayout;
  weight: number;
  /** Lay titles out in their selected boxes. */
  selected: boolean;
  /** Draw what the badges cover too. Not while they are translucent: it would show through. */
  underBadges: boolean;
  style: CSSProperties;
}) {
  return (
    <div className="tab-bar__ink" style={style}>
      {frames.map((frame, i) => (
        <div
          key={i}
          className="tab-bar__item"
          style={{
            transform: offsets[i].x || offsets[i].y ? `translate(${offsets[i].x}px, ${offsets[i].y}px)` : undefined,
            clipPath: underBadges || !frame.badge ? undefined : `path(evenodd, "M-1000 -1000H4000V1000H-1000Z ${capsulePath(frame.badge)}")`,
          }}
        >
          <span className="tab-bar__icon" style={{ ...place(frame.icon.x, frame.icon.y), width: frame.icon.size, height: frame.icon.size }}>
            {items[i].icon}
          </span>
          {bar.kind === "vertical" ? null : (
            <span
              className="tab-bar__title"
              style={{
                // UILabel draws from its frame's top-left: baseline one ascender down, no half-leading.
                left: selected ? frame.selectedTitle.x : frame.title.x,
                top: frame.title.y,
                // A transform, since Chrome snaps a text box's layout position to whole CSS pixels.
                transform: `translateY(${TITLE_NUDGE}px)`,
                fontSize: bar.titleSize,
                fontWeight: weight,
              }}
            >
              {items[i].title}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

function barItems(tabs: TabItem[], all = false): BarItem[] {
  const toItem = (tab: TabItem): BarItem => ({
    value: tab.value,
    title: tab.title,
    icon: tab.icon,
    badge: tab.badge === undefined || tab.badge === 0 || tab.badge === "" ? undefined : String(tab.badge),
  });
  if (all || tabs.length <= MAX_PHONE_ITEMS) return tabs.map(toItem);
  return [
    ...tabs.slice(0, MAX_PHONE_ITEMS - 1).map(toItem),
    { value: MORE_VALUE, title: "More", icon: <MoreIcon />, iconWidth: MORE_ICON_WIDTH },
  ];
}

/**
 * Chrome paints SVG and text boxes at whole CSS pixels; UIKit places them at
 * device pixels (⅓ pt). Lay out at the whole pixel, translate the rest.
 */
function place(x: number, y: number): CSSProperties {
  const left = Math.floor(x + 1e-4);
  const top = Math.floor(y + 1e-4);
  return { left, top, transform: `translate(${(x - left).toFixed(4)}px, ${(y - top).toFixed(4)}px)` };
}

/** The More item's icon is the system's (SF "ellipsis", 18⅔ × 6⅓ pt): three dots, measured. */
const MORE_ICON_WIDTH = 18.67;

function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {[-8.33, 0, 8.33].map((dx) => (
        <circle key={dx} cx={12 + dx} cy={12} r={2.2} />
      ))}
    </svg>
  );
}

/** A capsule (radius = half the height) as an SVG path. */
function capsulePath({ x, y, width, height }: { x: number; y: number; width: number; height: number }): string {
  const r = Math.min(height, width) / 2;
  return [
    `M${x + r} ${y}`,
    `H${x + width - r}`,
    `A${r} ${r} 0 0 1 ${x + width - r} ${y + height}`,
    `H${x + r}`,
    `A${r} ${r} 0 0 1 ${x + r} ${y}`,
    "Z",
  ].join(" ");
}

/** Inter text widths, once the faces the bars use have loaded (null until then). */
export function useInterMeasure(): MeasureText | null {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const faces = ["400 12px Inter", "500 12px Inter", "500 10px Inter", "600 10px Inter", "400 17px Inter", "500 17px Inter", "600 17px Inter"];
    Promise.all(faces.map((font) => document.fonts.load(font))).then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return useMemo(() => {
    if (!ready) return null;
    const context = document.createElement("canvas").getContext("2d")!;
    return (text: string, weight: number, size: number) => {
      context.font = `${weight} ${size}px Inter`;
      return context.measureText(text).width;
    };
  }, [ready]);
}
