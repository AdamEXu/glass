"use client";

import { type CSSProperties, createContext, type ReactElement, type ReactNode, type RefObject, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { filterSpace, P3_TO_SRGB, SRGB_TO_P3 } from "../engine/colorSpace";
import { createLeaner, type Lean, leanOf } from "../engine/lean";
import { springProgress, springSettled } from "../engine/spring";
import { touched } from "../engine/warmup";
import { fallbackStyle } from "../internal/fallback";
import { globalId } from "../internal/ids";
import { useReducedMotion } from "../internal/media";
import { useOpenState, useTrigger } from "../internal/open-state";
import { useGlassRender, useGlassSettings } from "../internal/settings";
import { now } from "../internal/testing";
import { useTintDimming } from "../internal/tint-dim";
import { DEFAULT_TINT_AMOUNT } from "../material";
import { type NavigationHost, NavigationHostContext } from "../navigation/host";
import { type Metrics, PHONE as NAV_PHONE } from "../navigation/metrics";
import { useModalFocus, usePresentationEnvironment } from "../presentation/layer";
import { createSheetGlass } from "./glass";
import { sheetMaterial } from "./material";
import { AFTER, type Detent, deviceFor, DIM, FLIP, GATE, GONE, GRABBER, LIGHT, NARROW, PAST_DETENT, PRESS, PROJECTION, type Rest, restOf, rubber, RUBBER, SELECT_LARGE_AT, SHEET_COLORS, type SheetDevice, sizedRest, type Sizing, SOLID_AFTER, SPRING, STACK } from "./metrics";

export type SheetDetent = Detent;
export type SheetSizing = Sizing;

/** The light under a finger as CSS: the spot is a fixed image, only moved. */
const lightAlpha = (r: number) => LIGHT.peak * Math.exp(-(r * r) / (2 * LIGHT.sigma * LIGHT.sigma));
const LIGHT_SPOT = `radial-gradient(circle closest-side, ${[0, 30, 60, 90, 120, 150, 180, 220, 280].map((r) => `rgba(255, 255, 255, ${(r === LIGHT.reach ? 0 : lightAlpha(r)).toFixed(4)}) ${((r / LIGHT.reach) * 100).toFixed(1)}%`).join(", ")})`;

/** What's held back goes out this long after the last change (ms). */
const LEAN_REST = 90;

/** The bar of a navigation stack in a sheet: at the sheet's top, its tints in a filter of their own as the sheet moves. */
function barMetrics(device: SheetDevice): Metrics {
  const { top, side, item, bottom } = device.bar;
  return { ...NAV_PHONE, safeTop: top, side, leadingStart: side, largeSide: side, itemHeight: item, barHeight: bottom - top, pageCorner: 0, tintLayer: true, column: null };
}

/** The sheet this one is presented from. */
const StackContext = createContext<{ cover: (on: boolean) => void; look: () => "glass" | "opaque" } | null>(null);

export type SheetProps = {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** An element that opens it when clicked. */
  trigger?: ReactElement;
  /** Heights it rests at. Default: large. */
  detents?: SheetDetent[];
  /** An index in `detents`: the one it rests at, controlled. */
  selectedDetent?: number;
  defaultSelectedDetent?: number;
  onSelectedDetentChange?: (index: number) => void;
  /** The grabber at its top: `automatic` shows it with more than one detent. */
  dragIndicator?: "automatic" | "visible" | "hidden";
  cornerRadius?: number;
  /** A colour instead of the glass and the opaque look. */
  background?: string;
  /** False: a drag or a tap outside can't dismiss it (Escape neither). */
  dismissible?: boolean;
  /** `resizes` (the default): a drag in the content resizes the sheet until its largest detent, then scrolls. `scrolls`: it scrolls. */
  contentInteraction?: "resizes" | "scrolls";
  /** On an iPad-sized window, with no detents: a centered form, a page, or a form this tall. */
  sizing?: SheetSizing;
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  children?: ReactNode;
};

const SVG = "http://www.w3.org/2000/svg";

/** A backdrop filter adding `offset` to what's under it, in sRGB (iOS's vibrant fills). One per offset, made once. */
function offsetFilter(offset: number | [number, number, number]) {
  const [r, g, b] = typeof offset === "number" ? [offset, offset, offset] : offset;
  const id = globalId(`glass-sheet-offset-${[r, g, b].join("_").replace(/[^0-9_]/g, "m")}-${filterSpace()}`);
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

/** The grabber where backdrop filters can't run: its offset over the glass's tone as a plain colour. */
const PLAIN_GRABBER = { light: "rgba(0, 0, 0, 0.24)", dark: "rgba(255, 255, 255, 0.3)" };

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
  /** Opaque content's backgrounds, 0..1 (a list's page and cards, with lists). */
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
 * A sheet: a touch drives it directly, every style written per frame, so it follows every frame. Below `large` it's glass and,
 * on a phone, floats, laid out at the window's width and scaled; `large` is opaque and fills the width. A sheet opened from
 * a sheet stacks over it.
 */
export function Sheet({
  open,
  defaultOpen,
  onOpenChange,
  trigger,
  detents,
  selectedDetent,
  defaultSelectedDetent = 0,
  onSelectedDetentChange,
  dragIndicator = "automatic",
  cornerRadius,
  background,
  dismissible = true,
  contentInteraction = "resizes",
  sizing = "automatic",
  children,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": labelledBy,
}: SheetProps) {
  const { scheme } = useGlassSettings();
  const render = useGlassRender();
  const still = useReducedMotion();
  const stillRef = useRef(still);
  stillRef.current = still;
  const { idiom, window: win } = usePresentationEnvironment();
  const [isPresented, setOpen] = useOpenState(open, defaultOpen, onOpenChange);
  const ownId = useId();
  const sheetId = id ?? ownId;
  const { node: triggerNode } = useTrigger(trigger, { open: isPresented, onOpen: () => setOpen(true), popup: "dialog", controls: sheetId });
  const dismiss = () => setOpen(false);
  const [ownDetent, setOwnDetent] = useState(defaultSelectedDetent);
  const chosenDetent = selectedDetent ?? ownDetent;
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
  const colors = SHEET_COLORS[scheme];
  // No glass to draw: one colour throughout, the caller's or the opaque look's.
  const flat = background ?? (render === "glass" || render === "frost" || render === "pending" ? undefined : colors.background);
  const frosted = render === "frost" && !flat;
  const hasGlass = render === "glass" && !flat && rests.some((r) => !r.large);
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
  const contentEl = useRef<HTMLDivElement>(null);
  const stacks = useRef(new Set<() => HTMLElement | null>());
  const navHost = useMemo<NavigationHost>(
    () => ({
      metrics: barMetrics(device),
      register: (scroller) => {
        stacks.current.add(scroller);
        return () => void stacks.current.delete(scroller);
      },
    }),
    [device],
  );
  const dimEl = useRef<HTMLDivElement>(null);
  const glassApi = useRef<ReturnType<typeof createSheetGlass> | null>(null);
  const live = useRef<Live>({ y: device.height + GONE, selected: order[chosenDetent] ?? 0, press: 0, narrow: 0, look: "glass", fill: 0, solid: 0 });
  const frame = useRef(0);
  const pressFrame = useRef(0);
  const lean = useRef<Lean | null>(null);
  const leaner = useRef<ReturnType<typeof createLeaner> | null>(null);
  const light = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const spotAt = useRef({ x: -1e4, y: -1e4 });
  const spotRest = useRef(0);
  const leanRest = useRef(0);
  const velocityOut = useRef(0);
  const lifted = useRef(false);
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
      glassApi.current?.place(left, y, rest.width * total + leanW, height * total + leanH);
      if (el.dataset.look !== s.look) el.dataset.look = s.look;
      paintFill();
      if (dimEl.current) dimEl.current.style.opacity = String(DIM[scheme] * Math.min(1, Math.max(0, (gone - s.y) / (gone - low.y))) * (1 - opaqueCover) * (parent ? 0 : 1));
      if (dimCover.current) dimCover.current.style.opacity = String(STACK.dim * opaqueCover);
      if (grabberEl.current) grabberEl.current.style.visibility = opaqueCover > 0.5 ? "hidden" : "visible";
      // Glass under another sheet: gone, it takes its place.
      const hidden = s.look === "glass" && c > 0.02 ? "hidden" : "";
      if (clip.current && clip.current.style.visibility !== hidden) clip.current.style.visibility = hidden;
      if (glassHost.current && glassHost.current.style.visibility !== hidden) glassHost.current.style.visibility = hidden;
      if (frostEl.current && frostEl.current.style.visibility !== hidden) frostEl.current.style.visibility = hidden;
    };
  });

  // A sheet over this one.
  const covered = useRef(0);
  const coverFrame = useRef(0);
  const dimCover = useRef<HTMLDivElement>(null);
  const grabberEl = useRef<HTMLDivElement>(null);
  const frostEl = useRef<HTMLDivElement>(null);
  const coverTo = (on: boolean) => {
    cancelAnimationFrame(coverFrame.current);
    const from = covered.current;
    const start = now();
    const tick = () => {
      const t = now() - start;
      const done = stillRef.current || springSettled(t, SPRING.response, SPRING.damping, 0.001);
      covered.current = done ? (on ? 1 : 0) : from + ((on ? 1 : 0) - from) * springProgress(t, SPRING.response, SPRING.damping);
      write.current();
      if (!done) coverFrame.current = requestAnimationFrame(tick);
    };
    coverFrame.current = requestAnimationFrame(tick);
  };
  const stack = useMemo(() => ({ cover: (on: boolean) => coverTo(on), look: () => live.current.look }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const showing = phase !== "closed" && phase !== "dismissing";
  useLayoutEffect(() => {
    if (!parent) return;
    // What it opens over, read once as it opens.
    if (showing) setOverOpaque(parent.look() === "opaque");
    parent.cover(showing);
  }, [showing]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancelMove = () => cancelAnimationFrame(frame.current);
  const fillEl = useRef<HTMLDivElement>(null);
  const fadeFrame = useRef(0);
  const fadeTimer = useRef(0);
  /** Only opacity on the fill itself, never above glass (a backdrop root makes a filter read nothing). The glass stays on under it until it's fully covered. */
  const paintFill = () => {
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
    // A navigation stack's page covers it all from the first frame its background is solid: nothing of the glass shows, so it needn't draw through the fill's fade.
    const coveredBy = s.fill >= 1 || (s.solid >= 1 && stacks.current.size) ? "opaque" : "glass";
    if (glassHost.current && glassHost.current.dataset.look !== coveredBy) glassHost.current.dataset.look = coveredBy;
    const solid = s.solid >= 1 ? "1" : s.solid <= 0 ? "0" : "fade";
    if (el.dataset.solid !== solid) el.dataset.solid = solid;
    if (solid === "fade") el.style.setProperty("--glass-sheet-solid", String(s.solid));
  };
  /**
   * Glass <-> opaque. The fill goes over the glass or off it on the sheet's spring, in time, not with the height: under a held
   * finger too. Opaque content's backgrounds appear at once going up; going down they fade with the fill on a spring, and go
   * at once, a moment after the fill starts, under a finger.
   */
  const setLook = (look: Live["look"], by: "finger" | "spring", rate = 0) => {
    const s = live.current;
    if (flat || s.look === look) return;
    s.look = look;
    cancelAnimationFrame(fadeFrame.current);
    clearTimeout(fadeTimer.current);
    const fromFill = s.fill;
    const toFill = look === "opaque" ? 1 : 0;
    const fromSolid = s.solid;
    const fadesList = look === "glass" && by === "spring";
    if (look === "opaque") s.solid = 1;
    else if (by === "finger")
      fadeTimer.current = window.setTimeout(() => {
        s.solid = 0;
        paintFill();
      }, SOLID_AFTER);
    const start = now();
    const w = (2 * Math.PI) / SPRING.response;
    const tick = () => {
      const t = Math.max(0, now() - start);
      // Critically damped, with the sheet's own speed: `rate` is that as a share of the way, per s.
      const p = Math.min(1, 1 - Math.exp((-w * t) / 1000) * (1 + ((w - rate) * t) / 1000));
      const done = stillRef.current || springSettled(t, SPRING.response, SPRING.damping, 0.002);
      s.fill = done ? toFill : fromFill + (toFill - fromFill) * p;
      if (fadesList) s.solid = done ? 0 : fromSolid * (1 - p);
      paintFill();
      if (!done) fadeFrame.current = requestAnimationFrame(tick);
    };
    paintFill();
    fadeFrame.current = requestAnimationFrame(tick);
  };
  /** At once, with nothing on screen to fade (presenting, a resized window). */
  const snapLook = (look: Live["look"]) => {
    const s = live.current;
    cancelAnimationFrame(fadeFrame.current);
    clearTimeout(fadeTimer.current);
    s.look = flat ? "glass" : look;
    s.fill = flat ? 1 : look === "opaque" ? 1 : 0;
    s.solid = !flat && look === "opaque" ? 1 : 0;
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
  const moveTo = (to: number, velocity: number, done?: () => void, delay = 0) => {
    cancelMove();
    const s = live.current;
    if (stillRef.current) {
      s.y = to;
      write.current();
      done?.();
      return;
    }
    const A = to - s.y;
    const w = (2 * Math.PI) / SPRING.response;
    // y(t) = to - e^{-wt} (A + B t), B = wA - v keeps the speed it has.
    const B = w * A - velocity;
    const start = now() + delay;
    const tick = () => {
      const t = Math.max(0, (now() - start) / 1000);
      s.y = to - Math.exp(-w * t) * (A + B * t);
      write.current();
      if (springSettled(t * 1000, SPRING.response, SPRING.damping, 0.0004)) {
        s.y = to;
        write.current();
        done?.();
        return;
      }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  const pressTo = (on: boolean) => {
    cancelAnimationFrame(pressFrame.current);
    const s = live.current;
    if (s.look === "opaque" || flat || stillRef.current) on = false;
    const from = s.press;
    if (!on && !from) return;
    const spring = on ? PRESS.press : PRESS.release;
    const start = now();
    const tick = () => {
      const t = now() - start;
      s.press = from + ((on ? 1 : 0) - from) * springProgress(t, spring.response, spring.damping);
      write.current();
      if (springSettled(t, spring.response, spring.damping, 0.002)) {
        s.press = on ? 1 : 0;
        write.current();
        return;
      }
      pressFrame.current = requestAnimationFrame(tick);
    };
    pressFrame.current = requestAnimationFrame(tick);
  };

  /** A finger down or moving: the lean and the light go after it, while it's glass. */
  const fingerAt = (clientX: number, clientY: number) => {
    const s = live.current;
    const rest = rests[s.selected];
    const el = sheet.current;
    if (!el || flat || s.look !== "glass" || stillRef.current) return fingerOff();
    leaner.current ??= createLeaner((value) => {
      // Each write moves what every filter on the sheet reads: rAF halves for a lean of a fraction of a pt. So only once it's off by a device pixel; the exact value when it stops changing.
      const current = lean.current;
      const step = 1 / (window.devicePixelRatio || 1);
      const near = value && current && Math.abs(value.x - current.x) < step && Math.abs(value.y - current.y) < step && Math.abs(value.width - current.width) < step && Math.abs(value.height - current.height) < step;
      clearTimeout(leanRest.current);
      const exact = () => {
        lean.current = value;
        write.current();
      };
      if (!near && !(value && !current && Math.abs(value.x) < step && Math.abs(value.width) < step && Math.abs(value.height) < step)) exact();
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
      const placeSpot = () => {
        spotAt.current = { x: sx, y: sy };
        if (spot.current) spot.current.style.transform = `translate(${(sx - LIGHT.reach).toFixed(1)}px, ${(sy - LIGHT.reach).toFixed(1)}px)`;
      };
      clearTimeout(spotRest.current);
      if (Math.hypot(sx - spotAt.current.x, sy - spotAt.current.y) >= LIGHT.step) placeSpot();
      else spotRest.current = window.setTimeout(placeSpot, LEAN_REST);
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
      clearTimeout(fadeTimer.current);
      cancelAnimationFrame(fadeFrame.current);
      cancelAnimationFrame(pressFrame.current);
      cancelAnimationFrame(coverFrame.current);
      leaner.current?.stop();
    },
    [],
  );

  // The glass: built on presenting, the entry waits for it. A sheet's own tone (sheet/material.ts).
  const material = useMemo(() => sheetMaterial(scheme), [scheme]);
  const mounted = phase !== "closed" && !!win;
  useScrollsWhenOverflowing(contentEl, mounted);
  useLayoutEffect(() => {
    if (!mounted || !hasGlass || !glassHost.current) {
      setGlassReady(true);
      return;
    }
    setGlassReady(false);
    const api = createSheetGlass(glassHost.current, { material, width: glassWidth, tall, radius: top * floatScale, bottomRadius: bottomCorner * floatScale }, () => {
      glassApi.current = api;
      write.current();
      setGlassReady(true);
    });
    return () => {
      glassApi.current = null;
      api.dispose();
    };
  }, [mounted, hasGlass, material, glassWidth, tall, top, bottomCorner, floatScale]);

  useLayoutEffect(() => {
    if (phase !== "presenting") return;
    const s = live.current;
    s.selected = order[chosenDetent] ?? 0;
    s.y = gone;
    snapLook(rests[s.selected].large ? "opaque" : "glass");
    s.press = 0;
    s.narrow = 0;
    write.current();
  }, [phase, !!win]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (phase === "presenting") {
      if (!glassReady || !win) return;
      const s = live.current;
      // All the glass inside ready first, or it would show raw (a bit of it may take a while to come: never for long).
      const begun = now();
      let timer = 0;
      const start = () => {
        const unready = sheet.current?.querySelector('.glass-effect[data-ready="false"], .glass-container[data-ready="false"]');
        if (unready && now() - begun < 1500) {
          timer = window.setTimeout(start, 8);
          return;
        }
        moveTo(rests[s.selected].y, 0, () => setPhase("open"), Math.max(0, AFTER.present - (now() - begun)));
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
      moveTo(gone, v, () => setPhase("closed"), v ? 0 : AFTER.dismiss);
      return cancelMove;
    }
  }, [phase, glassReady, !!win]); // eslint-disable-line react-hooks/exhaustive-deps

  // A resized window: back at its rest. (Only that: `rests` is a new array whenever the window changes.)
  const restsKey = rests.map((r) => `${r.y}:${r.left}:${r.width}:${r.height}`).join();
  useEffect(() => {
    if (phase !== "open") return;
    const s = live.current;
    s.y = rests[Math.min(s.selected, rests.length - 1)].y;
    snapLook(rests[Math.min(s.selected, rests.length - 1)].large ? "opaque" : "glass");
    write.current();
  }, [restsKey, flat]); // eslint-disable-line react-hooks/exhaustive-deps

  /** What a drag in the content scrolls: an element inside marked `data-sheet-scroll`, else the content itself when it overflows. */
  const scroller = () => {
    for (const page of stacks.current) {
      const el = page();
      if (el) return el;
    }
    const marked = contentEl.current?.querySelector<HTMLElement>("[data-sheet-scroll]");
    if (marked) return marked;
    const el = contentEl.current;
    return el && el.scrollHeight > el.clientHeight + 1 ? el : null;
  };

  const settleAt = (index: number, velocity: number) => {
    const s = live.current;
    const was = s.selected;
    s.selected = index;
    // Against a stop or held by the rubber the sheet isn't moving, whatever the finger's doing; otherwise the spring keeps the speed it has, up to a little past the detent.
    const to = rests[index].y;
    const way = to - live.current.y;
    const w = (2 * Math.PI) / SPRING.response;
    const room = w * Math.abs(way) + PAST_DETENT * Math.E * w;
    const speed = velocity * way > 0 ? Math.sign(velocity) * Math.min(Math.abs(velocity), room) : 0;
    // What it's going to has the look from the moment it goes, wherever it is on the way.
    setLook(rests[index].large ? "opaque" : "glass", "spring", way ? Math.max(0, speed / way) : 0);
    moveTo(to, speed);
    if (was !== index) {
      const chosen = list.findIndex((_, i) => order[i] === index);
      if (selectedDetent === undefined) setOwnDetent(chosen);
      onSelectedDetentChange?.(chosen);
    }
  };

  /** Lifted at `velocity` pt/s: where it was going picks the detent, or going. */
  const release = (velocity: number) => {
    const s = live.current;
    s.narrow = 0;
    const projected = s.y + velocity * PROJECTION;
    if (dismissible && projected >= (rests[0].y + gone) / 2) {
      velocityOut.current = velocity;
      lifted.current = true;
      dismiss();
      return;
    }
    let best = 0;
    rests.forEach((r, i) => {
      if (Math.abs(r.y - projected) < Math.abs(rests[best].y - projected)) best = i;
    });
    settleAt(best, velocity);
  };

  type Drag = { id: number; startX: number; startY: number; offset: number; mode: "none" | "sheet" | "scroll"; samples: { t: number; y: number }[]; scrollStart: number; bar: boolean; grabber: boolean };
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
        const inner = scroller();
        if (inner && !d.bar) inner.scrollTop = d.scrollStart + topMost.y - wanted;
      } else {
        const pull = topMost.y - wanted;
        s.y = topMost.y - rubber(pull, RUBBER.up);
        s.narrow = pull * NARROW.up;
      }
    } else if (wanted > lowest.y && !dismissible) {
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

  const moved = (event: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const dy = event.clientY - d.startY;
    const dx = event.clientX - d.startX;
    d.samples.push({ t: now(), y: event.clientY });
    if (d.samples.length > 12) d.samples.shift();
    if (d.mode !== "scroll") fingerAt(event.clientX, event.clientY);
    if (d.mode === "none") {
      if (Math.abs(dy) < GATE || Math.abs(dx) > Math.abs(dy) * 2) return;
      const s = live.current;
      const inner = scroller();
      const atTop = !inner || inner.scrollTop <= 0;
      const canGrow = s.selected !== rests.length - 1;
      const resizes = contentInteraction !== "scrolls";
      d.mode = !d.bar && inner && !(canGrow && resizes && dy < 0) && !(atTop && dy > 0) ? "scroll" : "sheet";
      try {
        sheet.current?.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic pointers have nothing to capture.
      }
      if (d.mode === "scroll") {
        pressTo(false);
        fingerOff();
      }
    }
    if (d.mode === "sheet") follow(event.clientY - (win?.y ?? 0), d);
    else if (d.mode === "scroll") {
      const inner = scroller();
      if (inner) inner.scrollTop = d.scrollStart - dy;
    }
  };
  const up = (event: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    pressTo(false);
    fingerOff();
    const time = now();
    const recent = d.samples.filter((p) => time - p.t < 100);
    const a = recent[0] ?? d.samples[0];
    const b = recent[recent.length - 1] ?? a;
    const velocity = b.t > a.t ? ((b.y - a.y) / (b.t - a.t)) * 1000 : 0;
    if (d.mode === "sheet") {
      const inner = scroller();
      release(velocity);
      // (Handed over to the content on the way: it runs on.)
      if (inner && inner.scrollTop > d.scrollStart + 1 && velocity < 0) glide(velocity);
    } else if (d.mode === "scroll") glide(velocity);
    // A tap on the grabber: the next detent, round.
    else if (d.grabber) settleAt((live.current.selected + 1) % rests.length, 0);
  };
  const cancelled = (event: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    pressTo(false);
    fingerOff();
    if (d.mode === "sheet") release(0);
  };

  const handlers = {
    onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
      if (event.button !== 0 || (phase !== "open" && phase !== "presenting")) return;
      touched();
      cancelMove();
      const target = event.target as Element;
      const s = live.current;
      drag.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, offset: event.clientY - (win?.y ?? 0) - s.y, mode: "none", samples: [{ t: now(), y: event.clientY }], scrollStart: scroller()?.scrollTop ?? 0, bar: event.clientY - (win?.y ?? 0) - s.y < device.bar.bottom, grabber: target.closest(".glass-sheet-grab") !== null };
      pressTo(true);
      fingerAt(event.clientX, event.clientY);
      // On the window: the finger is soon off the sheet, and a capture this early would take a button's click from it.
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

  /** A scroll let go: a scroll view's deceleration (.998 per ms). */
  const glide = (velocity: number) => {
    const inner = scroller();
    if (!inner || Math.abs(velocity) < 30) return;
    cancelMove();
    let v = -velocity / 1000;
    let last = now();
    const tick = () => {
      const t = now();
      const dt = t - last;
      last = t;
      inner.scrollTop += v * dt;
      v *= Math.pow(0.998, dt);
      if (Math.abs(v) > 0.02 && inner.scrollTop > 0 && inner.scrollTop < inner.scrollHeight - inner.clientHeight) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  // A wheel: the content scrolls; with nothing to scroll that way, the wheel pulls the sheet like a finger, let go when it stops.
  const wheel = useRef<{ total: number; timer: number; d: Drag; last: number; velocity: number } | null>(null);
  useEffect(() => {
    const el = sheet.current;
    if (!el || phase !== "open") return;
    const onWheel = (event: WheelEvent) => {
      const s = live.current;
      const inner = scroller();
      const atTop = !inner || inner.scrollTop <= 0;
      const canGrow = s.selected !== rests.length - 1;
      const current = wheel.current;
      if (!current && !(contentInteraction !== "scrolls" && canGrow && event.deltaY > 0) && !(atTop && event.deltaY < 0)) return;
      event.preventDefault();
      const time = now();
      const w = current ?? { total: 0, timer: 0, d: { id: -1, startX: 0, startY: 0, offset: -s.y, mode: "sheet" as const, samples: [], scrollStart: 0, bar: false, grabber: false }, last: time, velocity: 0 };
      wheel.current = w;
      cancelMove();
      w.total -= event.deltaY;
      w.velocity = (-event.deltaY / Math.max(1, time - w.last)) * 1000;
      w.last = time;
      follow(w.total, w.d);
      clearTimeout(w.timer);
      w.timer = window.setTimeout(() => {
        wheel.current = null;
        release(Math.max(-1200, Math.min(1200, w.velocity)) * 0.4);
      }, 140);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [phase, rests, contentInteraction]); // eslint-disable-line react-hooks/exhaustive-deps

  // A field focused at a smaller detent: up to large.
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
    if (dismissible) dismiss();
  });

  // Selection from outside.
  useEffect(() => {
    const index = order[chosenDetent] ?? 0;
    if (phase === "open" && index !== live.current.selected) settleAt(index, 0);
  }, [chosenDetent]); // eslint-disable-line react-hooks/exhaustive-deps

  useTintDimming(phase === "presenting" || phase === "open");
  if (!win || phase === "closed") return triggerNode;
  const showGrabber = dragIndicator === "visible" || (dragIndicator === "automatic" && list.length > 1);
  const rest = rests[0];
  const vibrant = render === "glass" || render === "opaque";
  const grabberInk = vibrant ? { backdropFilter: offsetFilter(colors.grabber), WebkitBackdropFilter: offsetFilter(colors.grabber) } : { background: PLAIN_GRABBER[scheme] };
  const radii = `${top}px ${top}px ${bottomCorner}px ${bottomCorner}px`;
  const layerStyle: CSSProperties = { left: win.x, top: win.y, width: win.width, height: win.height };
  return (
    <>
      {triggerNode}
      {createPortal(
        <div className="glass-pres-layer" data-kind="sheet" data-phase={phase} style={{ ...layerStyle, ["--pres-alpha" as string]: 1, ["--glass-alpha" as string]: 1 }}>
          <style>{`.glass-sheet[data-sheet="${sheetId}"]:not([data-solid="1"]) .glass-list-rows { ${vibrant ? `backdrop-filter: ${offsetFilter(colors.fill)}` : `background: color-mix(in srgb, ${colors.card} 55%, transparent)`}; }
.glass-sheet[data-sheet="${sheetId}"][data-solid="1"] .glass-list { --glass-list-page: ${colors.page} !important; --glass-list-row: ${colors.card} !important; }
.glass-sheet[data-sheet="${sheetId}"][data-solid="1"] .glass-nav-page { --glass-nav-background: ${colors.page} !important; }
.glass-sheet[data-sheet="${sheetId}"][data-solid="fade"] .glass-list { --glass-list-page: color-mix(in srgb, ${colors.page} calc(var(--glass-sheet-solid) * 100%), transparent) !important; --glass-list-row: color-mix(in srgb, ${colors.card} calc(var(--glass-sheet-solid) * 100%), transparent) !important; }
.glass-sheet[data-sheet="${sheetId}"][data-solid="fade"] .glass-nav-page { --glass-nav-background: color-mix(in srgb, ${colors.page} calc(var(--glass-sheet-solid) * 100%), transparent) !important; }`}</style>
          <div ref={dimEl} className="glass-sheet-dim" />
          <div
            className="glass-sheet-scrim"
            onPointerDown={(event) => {
              touched();
              scrimDown.current = true;
              try {
                (event.target as Element).setPointerCapture(event.pointerId);
              } catch {
                // Synthetic pointers have nothing to capture.
              }
            }}
            onPointerUp={() => {
              // (Only a touch that began out here: a drag of the sheet can lift over it.)
              if (scrimDown.current && dismissible) dismiss();
              scrimDown.current = false;
            }}
          />
          <div ref={glassHost} className="glass-sheet-glass" style={{ width: glassWidth }} />
          <div ref={sheet} id={sheetId} data-sheet={sheetId} className="glass-sheet" role="dialog" aria-modal="true" aria-label={labelledBy ? undefined : (ariaLabel ?? "Sheet")} aria-labelledby={labelledBy} tabIndex={-1} style={{ width: rest.width }} {...handlers}>
            {frosted ? <div ref={frostEl} className="glass-sheet-frost" aria-hidden="true" style={{ borderRadius: radii, ...fallbackStyle("frost", "regular", scheme, DEFAULT_TINT_AMOUNT, undefined, 400) }} /> : null}
            <div ref={fillEl} className="glass-sheet-opaque" style={{ background: flat ?? colors.background, borderRadius: `${top}px ${top}px ${device.largeBottom ? bottomCorner : 0}px ${device.largeBottom ? bottomCorner : 0}px`, boxShadow: device.form ? "0 8px 48px rgba(0, 0, 0, 0.18)" : undefined }} />
            {hasGlass ? (
              <div ref={light} className="glass-sheet-light" aria-hidden="true" style={{ borderRadius: radii, background: `rgba(255, 255, 255, ${LIGHT.floor})`, transition: `opacity ${LIGHT.out}ms ease-out ${LIGHT.hold}ms`, ["--glass-sheet-light-in" as string]: `${LIGHT.in}ms` }}>
                <div ref={spot} style={{ position: "absolute", left: 0, top: 0, width: 2 * LIGHT.reach, height: 2 * LIGHT.reach, background: LIGHT_SPOT }} />
              </div>
            ) : null}
            <div ref={clip} className="glass-sheet-clip" style={{ borderRadius: radii }}>
              <div ref={contentEl} className="glass-sheet-content" style={{ height: rests[rests.length - 1].height, color: scheme === "dark" ? "#fff" : "#000" }}>
                <StackContext.Provider value={stack}>
                  <NavigationHostContext.Provider value={navHost}>{children}</NavigationHostContext.Provider>
                </StackContext.Provider>
              </div>
            </div>
            <div ref={dimCover} className="glass-sheet-cover-dim" style={{ borderRadius: `${top}px ${top}px 0 0` }} />
            {showGrabber ? (
              <>
                <div ref={grabberEl} className="glass-sheet-grabber" style={{ left: (rest.width - GRABBER.width) / 2, top: GRABBER.top, width: GRABBER.width, height: GRABBER.height, ...grabberInk }} />
                <div className="glass-sheet-grab" style={{ left: (rest.width - 120) / 2, width: 120, height: 20 }} />
              </>
            ) : null}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

function useScrollsWhenOverflowing(ref: RefObject<HTMLElement | null>, active: boolean) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !active) return;
    const update = () => el.toggleAttribute("data-scrolls", el.scrollHeight > el.clientHeight + 1);
    const sizes = new ResizeObserver(update);
    const watch = () => {
      sizes.disconnect();
      sizes.observe(el);
      for (const child of el.children) sizes.observe(child);
      update();
    };
    const children = new MutationObserver(watch);
    children.observe(el, { childList: true });
    watch();
    return () => {
      sizes.disconnect();
      children.disconnect();
    };
  }, [ref, active]);
}

export type FullScreenCoverProps = {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactElement;
  background?: string;
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  children?: ReactNode;
};

/** The whole window, opaque, no drag: it comes and goes on the sheet's spring. Escape dismisses. */
export function FullScreenCover({ open, defaultOpen, onOpenChange, trigger, background, children, id, "aria-label": ariaLabel, "aria-labelledby": labelledBy }: FullScreenCoverProps) {
  const { scheme } = useGlassSettings();
  const still = useReducedMotion();
  const { window: win } = usePresentationEnvironment();
  const [isPresented, setOpen] = useOpenState(open, defaultOpen, onOpenChange);
  const ownId = useId();
  const coverId = id ?? ownId;
  const { node: triggerNode } = useTrigger(trigger, { open: isPresented, onOpen: () => setOpen(true), popup: "dialog", controls: coverId });
  const box = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("closed");
  const coverContent = useRef<HTMLDivElement>(null);
  useScrollsWhenOverflowing(coverContent, phase !== "closed");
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
    const presenting = phase === "presenting";
    if (still) {
      el.style.transform = presenting ? "" : `translate3d(0, ${win.height}px, 0)`;
      setPhase(presenting ? "open" : "closed");
      return;
    }
    const start = now() + (presenting ? AFTER.present : AFTER.dismiss);
    let handle = 0;
    const tick = () => {
      const t = Math.max(0, now() - start);
      const p = springProgress(t, SPRING.response, SPRING.damping);
      el.style.transform = `translate3d(0, ${(presenting ? 1 - p : p) * win.height}px, 0)`;
      if (springSettled(t, SPRING.response, SPRING.damping, 0.0004)) {
        el.style.transform = presenting ? "" : `translate3d(0, ${win.height}px, 0)`;
        setPhase(presenting ? "open" : "closed");
        return;
      }
      handle = requestAnimationFrame(tick);
    };
    el.style.transform = presenting ? `translate3d(0, ${win.height}px, 0)` : "";
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [phase, !!win]); // eslint-disable-line react-hooks/exhaustive-deps
  useModalFocus(box, phase === "open" || phase === "presenting", () => setOpen(false));
  useTintDimming(phase === "presenting" || phase === "open");
  if (!win || phase === "closed") return triggerNode;
  return (
    <>
      {triggerNode}
      {createPortal(
        <div className="glass-pres-layer" data-kind="cover" data-phase={phase} style={{ left: win.x, top: win.y, width: win.width, height: win.height, ["--pres-alpha" as string]: 1, ["--glass-alpha" as string]: 1 }}>
          <div ref={box} id={coverId} className="glass-sheet" data-look="opaque" data-solid="1" role="dialog" aria-modal="true" aria-label={labelledBy ? undefined : (ariaLabel ?? "Cover")} aria-labelledby={labelledBy} tabIndex={-1} style={{ width: win.width, height: win.height, background: background ?? (scheme === "dark" ? "#000" : "#fff"), color: scheme === "dark" ? "#fff" : "#000" }}>
            <div ref={coverContent} className="glass-sheet-content" style={{ height: win.height }}>
              {children}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
