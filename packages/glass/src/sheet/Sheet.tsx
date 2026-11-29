"use client";

import { type CSSProperties, createContext, type ReactNode, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { filterSpace, P3_TO_SRGB, SRGB_TO_P3 } from "../engine/colorSpace";
import { createLeaner, type Lean, leanOf } from "../engine/lean";
import { touched } from "../engine/warmup";
import { useGlassSettings } from "../GlassProvider";
import { safeColumn } from "../system/safeArea";
import { PHONE as NAV_PHONE, type Metrics } from "../navigation/metrics";
import { useTintDimming, useModalFocus, usePresentationEnvironment } from "../presentation/layer";
import { sheetMaterial } from "./material";
import { springProgress, springSettled } from "../tabview/spring";
import { acquireMaps } from "../engine/mapCache";
import { createSheetGlass, sheetGlassRequests } from "./glass";
import { AFTER, type Detent, deviceFor, DIM, FLIP, GATE, GONE, GRABBER, LIGHT, NARROW, PAST_DETENT, PRESS, PROJECTION, type Rest, restOf, rubber, RUBBER, SELECT_LARGE_AT, SHEET_COLORS, type SheetDevice, sizedRest, type Sizing, SOLID_AFTER, SPRING, STACK } from "./metrics";
import "./sheet.css";

export type { Detent, Sizing };

/** The bar's metrics in this sheet: for a NavigationStack inside, `metrics={useSheetMetrics()}`. */
/** LIGHT as CSS: the spot is a fixed image, only moved. */
const lightAlpha = (r: number) => LIGHT.peak * Math.exp(-(r * r) / (2 * LIGHT.sigma * LIGHT.sigma));
const LIGHT_SPOT = `radial-gradient(circle closest-side, ${[0, 30, 60, 90, 120, 150, 180, 220, 280].map((r) => `rgba(255, 255, 255, ${(r === LIGHT.reach ? 0 : lightAlpha(r)).toFixed(4)}) ${((r / LIGHT.reach) * 100).toFixed(1)}%`).join(", ")})`;

/** What's held back goes out this long after the last change (ms). */
const LEAN_REST = 90;
/** A filter's first draw holds its frame about 250 ms while its maps decode: the lens stays on in motion until it has been on screen this long (ms). */
const LENS_WARM = 300;
/** After a drag that dismisses, motion holds this long for the dismissal's spring to start (ms). */
const DISMISS_GRACE = 200;

const SheetContext = createContext<Metrics | null>(null);
/** The sheet this one is presented from. */
const StackContext = createContext<{ cover: (on: boolean) => void; look: () => "glass" | "opaque" } | null>(null);
export const useSheetMetrics = () => useContext(SheetContext) ?? barMetrics(deviceFor("phone", { width: 402, height: 874 }), 0);

function barMetrics(device: SheetDevice, sheetY: number): Metrics {
  const { top, side, item, bottom, column } = device.bar;
  return {
    ...NAV_PHONE,
    safeTop: top,
    side,
    leadingStart: side,
    largeSide: side,
    itemHeight: item,
    barHeight: bottom - top,
    pageCorner: 0,
    tintLayer: true,
    column: column ? { right: side, width: item, top: Math.max(top, (safeColumn("duoOuter")?.top ?? 0) - sheetY), bottom: 24, pitch: 60 } : null,
  };
}

export type SheetProps = {
  isPresented: boolean;
  onDismiss?: () => void;
  /** `.presentationDetents`. Default: large. */
  detents?: Detent[];
  /** `selection:`, an index in `detents`, the one it opens at. */
  selectedDetent?: number;
  onSelectedDetentChange?: (index: number) => void;
  /** `.presentationDragIndicator`: automatic shows it with more than one detent. */
  dragIndicator?: "automatic" | "visible" | "hidden";
  /** `.presentationCornerRadius`. */
  cornerRadius?: number;
  /** `.presentationBackground`: a color instead of the glass and the opaque look. */
  background?: string;
  /** `.interactiveDismissDisabled`. */
  interactiveDismissDisabled?: boolean;
  /** `.presentationContentInteraction`: `resizes` (the default) has a drag in the content resize until the largest detent. */
  contentInteraction?: "automatic" | "resizes" | "scrolls";
  /** `.presentationSizing`: on a regular window, what it is with no detents. */
  sizing?: Sizing;
  "aria-label"?: string;
  children?: ReactNode;
  /** Fitting: which measured sizes draw the glass. */
  glass?: { frostSize?: number; tableSize?: number; tintAmount?: number };
  /**
   * `full` (the default): the glass in motion is the glass at rest. `fast`: while it's dragged or springing, the sheet's glass has no lens (its rim doesn't refract) and the bar's
   * buttons no glass, back on the first still frame. About 104 frames a second in a drag instead of 42, and the sheet 6 pt behind the finger instead of 34.
   */
  motionQuality?: "full" | "fast";
};

const SVG = "http://www.w3.org/2000/svg";

/** A backdrop filter adding `offset` to what's under it, in sRGB (iOS's vibrant fills). One per offset, made once. */
function offsetFilter(offset: number | [number, number, number]) {
  const [r, g, b] = typeof offset === "number" ? [offset, offset, offset] : offset;
  const id = `sheet-offset-${[r, g, b].join("_").replace(/[^0-9_]/g, "m")}-${filterSpace()}`;
  if (document.getElementById(id)) return `url(#${id})`;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.style.position = "absolute";
  const filter = document.createElementNS(SVG, "filter");
  filter.id = id;
  filter.setAttribute("x", "0");
  filter.setAttribute("y", "0");
  filter.setAttribute("width", "100%");
  filter.setAttribute("height", "100%");
  filter.setAttribute("color-interpolation-filters", "sRGB");
  const matrix = (values: string, input?: string, linear?: boolean) => {
    const m = document.createElementNS(SVG, "feColorMatrix");
    if (input) m.setAttribute("in", input);
    if (linear) m.setAttribute("color-interpolation-filters", "linearRGB");
    m.setAttribute("type", "matrix");
    m.setAttribute("values", values);
    filter.appendChild(m);
  };
  const p3 = filterSpace() === "p3";
  if (p3) matrix(P3_TO_SRGB, "SourceGraphic", true);
  matrix(`1 0 0 0 ${r} 0 1 0 0 ${g} 0 0 1 0 ${b} 0 0 0 1 0`, p3 ? undefined : "SourceGraphic");
  if (p3) matrix(SRGB_TO_P3, undefined, true);
  svg.appendChild(filter);
  document.body.appendChild(svg);
  return `url(#${id})`;
}

const clock = () => performance.now();

type Phase = "closed" | "presenting" | "open" | "dismissing";

/** What a frame draws. Nothing here renders React. */
type Live = {
  /** The top edge, at rest size. */
  y: number;
  /** The rest whose line the sides follow. */
  selected: number;
  /** Pressed, 0..1, on its own spring. */
  press: number;
  /** A rubber band past the ends: added to the sides. */
  narrow: number;
  look: "glass" | "opaque";
  /** The sheet's own fill over the glass, 0..1. It's on a spring of its own from the moment the look changes, whatever the sheet is doing. */
  fill: number;
  /** A list's background and cards, 0..1. */
  solid: number;
};

/** How much of its float is left at a top edge y: 1 at the detent below large, 0 at large. And what the glass's press line draws in. */
function floatAt(y: number, s: Live, rests: Rest[], device: SheetDevice) {
  const rest = rests[s.selected];
  const below = [...rests].reverse().find((r) => !r.large);
  if (!below) return { q: 0, narrow: 0 };
  if (rest.large) {
    if (y >= below.y) return { q: 1, narrow: 0 };
    // Selected large: a straight line, reaching none about 10 pt short of the top.
    const end = device.top + 10;
    return { q: Math.max(0, (y - end) / (below.y - end)), narrow: 0 };
  }
  if (y >= rest.y) return { q: 1, narrow: 0 };
  const hasLarge = rests.some((r) => r.large);
  if (!hasLarge) return { q: 1, narrow: 0 };
  const span = rest.y - device.top;
  const u = (rest.y - y) / span;
  return { q: 1 - device.glassLine.ease * u, narrow: device.glassLine.narrow * (rest.y - y) };
}

/**
 * SwiftUI's `.sheet(isPresented:) { content }`, with its presentation modifiers. A touch drives it directly, every style written per frame, so it follows every
 * frame. Below `large` it's glass and, on a phone, floats, laid out at the window's width and scaled; `large` is opaque and fills the width.
 */
export function Sheet({ isPresented, onDismiss, detents, selectedDetent = 0, onSelectedDetentChange, dragIndicator = "automatic", cornerRadius, background, interactiveDismissDisabled = false, contentInteraction = "automatic", sizing = "automatic", children, glass, motionQuality = "full", "aria-label": ariaLabel = "Sheet" }: SheetProps) {
  const { scheme } = useGlassSettings();
  const { idiom, window: win, root } = usePresentationEnvironment();
  const list = useMemo<Detent[]>(() => (detents?.length ? detents : ["large"]), [detents]);
  const parent = useContext(StackContext);
  const [overOpaque, setOverOpaque] = useState(false);
  const device = useMemo(() => {
    const d = deviceFor(idiom, win ?? { width: 402, height: 874 }, !win || (win.width >= 1032 && win.height >= 1032));
    return overOpaque ? { ...d, top: d.top + STACK.lower } : d;
  }, [idiom, win, overOpaque]);
  const sized = !detents?.length ? sizedRest(sizing, device) : null;
  const rests = useMemo(() => (sized ? [sized] : list.map((d) => restOf(d, device)).sort((a, b) => b.y - a.y)), [list, device, sized?.y, sized?.height, sized?.width]); // eslint-disable-line react-hooks/exhaustive-deps
  const order = useMemo(() => (sized ? [0] : list.map((d) => rests.findIndex((r) => r.y === restOf(d, device).y))), [list, rests, device, sized]);
  const hasGlass = !background && rests.some((r) => !r.large);
  const [phase, setPhase] = useState<Phase>("closed");
  const [seen, setSeen] = useState(false);
  if (seen !== isPresented) {
    setSeen(isPresented);
    if (isPresented) setPhase("presenting");
    else if (phase === "open" || phase === "presenting") setPhase("dismissing");
  }
  const sheet = useRef<HTMLDivElement>(null);
  const glassHost = useRef<HTMLDivElement>(null);
  const clip = useRef<HTMLDivElement>(null);
  const dimEl = useRef<HTMLDivElement>(null);
  const glassApi = useRef<ReturnType<typeof createSheetGlass> | null>(null);
  const glassPlacement = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const gesturePage = useRef<HTMLElement | null>(null);
  const live = useRef<Live>({ y: device.height + GONE, selected: order[selectedDetent] ?? 0, press: 0, narrow: 0, look: "glass", fill: 0, solid: 0 });
  const [settled, setSettled] = useState(order[selectedDetent] ?? 0);
  const frame = useRef(0);
  type MoveAnimation = { to: number; A: number; B: number; start: number; done?: () => void; entry?: boolean };
  type PressAnimation = { on: boolean; from: number; start: number; spring: { response: number; damping: number } };
  type CoverAnimation = { on: boolean; from: number; start: number };
  type FadeAnimation = { toFill: number; fromFill: number; fromSolid: number; fadesList: boolean; start: number; rate: number };
  const animationFrame = useRef(0);
  const writeDirty = useRef(false);
  const moveAnimation = useRef<MoveAnimation | null>(null);
  const pressAnimation = useRef<PressAnimation | null>(null);
  const coverAnimation = useRef<CoverAnimation | null>(null);
  const fadeAnimation = useRef<FadeAnimation | null>(null);
  const lean = useRef<Lean | null>(null);
  const leaner = useRef<ReturnType<typeof createLeaner> | null>(null);
  const light = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const spotAt = useRef({ x: -1e4, y: -1e4 });
  const spotRest = useRef(0);
  const leanRest = useRef(0);
  const velocityOut = useRef(0);
  const lifted = useRef(false);
  const motion = useRef(false);
  const lensSince = useRef(0);
  const dismissedAt = useRef(-Infinity);
  const [glassReady, setGlassReady] = useState(!hasGlass);
  // Short enough, it's a capsule.
  const short = rests[0].height / 2;
  const top = Math.min(cornerRadius ?? device.corner.top, short);
  const bottomCorner = Math.min(cornerRadius ?? device.corner.bottom, short);
  const glassWidth = rests[0].width;
  const span = rests[rests.length - 1].large && rests.length > 1 ? rests[rests.length - 2].y - device.top : 0;
  // As tall as it's ever seen: up to large, as the fill comes over it on the way, or a rubber band's end.
  const tall = Math.ceil(span ? device.height - device.largeBottom - device.top : rests[rests.length - 1].height + 170);
  const floatScale = rests[0].large ? 1 : rests[0].scale;
  const gone = device.height + GONE;

  const revealGlass = (force = false) => {
    const host = glassHost.current;
    const at = glassPlacement.current;
    if (!host || !at || !glassApi.current || host.dataset.look === "opaque") return;
    if (!force && host.style.visibility === "hidden") return;
    glassApi.current.place(at.x, at.y, at.w, at.h);
    glassPlacement.current = null;
  };
  const placeGlass = (x: number, y: number, w: number, h: number, concealed = false) => {
    glassPlacement.current = { x, y, w, h };
    const host = glassHost.current;
    if (!host || concealed || host.dataset.look === "opaque" || host.style.visibility === "hidden") return;
    revealGlass();
  };
  const fillConceals = () => {
    const el = sheet.current;
    if (!el) return false;
    const s = live.current;
    if (s.fill >= 1) return true;
    if (s.solid < 1) return false;
    const cached = gesturePage.current;
    return (cached && cached.classList.contains("nav-page") && el.contains(cached)) || !!el.querySelector(".nav-page");
  };

  /** Everything per frame: one transform on the sheet, the glass's frame, the clip's height. */
  const write = useRef(() => {});
  useLayoutEffect(() => {
    write.current = () => {
      const el = sheet.current;
      if (!el) return;
      const s = live.current;
      const rest = rests[s.selected];
      const low = rests[0];
      const { q, narrow } = floatAt(s.y, s, rests, device);
      const inset = (rests.find((r) => !r.large)?.x ?? 0) * q;
      const c = covered.current;
      const opaqueCover = s.look === "opaque" ? c : 0;
      const x = inset + s.narrow + narrow + STACK.inset * opaqueCover;
      const scale = (rest.width - 2 * x) / rest.width;
      const offBottom = low.large ? low.bottom : (rests.find((r) => !r.large)?.bottom ?? device.restBottom) * q + device.largeBottom * (1 - q);
      // Off the bottom as far as its float; dragged below its rest it keeps its height.
      const height = s.y > low.y || (low.large && rests.length === 1) ? low.height : (device.height - offBottom - s.y) / scale;
      const grow = s.press * (device.press / Math.max(height, rest.width));
      const total = scale * (1 + grow);
      const leaning = lean.current;
      const leanW = leaning?.width ?? 0;
      const leanH = leaning?.height ?? 0;
      const left = rest.left + x - (grow * scale * rest.width) / 2 + (leaning?.x ?? 0) - leanW / 2;
      const y = s.y - (grow * scale * height) / 2 + (leaning?.y ?? 0) - leanH / 2;
      el.style.transform = leaning ? `translate3d(${left}px, ${y}px, 0) scale(${total + leanW / rest.width}, ${total + leanH / height})` : `translate3d(${left}px, ${y}px, 0) scale(${total})`;
      el.style.height = `${height}px`;
      if (clip.current) clip.current.style.height = `${height}px`;
      // Glass under another sheet: gone, it takes its place.
      const hidden = s.look === "glass" && c > 0.02 ? "hidden" : "";
      const concealed = fillConceals();
      if (concealed) paintFill(true);
      placeGlass(left, y, rest.width * total + leanW, height * total + leanH, concealed || hidden === "hidden");
      if (el.dataset.look !== s.look) el.dataset.look = s.look;
      if (!concealed) paintFill(false);
      if (dimEl.current) dimEl.current.style.opacity = String(DIM[scheme] * Math.min(1, Math.max(0, (gone - s.y) / (gone - low.y))) * (1 - opaqueCover) * (parent ? 0 : 1));
      if (dimCover.current) dimCover.current.style.opacity = String(STACK.dim * opaqueCover);
      if (grabberEl.current) grabberEl.current.style.visibility = opaqueCover > 0.5 ? "hidden" : "visible";
      if (!hidden) revealGlass(true);
      if (clip.current && clip.current.style.visibility !== hidden) clip.current.style.visibility = hidden;
      if (glassHost.current && glassHost.current.style.visibility !== hidden) glassHost.current.style.visibility = hidden;
      if (motionQuality === "fast") applyMotion(el);
      (window as unknown as { __sheetTrace?: unknown[] }).__sheetTrace?.push([performance.now(), left, y, rest.width * total + leanW, height * total + leanH, s.look, s.fill, s.solid]);
    };
  });

  /** Dragged, or on a spring of its own (not the entry's) that's still half a device pixel or more from its end; a press keeps it going until it's that close too. */
  const inMotion = (now: number) => {
    if (drag.current?.mode === "sheet" || wheel.current || now - dismissedAt.current < DISMISS_GRACE) return true;
    const px = 0.5 / (window.devicePixelRatio || 1);
    const move = moveAnimation.current;
    if (move && !move.entry) {
      const t = Math.max(0, (now - move.start) / 1000);
      if (Math.exp(-((2 * Math.PI) / SPRING.response) * t) * (Math.abs(move.A) + Math.abs(move.B) * t) >= px) return true;
    }
    if (!motion.current) return false;
    const press = pressAnimation.current;
    const reach = press ? Math.abs((press.on ? 1 : 0) - press.from) * device.press : 0;
    return !!press && reach > 0 && !springSettled(now - press.start, press.spring.response, press.spring.damping, px / reach);
  };
  const applyMotion = (el: HTMLElement) => {
    const now = performance.now();
    motion.current = inMotion(now);
    const host = glassHost.current;
    if (host && glassApi.current && !lensSince.current && host.dataset.look === "glass" && host.style.visibility !== "hidden") lensSince.current = now;
    const lensOff = motion.current && lensSince.current > 0 && now - lensSince.current >= LENS_WARM;
    if (host && host.hasAttribute("data-motion") !== lensOff) host.toggleAttribute("data-motion", lensOff);
    if (el.hasAttribute("data-motion") !== motion.current) el.toggleAttribute("data-motion", motion.current);
  };

  useLayoutEffect(() => {
    if (motionQuality === "fast") return;
    motion.current = false;
    glassHost.current?.removeAttribute("data-motion");
    sheet.current?.removeAttribute("data-motion");
  }, [motionQuality]);

  // A sheet over this one.
  const covered = useRef(0);
  const dimCover = useRef<HTMLDivElement>(null);
  const grabberEl = useRef<HTMLDivElement>(null);
  const coverTo = (on: boolean) => {
    coverAnimation.current = { on, from: covered.current, start: performance.now() };
    pump();
  };
  const stack = useMemo(() => ({ cover: (on: boolean) => coverTo(on), look: () => live.current.look }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const showing = phase !== "closed" && phase !== "dismissing";
  useLayoutEffect(() => {
    if (!parent) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- what it opens over, read once as it opens
    if (showing) setOverOpaque(parent.look() === "opaque");
    parent.cover(showing);
  }, [showing]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancelMove = () => {
    cancelAnimationFrame(frame.current);
    moveAnimation.current = null;
  };
  const animationTick = (now: number) => {
    animationFrame.current = 0;
    const s = live.current;
    let active = false;
    const movesDone: (() => void)[] = [];
    const dirty = writeDirty.current;
    writeDirty.current = false;
    const move = moveAnimation.current;
    if (move) {
      const t = Math.max(0, (now - move.start) / 1000);
      s.y = move.to - Math.exp(-((2 * Math.PI) / SPRING.response) * t) * (move.A + move.B * t);
      if (springSettled(t * 1000, SPRING.response, SPRING.damping, 0.0004)) {
        s.y = move.to;
        moveAnimation.current = null;
        if (move.done) movesDone.push(move.done);
      } else active = true;
    }
    const press = pressAnimation.current;
    if (press) {
      const t = now - press.start;
      s.press = press.from + ((press.on ? 1 : 0) - press.from) * springProgress(t, press.spring.response, press.spring.damping);
      if (springSettled(t, press.spring.response, press.spring.damping, 0.002)) {
        s.press = press.on ? 1 : 0;
        pressAnimation.current = null;
      } else active = true;
    }
    const cover = coverAnimation.current;
    if (cover) {
      const t = now - cover.start;
      covered.current = cover.from + ((cover.on ? 1 : 0) - cover.from) * springProgress(t, SPRING.response, SPRING.damping);
      if (springSettled(t, SPRING.response, SPRING.damping, 0.001)) {
        covered.current = cover.on ? 1 : 0;
        coverAnimation.current = null;
      } else active = true;
    }
    const fade = fadeAnimation.current;
    if (fade) {
      const t = Math.max(0, now - fade.start);
      const w = (2 * Math.PI) / SPRING.response;
      const p = Math.min(1, 1 - Math.exp((-w * t) / 1000) * (1 + ((w - fade.rate) * t) / 1000));
      const done = springSettled(t, SPRING.response, SPRING.damping, 0.002);
      s.fill = done ? fade.toFill : fade.fromFill + (fade.toFill - fade.fromFill) * p;
      if (fade.fadesList) s.solid = done ? 0 : fade.fromSolid * (1 - p);
      if (done) fadeAnimation.current = null;
      else active = true;
    }
    if (dirty || move || press || cover || fade) write.current();
    if (active) animationFrame.current = requestAnimationFrame(animationTick);
    for (const done of movesDone) done();
  };
  const pump = () => {
    if (!animationFrame.current) animationFrame.current = requestAnimationFrame(animationTick);
  };
  const markWrite = () => {
    writeDirty.current = true;
    pump();
  };
  const fillEl = useRef<HTMLDivElement>(null);
  const fadeTimer = useRef(0);
  /** Only opacity on the fill itself, never above glass (a backdrop root makes a filter read nothing). The glass stays on under it until it's fully covered. */
  const paintFill = (concealed = fillConceals()) => {
    const s = live.current;
    const el = sheet.current;
    if (!el) return;
    const shown = s.fill > 0;
    if (fillEl.current) {
      const display = shown ? "block" : "none";
      if (fillEl.current.style.display !== display) fillEl.current.style.display = display;
      const opacity = String(s.fill);
      if (fillEl.current.style.opacity !== opacity) fillEl.current.style.opacity = opacity;
    }
    // (A list's page covers it all from the first frame: nothing of the glass shows, so it needn't draw through the fill's fade.)
    const covered = concealed ? "opaque" : "glass";
    if (glassHost.current && glassHost.current.dataset.look !== covered) {
      if (covered === "glass") revealGlass();
      glassHost.current.dataset.look = covered;
    }
    const solid = s.solid >= 1 ? "1" : s.solid <= 0 ? "0" : "fade";
    if (el.dataset.solid !== solid) el.dataset.solid = solid;
    if (solid === "fade") el.style.setProperty("--sheet-solid", String(s.solid));
  };
  /**
   * Glass <-> opaque. The fill goes over the glass or off it on the sheet's spring, in time, not with the height: under a held finger too. A list has no such fade going up: its background and cards appear at once, over the
   * fill. Going down they fade with the fill when the sheet is moving on its spring, and go at once, a moment after the fill starts, under a finger.
   */
  const setLook = (look: Live["look"], by: "finger" | "spring", rate = 0) => {
    const s = live.current;
    if (background || s.look === look) return;
    s.look = look;
    fadeAnimation.current = null;
    clearTimeout(fadeTimer.current);
    const fromFill = s.fill;
    const toFill = look === "opaque" ? 1 : 0;
    const fromSolid = s.solid;
    const fadesList = look === "glass" && by === "spring";
    if (look === "opaque") s.solid = 1;
    else if (by === "finger") fadeTimer.current = window.setTimeout(() => {
      s.solid = 0;
      markWrite();
    }, SOLID_AFTER);
    fadeAnimation.current = { toFill, fromFill, fromSolid, fadesList, start: performance.now(), rate };
    markWrite();
  };
  /** At once, with nothing on screen to fade (presenting, a resized window). */
  const snapLook = (look: Live["look"]) => {
    const s = live.current;
    fadeAnimation.current = null;
    clearTimeout(fadeTimer.current);
    s.look = look;
    s.fill = s.solid = !background && look === "opaque" ? 1 : 0;
  };
  /** Under a finger the look follows the top edge: over the middle to large, opaque; below it, glass. */
  const lookAt = (s: Live) => {
    const large = rests.find((r) => r.large);
    const below = [...rests].reverse().find((r) => !r.large);
    if (!large) return "glass";
    if (!below) return "opaque";
    const between = below.y - large.y;
    if (s.look === "glass" && s.y <= large.y + between * FLIP.up) return "opaque";
    if (s.look === "opaque" && s.y >= large.y + between * FLIP.down) return "glass";
    return s.look;
  };
  /** A critically damped spring from here to `to` with the velocity it has (pt/s). */
  const moveTo = (to: number, velocity: number, done?: () => void, delay = 0, entry = false) => {
    cancelMove();
    const s = live.current;
    const A = to - s.y;
    const w = (2 * Math.PI) / SPRING.response;
    // y(t) = to - e^{-wt} (A + B t), B = wA - v keeps the speed it has.
    const B = w * A - velocity;
    moveAnimation.current = { to, A, B, start: performance.now() + delay, done, entry };
    pump();
  };

  const pressTo = (on: boolean) => {
    const s = live.current;
    if (s.look === "opaque" || background) on = false;
    pressAnimation.current = { on, from: s.press, start: performance.now(), spring: on ? PRESS.press : PRESS.release };
    pump();
  };

  /** A finger down or moving: the lean and the light go after it, while it's glass. */
  const fingerAt = (clientX: number, clientY: number) => {
    const s = live.current;
    const rest = rests[s.selected];
    const el = sheet.current;
    if (!el || background || s.look !== "glass") return fingerOff();
    leaner.current ??= createLeaner((value) => {
      // Each write moves what every filter on the sheet reads: 99 -> 50 rAF for a lean of a fraction of a pt. So only once it's off by a device pixel; the exact value when it stops changing.
      const now = lean.current;
      const step = 1 / (window.devicePixelRatio || 1);
      const near = value && now && Math.abs(value.x - now.x) < step && Math.abs(value.y - now.y) < step && Math.abs(value.width - now.width) < step && Math.abs(value.height - now.height) < step;
      clearTimeout(leanRest.current);
      // (Called inside the leaner's own frame: a write queued from here would land a frame late.)
      const exact = () => {
        lean.current = value;
        write.current();
      };
      if (!near && !(value && !now && Math.abs(value.x) < step && Math.abs(value.width) < step && Math.abs(value.height) < step)) exact();
      else leanRest.current = window.setTimeout(exact, LEAN_REST);
    });
    const box = el.getBoundingClientRect();
    leaner.current.to(leanOf(device.lean, rest.width, box.height, clientX - (win?.x ?? 0) - rest.left - rest.width / 2, 0, 0, 0));
    if (light.current && spot.current) {
      if (light.current.dataset.on !== "1") light.current.dataset.on = "1";
      const k = rest.width / box.width;
      const sx = (clientX - box.left) * k;
      const sy = (clientY - box.top) * k;
      // As broad as this, a few pt is under half a level; each move re-reads every filter above it. The exact place when the finger stops.
      const place = () => {
        spotAt.current = { x: sx, y: sy };
        if (spot.current) spot.current.style.transform = `translate(${(sx - LIGHT.reach).toFixed(1)}px, ${(sy - LIGHT.reach).toFixed(1)}px)`;
      };
      clearTimeout(spotRest.current);
      if (Math.hypot(sx - spotAt.current.x, sy - spotAt.current.y) >= LIGHT.step) place();
      else spotRest.current = window.setTimeout(place, LEAN_REST);
    }
  };
  const fingerOff = () => {
    clearTimeout(spotRest.current);
    leaner.current?.release();
    if (light.current) delete light.current.dataset.on;
  };
  useEffect(
    () => () => {
      clearTimeout(leanRest.current);
      clearTimeout(spotRest.current);
      leaner.current?.stop();
    },
    [],
  );

  // The glass: built on presenting, the entry waits for it. A sheet's own tone (sheet/material.ts).
  const material = useMemo(() => sheetMaterial(scheme, glass?.tintAmount), [scheme, glass?.tintAmount]);
  const mounted = phase !== "closed" && !!win;
  const prepareGlass = hasGlass && !!win;
  useEffect(() => {
    if (!prepareGlass) return;
    const [topRequest, bottomRequest] = sheetGlassRequests({ width: glassWidth, tall, radius: top * floatScale, bottomRadius: bottomCorner * floatScale, frostSize: glass?.frostSize, tableSize: glass?.tableSize });
    const releaseTop = acquireMaps(material, topRequest, () => {}, "speculative");
    const releaseBottom = acquireMaps(material, bottomRequest, () => {}, "speculative");
    return () => {
      releaseTop();
      releaseBottom();
    };
  }, [prepareGlass, material, glassWidth, tall, top, bottomCorner, floatScale, glass?.frostSize, glass?.tableSize]);
  useLayoutEffect(() => {
    if (!mounted || !hasGlass || !glassHost.current) return;
    setGlassReady(false);
    const api = createSheetGlass(glassHost.current, { material, width: glassWidth, tall, radius: top * floatScale, bottomRadius: bottomCorner * floatScale, frostSize: glass?.frostSize, tableSize: glass?.tableSize }, () => {
      glassApi.current = api;
      lensSince.current = 0;
      write.current();
      setGlassReady(true);
    });
    return () => {
      glassApi.current = null;
      api.dispose();
    };
  }, [mounted, root, hasGlass, material, glassWidth, tall, top, bottomCorner, floatScale, glass?.frostSize, glass?.tableSize]);

  useLayoutEffect(() => {
    if (phase !== "presenting") return;
    const s = live.current;
    s.selected = order[selectedDetent] ?? 0;
    s.y = gone;
    snapLook(rests[s.selected].large && !background ? "opaque" : "glass");
    s.press = 0;
    s.narrow = 0;
    write.current();
  }, [phase, !!win]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (phase === "presenting") {
      if (!glassReady || !win) return;
      const s = live.current;
      setSettled(s.selected);
      // All the glass inside ready first, or it would show raw (a bit of it may take a while to come: never for long).
      const begun = performance.now();
      let timer = 0;
      const start = () => {
        const unready = sheet.current?.querySelector('.glass-effect[data-ready="false"], .glass-container[data-ready="false"]');
        if (unready && performance.now() - begun < 1500) {
          timer = window.setTimeout(start, 8);
          return;
        }
        moveTo(rests[s.selected].y, 0, () => setPhase("open"), Math.max(0, AFTER.present - (performance.now() - begun)), true);
      };
      start();
      return () => {
        clearTimeout(timer);
        cancelMove();
      };
    }
    if (phase === "dismissing") {
      const v = velocityOut.current;
      velocityOut.current = 0;
      // Going from large, with a glass detent to its name: glass on the way out. Let go of, its list is gone at once; closed, it fades.
      if (rests.some((r) => !r.large)) setLook("glass", lifted.current ? "finger" : "spring", Math.max(0, v / (gone - live.current.y)));
      lifted.current = false;
      dismissedAt.current = -Infinity;
      moveTo(gone, v, () => setPhase("closed"), v ? 0 : AFTER.dismiss);
      return cancelMove;
    }
  }, [phase, glassReady, !!win]); // eslint-disable-line react-hooks/exhaustive-deps

  // A resized window: back at its rest. (Only that: `rests` is a new array whenever the caller passes a new window object.)
  const restsKey = rests.map((r) => `${r.y}:${r.left}:${r.width}:${r.height}`).join();
  useEffect(() => {
    if (phase !== "open") return;
    const s = live.current;
    s.y = rests[Math.min(s.selected, rests.length - 1)].y;
    snapLook(rests[Math.min(s.selected, rests.length - 1)].large && !background ? "opaque" : "glass");
    write.current();
  }, [restsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const scroller = () => sheet.current?.querySelector<HTMLElement>(".nav-page__scroller") ?? null;

  const settleAt = (index: number, velocity: number) => {
    const s = live.current;
    const was = s.selected;
    s.selected = index;
    setSettled(index);
    // Against a stop or held by the rubber the sheet isn't moving, whatever the finger's doing; otherwise the spring keeps the speed it has, up to a little past the detent.
    const to = rests[index].y;
    const way = to - live.current.y;
    const w = (2 * Math.PI) / SPRING.response;
    const room = w * Math.abs(way) + PAST_DETENT * Math.E * w;
    const speed = velocity * way > 0 ? Math.sign(velocity) * Math.min(Math.abs(velocity), room) : 0;
    // What it's going to has the look from the moment it goes, wherever it is on the way.
    setLook(rests[index].large ? "opaque" : "glass", "spring", way ? Math.max(0, speed / way) : 0);
    moveTo(to, speed);
    if (was !== index) onSelectedDetentChange?.(list.findIndex((_, i) => order[i] === index));
  };

  /** Lifted at `velocity` pt/s: where it was going picks the detent, or going. */
  const release = (velocity: number) => {
    const s = live.current;
    s.narrow = 0;
    const projected = s.y + velocity * PROJECTION;
    if (!interactiveDismissDisabled && projected >= (rests[0].y + gone) / 2) {
      velocityOut.current = velocity;
      lifted.current = true;
      dismissedAt.current = performance.now();
      onDismiss?.();
      return;
    }
    let best = 0;
    rests.forEach((r, i) => {
      if (Math.abs(r.y - projected) < Math.abs(rests[best].y - projected)) best = i;
    });
    settleAt(best, velocity);
  };

  type Drag = { id: number; startX: number; startY: number; offset: number; mode: "none" | "sheet" | "scroll"; samples: { t: number; y: number }[]; scrollStart: number; bar: boolean; grabber: boolean; scroller: HTMLElement | null };
  const drag = useRef<Drag | null>(null);
  const scrimDown = useRef(false);

  /** The finger's y to the top edge: 1:1 between the detents, a rubber band past the ends. */
  const follow = (fingerY: number, d: Drag) => {
    const s = live.current;
    const wanted = fingerY - d.offset;
    const topMost = rests[rests.length - 1];
    const lowest = rests[0];
    s.narrow = 0;
    if (wanted < topMost.y) {
      if (topMost.large) {
        s.y = topMost.y;
        // Up against the top, what's left of the drag scrolls the content, in the same touch.
        const inner = d.scroller;
        if (inner && !d.bar) inner.scrollTop = d.scrollStart + topMost.y - wanted;
      } else {
        const pull = topMost.y - wanted;
        s.y = topMost.y - rubber(pull, RUBBER.up);
        s.narrow = pull * NARROW.up;
      }
    } else if (wanted > lowest.y && interactiveDismissDisabled) {
      const pull = wanted - lowest.y;
      s.y = lowest.y + rubber(pull, RUBBER.down);
      s.narrow = pull * NARROW.down;
    } else s.y = wanted;
    // Past most of the way up, large is the selected one until it's let go.
    const large = rests.findIndex((r) => r.large);
    if (large > 0 && s.selected !== large) {
      const below = rests[large - 1];
      if ((below.y - s.y) / (below.y - rests[large].y) >= SELECT_LARGE_AT) s.selected = large;
    }
    const was = s.look;
    setLook(lookAt(s), "finger");
    if (was !== s.look && s.look === "opaque") pressTo(false);
    write.current();
  };

  const handlers = {
    onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
      if (event.button !== 0 || (phase !== "open" && phase !== "presenting") || !sheet.current?.contains(event.target as Node)) return;
      touched();
      cancelMove();
      const target = event.target as Element;
      const s = live.current;
      const inner = scroller();
      gesturePage.current = sheet.current?.querySelector<HTMLElement>(".nav-page") ?? null;
      drag.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, offset: event.clientY - (win?.y ?? 0) - s.y, mode: "none", samples: [{ t: clock(), y: event.clientY }], scrollStart: inner?.scrollTop ?? 0, scroller: inner, bar: event.clientY - (win?.y ?? 0) - s.y < device.bar.bottom, grabber: target.closest(".sheet-grab") !== null };
      pressTo(true);
      fingerAt(event.clientX, event.clientY);
      // On the window: the finger is soon off the sheet, which a capture this early would take a button's click from.
      const stop = () => {
        window.removeEventListener("pointermove", onMove, true);
        window.removeEventListener("pointerup", onUp, true);
        window.removeEventListener("pointercancel", onCancel, true);
      };
      const onMove = (e: PointerEvent) => moved(e);
      const onUp = (e: PointerEvent) => {
        stop();
        up(e);
      };
      const onCancel = (e: PointerEvent) => {
        stop();
        cancelled(e);
      };
      window.addEventListener("pointermove", onMove, true);
      window.addEventListener("pointerup", onUp, true);
      window.addEventListener("pointercancel", onCancel, true);
    },
  };
  const moved = (event: PointerEvent) => {
      const d = drag.current;
      if (!d || d.id !== event.pointerId) return;
      const dy = event.clientY - d.startY;
      const dx = event.clientX - d.startX;
      d.samples.push({ t: clock(), y: event.clientY });
      if (d.samples.length > 12) d.samples.shift();
      if (d.mode !== "scroll") fingerAt(event.clientX, event.clientY);
      if (d.mode === "none") {
        if (Math.abs(dy) < GATE || Math.abs(dx) > Math.abs(dy) * 2) return;
        const s = live.current;
        const inner = d.scroller;
        const atTop = !inner || inner.scrollTop <= 0;
        const canGrow = s.selected !== rests.length - 1;
        const resizes = contentInteraction !== "scrolls";
        d.mode = !d.bar && inner && !(canGrow && resizes && dy < 0) && !(atTop && dy > 0) ? "scroll" : "sheet";
        // (A synthetic pointer has nothing to capture.)
        try {
          sheet.current?.setPointerCapture(event.pointerId);
        } catch {}
        if (d.mode === "scroll") {
          pressTo(false);
          fingerOff();
        }
      }
      if (d.mode === "sheet") follow(event.clientY - (win?.y ?? 0), d);
      else if (d.mode === "scroll") {
        const inner = d.scroller;
        if (inner) inner.scrollTop = d.scrollStart - dy;
      }
  };
  const up = (event: PointerEvent) => {
      const d = drag.current;
      if (!d || d.id !== event.pointerId) return;
      drag.current = null;
      pressTo(false);
      fingerOff();
      const now = clock();
      const recent = d.samples.filter((p) => now - p.t < 100);
      const a = recent[0] ?? d.samples[0];
      const b = recent[recent.length - 1] ?? a;
      const velocity = b.t > a.t ? ((b.y - a.y) / (b.t - a.t)) * 1000 : 0;
      if (d.mode === "sheet") {
        const inner = d.scroller;
        release(velocity);
        // (Handed over to the list on the way: it runs on.)
        if (inner && inner.scrollTop > d.scrollStart + 1 && velocity < 0) glide(velocity);
      } else if (d.mode === "scroll") glide(velocity);
      // A tap on the grabber: the next detent, round.
      else if (d.grabber) settleAt((live.current.selected + 1) % rests.length, 0);
      gesturePage.current = null;
  };
  const cancelled = (event: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    pressTo(false);
    fingerOff();
    if (d.mode === "sheet") release(0);
    gesturePage.current = null;
  };

  /** A scroll let go: UIScrollView's deceleration (.998 per ms). */
  const glide = (velocity: number) => {
    const inner = scroller();
    if (!inner || Math.abs(velocity) < 30) return;
    cancelMove();
    let v = -velocity / 1000;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      inner.scrollTop += v * dt;
      v *= Math.pow(0.998, dt);
      if (Math.abs(v) > 0.02 && inner.scrollTop > 0 && inner.scrollTop < inner.scrollHeight - inner.clientHeight) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  // A wheel: the list scrolls; with nothing to scroll that way, the wheel pulls the sheet like a finger, let go when it stops.
  const wheel = useRef<{ total: number; timer: number; d: Drag; last: number; velocity: number } | null>(null);
  useEffect(() => {
    const el = sheet.current;
    if (!el || phase !== "open") return;
    const onWheel = (event: WheelEvent) => {
      const s = live.current;
      const current = wheel.current;
      const inner = current?.d.scroller ?? scroller();
      const atTop = !inner || inner.scrollTop <= 0;
      const canGrow = s.selected !== rests.length - 1;
      if (!current && !(contentInteraction !== "scrolls" && canGrow && event.deltaY > 0) && !(atTop && event.deltaY < 0)) return;
      event.preventDefault();
      const now = performance.now();
      if (!current) gesturePage.current = sheet.current?.querySelector<HTMLElement>(".nav-page") ?? null;
      const w = current ?? { total: 0, timer: 0, d: { id: -1, startX: 0, startY: 0, offset: -s.y, mode: "sheet" as const, samples: [], scrollStart: 0, bar: false, grabber: false, scroller: inner }, last: now, velocity: 0 };
      wheel.current = w;
      cancelMove();
      w.total -= event.deltaY;
      w.velocity = (-event.deltaY / Math.max(1, now - w.last)) * 1000;
      w.last = now;
      follow(w.total, w.d);
      clearTimeout(w.timer);
      w.timer = window.setTimeout(() => {
        wheel.current = null;
        release(Math.max(-1200, Math.min(1200, w.velocity)) * 0.4);
        gesturePage.current = null;
      }, 140);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [phase, rests, contentInteraction]); // eslint-disable-line react-hooks/exhaustive-deps

  // A field focused at a smaller detent: up to large, the keyboard over its bottom (as on the sim; web/ui/input pads the content by what it covers).
  useEffect(() => {
    const el = sheet.current;
    if (!el || phase !== "open") return;
    const focused = (event: FocusEvent) => {
      const large = rests.findIndex((r) => r.large);
      if (large >= 0 && large !== live.current.selected && (event.target as Element).matches?.("input, textarea")) settleAt(large, 0);
    };
    el.addEventListener("focusin", focused);
    return () => el.removeEventListener("focusin", focused);
  }, [phase, rests]); // eslint-disable-line react-hooks/exhaustive-deps

  useModalFocus(sheet, phase === "open" || phase === "presenting", () => {
    if (!interactiveDismissDisabled) onDismiss?.();
  });

  // Selection from outside.
  useEffect(() => {
    const index = order[selectedDetent] ?? 0;
    if (phase === "open" && index !== live.current.selected) settleAt(index, 0);
  }, [selectedDetent]); // eslint-disable-line react-hooks/exhaustive-deps

  useTintDimming(phase === "presenting" || phase === "open");
  const metrics = useMemo(() => barMetrics(device, rests[Math.min(settled, rests.length - 1)].y), [device, rests, settled]);
  if (!win || phase === "closed") return null;
  const showGrabber = dragIndicator === "visible" || (dragIndicator === "automatic" && list.length > 1);
  const colors = SHEET_COLORS[scheme];
  const host = root ?? document.body;
  const rest = rests[0];
  const opaque = background ?? colors.background;
  const layerStyle: CSSProperties = root ? { position: "absolute", left: 0, top: 0, width: win.width, height: win.height } : { left: win.x, top: win.y, width: win.width, height: win.height };
  return createPortal(
    <div className="pres-layer" data-kind="sheet" data-phase={phase} style={{ ...layerStyle, ["--pres-alpha" as string]: 1, ["--glass-alpha" as string]: 1 }}>
      <style>{`.sheet:not([data-solid="1"]) .list-rows { backdrop-filter: ${offsetFilter(colors.fill)}; }
.sheet[data-solid="1"] .list { --list-page: ${colors.page} !important; --list-row: ${colors.card} !important; }
.sheet[data-solid="1"] .nav-page { --nav-background: ${colors.page} !important; }
.sheet[data-solid="fade"] .list { --list-page: color-mix(in srgb, ${colors.page} calc(var(--sheet-solid) * 100%), transparent) !important; --list-row: color-mix(in srgb, ${colors.card} calc(var(--sheet-solid) * 100%), transparent) !important; }
.sheet[data-solid="fade"] .nav-page { --nav-background: color-mix(in srgb, ${colors.page} calc(var(--sheet-solid) * 100%), transparent) !important; }`}</style>
      <div ref={dimEl} className="sheet-dim" />
      <div
        className="sheet-scrim"
        onPointerDown={(event) => {
          touched();
          scrimDown.current = true;
          (event.target as Element).setPointerCapture?.(event.pointerId);
        }}
        onPointerUp={() => {
          // (Only a touch that began out here: a drag of the sheet can lift over it.)
          if (scrimDown.current && !interactiveDismissDisabled) onDismiss?.();
          scrimDown.current = false;
        }}
      />
      <div ref={glassHost} className="sheet-glass" style={{ width: glassWidth }} />
      <div ref={sheet} className="sheet" role="dialog" aria-modal="true" aria-label={ariaLabel} tabIndex={-1} style={{ width: rest.width, ["--sheet-list-top" as string]: device.bar.column ? "0px" : "35px" }} {...handlers}>
        <div ref={fillEl} className="sheet-opaque" style={{ background: opaque, borderRadius: `${top}px ${top}px ${device.largeBottom ? bottomCorner : 0}px ${device.largeBottom ? bottomCorner : 0}px`, boxShadow: device.form ? "0 8px 48px rgba(0, 0, 0, 0.18)" : undefined }} />
        {hasGlass ? (
          <div ref={light} className="sheet-light" aria-hidden="true" style={{ borderRadius: `${top}px ${top}px ${bottomCorner}px ${bottomCorner}px`, background: `rgba(255, 255, 255, ${LIGHT.floor})`, transition: `opacity ${LIGHT.out}ms ease-out ${LIGHT.hold}ms`, ["--sheet-light-in" as string]: `${LIGHT.in}ms` }}>
            <div ref={spot} style={{ position: "absolute", left: 0, top: 0, width: 2 * LIGHT.reach, height: 2 * LIGHT.reach, background: LIGHT_SPOT }} />
          </div>
        ) : null}
        <div ref={clip} className="sheet-clip" style={{ borderRadius: `${top}px ${top}px ${bottomCorner}px ${bottomCorner}px` }}>
          <div className="sheet-content" style={{ height: rests[rests.length - 1].height }}>
            <StackContext.Provider value={stack}>
              <SheetContext.Provider value={metrics}>{children}</SheetContext.Provider>
            </StackContext.Provider>
          </div>
        </div>
        <div ref={dimCover} className="sheet-cover-dim" style={{ borderRadius: `${top}px ${top}px 0 0` }} />
        {showGrabber ? (
          <>
            <div ref={grabberEl} className="sheet-grabber" style={{ left: (rest.width - GRABBER.width) / 2, top: GRABBER.top, width: GRABBER.width, height: GRABBER.height, backdropFilter: offsetFilter(colors.grabber), WebkitBackdropFilter: offsetFilter(colors.grabber) }} />
            <div className="sheet-grab" style={{ position: "absolute", left: (rest.width - 120) / 2, top: 0, width: 120, height: 20 }} />
          </>
        ) : null}
      </div>
    </div>,
    host,
  );
}

/**
 * SwiftUI's `.fullScreenCover`: the whole window, opaque, no drag. It comes and goes on the sheet's spring (Escape dismisses, as a hardware keyboard's does nothing on iOS unless the app asks: kept here for the web).
 */
export function FullScreenCover({ isPresented, onDismiss, background, children, "aria-label": ariaLabel = "Cover" }: { isPresented: boolean; onDismiss?: () => void; background?: string; children?: ReactNode; "aria-label"?: string }) {
  const { scheme } = useGlassSettings();
  const { window: win, root } = usePresentationEnvironment();
  const box = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("closed");
  const [seen, setSeen] = useState(false);
  if (seen !== isPresented) {
    setSeen(isPresented);
    if (isPresented) setPhase("presenting");
    else if (phase === "open" || phase === "presenting") setPhase("dismissing");
  }
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !win) return;
    if (phase !== "presenting" && phase !== "dismissing") return;
    const start = performance.now() + (phase === "presenting" ? AFTER.present : AFTER.dismiss);
    let handle = 0;
    const tick = (now: number) => {
      const t = Math.max(0, now - start);
      const p = springProgress(t, SPRING.response, SPRING.damping);
      el.style.transform = `translate3d(0, ${(phase === "presenting" ? 1 - p : p) * win.height}px, 0)`;
      if (springSettled(t, SPRING.response, SPRING.damping, 0.0004)) {
        el.style.transform = phase === "presenting" ? "" : `translate3d(0, ${win.height}px, 0)`;
        setPhase(phase === "presenting" ? "open" : "closed");
        return;
      }
      handle = requestAnimationFrame(tick);
    };
    el.style.transform = phase === "presenting" ? `translate3d(0, ${win.height}px, 0)` : "";
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [phase, !!win]); // eslint-disable-line react-hooks/exhaustive-deps
  useModalFocus(box, phase === "open" || phase === "presenting", () => onDismiss?.());
  const metrics = useMemo(() => ({ ...NAV_PHONE, tintLayer: true }), []);
  if (!win || phase === "closed") return null;
  const host = root ?? document.body;
  const layerStyle: CSSProperties = root ? { position: "absolute", left: 0, top: 0, width: win.width, height: win.height } : { left: win.x, top: win.y, width: win.width, height: win.height };
  return createPortal(
    <div className="pres-layer" data-kind="cover" data-phase={phase} style={{ ...layerStyle, ["--pres-alpha" as string]: 1, ["--glass-alpha" as string]: 1 }}>
      <div ref={box} className="sheet" data-look="opaque" data-solid="1" role="dialog" aria-modal="true" aria-label={ariaLabel} tabIndex={-1} style={{ width: win.width, height: win.height, background: background ?? (scheme === "dark" ? "#000" : "#fff") }}>
        <div className="sheet-content" style={{ height: win.height }}>
          <SheetContext.Provider value={metrics}>{children}</SheetContext.Provider>
        </div>
      </div>
    </div>,
    host,
  );
}
