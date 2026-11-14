"use client";

import { type AriaAttributes, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { setThumbField, thumbFilter } from "../engine/thumbLens";
import { labelColor } from "../internal/primitive";
import { type Rehearsal, rehearse, touched, WARM } from "../engine/warmup";
import { globalId } from "../internal/ids";
import { useListRow } from "../list/row-context";
import { fallbackStyle } from "../internal/fallback";
import { useReducedMotion } from "../internal/media";
import { useGlassRender, useGlassSettings, useIdiom } from "../internal/settings";
import { GAIN_SCALE, MAP_SCALE, SLIDER_FROST_BOX, SLIDER_FROST_PAD, SLIDER_LENS_BOX, SLIDER_LENS_PAD, SLIDER_OPTICS, SLIDER_SHADE_BOX, sliderMaps, type SliderMaps } from "./lens";
import { fieldStrength, fillAt, nearestStop, PAD_SLIDER_LIVE, SLIDER_HIT, SLIDER_LIVE, SLIDER_PHYSICS, SLIDER_SIZE, type SliderFrame, SliderPhysics, type SliderShape, thumbAt } from "./physics";

export const SLIDER_COLORS = {
  light: { tint: "rgb(0, 136, 255)", track: "rgba(0, 0, 0, 0.1)", tick: "rgb(198, 198, 200)" },
  dark: { tint: "rgb(0, 145, 255)", track: "rgba(255, 255, 255, 0.1)", tick: "rgb(56, 56, 58)" },
};
/** The resting thumb's shadow, the same in both schemes and over anything. */
const SHADOW = "0 2px 11.2px rgba(0, 0, 0, 0.116)";

export type SliderProps = AriaAttributes & {
  value?: number;
  defaultValue?: number;
  /** Every change, while dragging and while a throw runs on. */
  onValueChange?: (value: number) => void;
  /** Once a gesture is over: after the finger lifts and the value has come to rest. */
  onValueCommit?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Marks at these values, which the thumb snaps to. */
  ticks?: number[];
  /** The fill runs from here to the thumb. */
  neutralValue?: number;
  tint?: string;
  thumbHidden?: boolean;
  disabled?: boolean;
  /** Drawn before and after the track (an icon of the low and the high end). */
  minLabel?: ReactNode;
  maxLabel?: ReactNode;
  name?: string;
  id?: string;
  className?: string;
  style?: CSSProperties;
};

/** A mask, not a clip: Chrome cuts a clipped backdrop blur's input off at the clip, and iOS's frost reads past the lens. */
const FROST_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='${SLIDER_FROST_BOX.width}' height='${SLIDER_FROST_BOX.height}'><rect x='${SLIDER_FROST_PAD}' y='${SLIDER_FROST_PAD}' width='${SLIDER_SIZE.liftedWidth}' height='${SLIDER_SIZE.liftedHeight}' rx='${SLIDER_SIZE.liftedHeight / 2}'/></svg>`,
)}")`;

const LENS_CLIP = `inset(${SLIDER_LENS_PAD}px round ${SLIDER_SIZE.liftedHeight / 2}px)`;

type Layers = { track: HTMLElement | null; bar: HTMLElement | null; swell: HTMLElement | null; fill: HTMLElement | null; lens: HTMLElement | null; frost: HTMLElement | null; shade: HTMLElement | null; standin?: HTMLElement | null };
type Geometry = { width: number; left: number; neutral: number | null; bare: boolean };

function paint(frame: SliderFrame, { track, bar, swell, fill, lens, frost, shade, standin }: Layers, filterUrl: string | null, { width, left, neutral, bare }: Geometry) {
  const { thumbWidth, thumbHeight, liftedWidth, liftedHeight, restY, liftY } = SLIDER_SIZE;
  // Lifted it runs free; at rest the thumb stands on whole points, half a pt lower.
  const cx = frame.held || frame.lifted ? frame.x : Math.round(left + frame.x - thumbWidth / 2) - left + thumbWidth / 2;
  const cy = frame.held ? liftY : restY;
  const trackLeft = frame.over < 0 ? frame.over : 0.35 * frame.over;
  const trackWidth = width + 0.65 * Math.abs(frame.over);
  if (track) {
    track.style.transform = frame.over ? `translateX(${trackLeft.toFixed(3)}px)` : "";
    track.style.width = frame.over ? `${trackWidth.toFixed(3)}px` : "";
    if (bare || frame.over) {
      // Pulled past an end the track thins; with no thumb it swells under a finger instead, 7 to 16.8 tall.
      const h = (bare ? 7 + 9.8 * frame.lift : SLIDER_SIZE.trackHeight) - 0.2935 * Math.abs(frame.over);
      track.style.height = `${h.toFixed(3)}px`;
      track.style.top = `${(15.5 - h / 2).toFixed(3)}px`;
      track.style.borderRadius = `${(h / 2).toFixed(3)}px`;
      if (bar) bar.style.borderRadius = track.style.borderRadius;
    } else if (track.style.height) {
      track.style.height = track.style.top = track.style.borderRadius = "";
      if (bar) bar.style.borderRadius = "";
    }
  }
  if (bar) {
    if (neutral === null) {
      bar.style.transform = `translateX(${(frame.over < 0 ? -trackWidth : frame.fillEnd - trackLeft - trackWidth).toFixed(3)}px)`;
    } else {
      const from = Math.min(neutral, frame.fillEnd);
      const to = Math.max(neutral, frame.fillEnd);
      bar.style.width = `${(to - from).toFixed(3)}px`;
      bar.style.transform = `translateX(${from.toFixed(3)}px)`;
    }
  }
  const up = frame.glass > 0 && !!filterUrl;
  if (swell) {
    // While the glass overshoots, the fill swells inside the lens (6 to 7.4 pt). It isn't the backdrop's displacement, so
    // it's a shape over the lens, not part of the filter.
    const p = neutral === null && up ? Math.min(1, Math.max(0, (frame.glass - 1) / 0.11)) : 0;
    if (!p) swell.style.display = "none";
    else {
      const from = cx - frame.width / 2 + 3;
      const h = 6 + 1.4 * p;
      swell.style.display = "";
      swell.style.transform = `translate(${from.toFixed(3)}px, ${(15.5 - h / 2).toFixed(3)}px)`;
      swell.style.width = `${Math.max(0, frame.fillEnd - from).toFixed(3)}px`;
      swell.style.height = `${h.toFixed(3)}px`;
    }
  }
  const frosted = frame.glass > 0 && !filterUrl && !!standin;
  const thumb = `translate(${(cx - thumbWidth / 2).toFixed(3)}px, ${(cy - thumbHeight / 2).toFixed(3)}px) scale(${(frame.width / thumbWidth).toFixed(4)}, ${(frame.height / thumbHeight).toFixed(4)})`;
  if (fill) {
    fill.style.transform = thumb;
    // Until the lens's maps arrive the thumb stays solid: it never shows a raw backdrop.
    fill.style.opacity = up || frosted ? String(Math.min(1, Math.max(0, 1 - frame.glass))) : "1";
  }
  if (standin) {
    standin.style.display = frosted ? "" : "none";
    if (frosted) {
      standin.style.transform = thumb;
      standin.style.opacity = String(Math.min(1, Math.max(0, frame.glass)));
    }
  }
  const sx = (frame.width / liftedWidth).toFixed(4);
  const sy = (frame.height / liftedHeight).toFixed(4);
  if (up) setThumbField(filterUrl!, MAP_SCALE, frame.strength, 0, frame.width / liftedWidth, frame.height / liftedHeight);
  if (lens) {
    if (!up) {
      lens.style.display = "none";
      lens.style.backdropFilter = "";
    } else {
      lens.style.display = "";
      if (!lens.style.backdropFilter) lens.style.backdropFilter = filterUrl!;
      const { width: w, height: h } = SLIDER_LENS_BOX;
      lens.style.transform = `translate(${(cx - w / 2).toFixed(3)}px, ${(cy - h / 2).toFixed(3)}px) scale(${sx}, ${sy})`;
    }
  }
  if (frost) {
    // The layer's scale scales its backdrop blur too, and iOS's radius is in screen pt.
    const sigma = (frame.frost * SLIDER_PHYSICS.frostSigma * 2 * liftedWidth * liftedHeight) / (frame.width * liftedHeight + frame.height * liftedWidth);
    if (!up || sigma < 0.05) {
      frost.style.display = "none";
      frost.style.backdropFilter = "";
    } else {
      frost.style.display = "";
      frost.style.backdropFilter = `blur(${sigma.toFixed(2)}px)`;
      const { width: w, height: h } = SLIDER_FROST_BOX;
      frost.style.transform = `translate(${(cx - w / 2).toFixed(3)}px, ${(cy - h / 2).toFixed(3)}px) scale(${sx}, ${sy})`;
    }
  }
  if (shade) {
    if (!up) shade.style.display = "none";
    else {
      shade.style.display = "";
      const { width: w, height: h } = SLIDER_SHADE_BOX;
      shade.style.opacity = String(Math.min(1, Math.max(0, frame.glass)));
      shade.style.transform = `translate(${(cx - w / 2).toFixed(3)}px, ${(cy - h / 2).toFixed(3)}px) scale(${sx}, ${sy})`;
    }
  }
}

function sharedFilter(maps: SliderMaps, scheme: "light" | "dark"): string {
  const { width, height, bleed } = SLIDER_LENS_BOX;
  return thumbFilter({ id: globalId(`glass-slider-lens-${scheme}`), defsClass: "glass-slider__defs", width, height, bleed, maps, mapScale: MAP_SCALE, gainScale: GAIN_SCALE, soft: SLIDER_OPTICS.soft, mapInverse: true });
}

function warmFrame(u: number): SliderFrame {
  // Four phases: lifting in place; moving across, stretched and off the pixel grid; held lifted; letting go and frosting.
  const phase = Math.min(3, Math.floor(u * 4));
  const t = u * 4 - phase;
  const { thumbWidth, thumbHeight, liftedWidth, liftedHeight } = SLIDER_SIZE;
  const lift = [t, 1, 1, 1 - t][phase];
  const stretch = phase === 1 ? 1 + 0.03 * Math.sin(Math.PI * 2 * t) : 1;
  const x = [18.5, 18.5 + 26 * t + 0.37, 44.5, 44.5 - 26 * t][phase];
  return {
    value: 0.5,
    x,
    width: (thumbWidth + (liftedWidth - thumbWidth) * lift) * stretch,
    height: (thumbHeight + (liftedHeight - thumbHeight) * lift) * (2 - stretch),
    fillEnd: x,
    over: 0,
    lift,
    glass: [Math.max(0.002, t), 1.1, 1, Math.max(0.002, 1 - t)][phase],
    frost: [6 * (1 - t), 0, 0, 6 * t][phase],
    strength: fieldStrength(lift),
    lifted: true,
    held: true,
  };
}

function rehearsal(url: string, shade: string): Rehearsal {
  const span = (className: string, parent: HTMLElement, css: Partial<CSSStyleDeclaration> = {}) => {
    const el = document.createElement("span");
    el.className = className;
    Object.assign(el.style, css);
    parent.appendChild(el);
    return el;
  };
  const root = document.createElement("div");
  root.className = "glass-slider__rehearsal";
  root.setAttribute("aria-hidden", "true");
  root.style.setProperty("--slider-tint", "rgb(0, 136, 255)");
  root.style.setProperty("--slider-track", "rgba(0, 0, 0, 0.1)");
  root.style.setProperty("--slider-shadow", SHADOW);
  const track = span("glass-slider__track", root);
  const bar = span("glass-slider__bar", track);
  const lens = span("glass-slider__lens", root, { width: `${SLIDER_LENS_BOX.width}px`, height: `${SLIDER_LENS_BOX.height}px`, clipPath: LENS_CLIP });
  const frost = span("glass-slider__lens", root, { width: `${SLIDER_FROST_BOX.width}px`, height: `${SLIDER_FROST_BOX.height}px`, maskImage: FROST_MASK, maskSize: "100% 100%" });
  const shadeEl = span("glass-slider__lens", root, { width: `${SLIDER_SHADE_BOX.width}px`, height: `${SLIDER_SHADE_BOX.height}px`, backgroundImage: `url(${shade})`, backgroundSize: "100% 100%" });
  const swell = span("glass-slider__swell", root);
  const fill = span("glass-slider__fill", root);
  return {
    key: `slider ${url}`,
    build: () => root,
    frame(u, opaque) {
      paint(warmFrame(u), { track, bar, swell, fill, lens, frost, shade: shadeEl }, url, { width: 63, left: 0, neutral: null, bare: false });
      const px = 1 / window.devicePixelRatio;
      root.style.clipPath = opaque ? `xywh(30px 14px ${px}px ${px}px)` : "";
      for (const el of [track, lens, frost, shadeEl, swell, fill]) el.style.opacity = opaque ? (el === fill || el === shadeEl ? el.style.opacity : "") : String(WARM.alpha);
    },
  };
}

const formatValue = (value: number) => String(+value.toFixed(6));

/**
 * iOS's slider (the same on every device and control size), as a `role="slider"`. Under a finger the thumb is a clear glass
 * droplet that refracts the track and whatever is behind it. Only the thumb takes a touch: the track never jumps.
 */
export function Slider({
  value,
  defaultValue,
  onValueChange,
  onValueCommit,
  min: lo = 0,
  max: hi = 1,
  step,
  ticks,
  neutralValue,
  tint,
  thumbHidden = false,
  disabled = false,
  minLabel,
  maxLabel,
  name,
  id,
  className,
  style,
  ...aria
}: SliderProps) {
  const listRow = useListRow();
  const { scheme, tintAmount } = useGlassSettings();
  const idiom = useIdiom();
  const render = useGlassRender();
  const live = render === "glass";
  const still = useReducedMotion();
  const colors = SLIDER_COLORS[scheme];
  const params = idiom === "pad" ? PAD_SLIDER_LIVE : SLIDER_LIVE;
  const toFraction = useCallback((v: number) => (hi === lo ? 0 : Math.min(1, Math.max(0, (v - lo) / (hi - lo)))), [lo, hi]);
  const fromFraction = useCallback((f: number) => lo + (hi - lo) * f, [lo, hi]);
  const stops = useMemo(() => (ticks?.length ? [...ticks].sort((a, b) => a - b).map(toFraction) : undefined), [ticks, toFraction]);
  const snapToStops = useCallback((v: number) => (stops ? fromFraction(nearestStop(toFraction(v), stops)) : v), [stops, fromFraction, toFraction]);
  const [own] = useState(() => snapToStops(defaultValue ?? lo + (hi - lo) * 0.5));
  /** The value as of now, not React's: a drag writes it per frame with no render. */
  const valueRef = useRef(value ?? own);
  const given = value ?? null;
  const stepFraction = step && hi > lo ? step / (hi - lo) : 0;

  const controlRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const trackRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const lensRef = useRef<HTMLSpanElement>(null);
  const frostRef = useRef<HTMLSpanElement>(null);
  const shadeRef = useRef<HTMLSpanElement>(null);
  const swellRef = useRef<HTMLSpanElement>(null);
  const standinRef = useRef<HTMLSpanElement>(null);
  const layers = (): Layers => ({ track: trackRef.current, bar: barRef.current, swell: swellRef.current, fill: fillRef.current, lens: lensRef.current, frost: frostRef.current, shade: shadeRef.current, standin: standinRef.current });

  const physics = useRef<SliderPhysics | null>(null);
  const frameRef = useRef(0);
  const pointer = useRef<number | null>(null);
  const [loaded, setMaps] = useState<SliderMaps | null>(null);
  const maps = live ? loaded : null;
  const filterUrlRef = useRef<string | null>(null);
  const callbacks = useRef({ onValueChange, onValueCommit });
  const neutral = neutralValue === undefined ? null : toFraction(neutralValue);
  const [width, setWidth] = useState(0);
  const geometry = useRef<Geometry>({ width: 0, left: 0, neutral: null, bare: thumbHidden });
  const currentX = useRef(0);

  useLayoutEffect(() => {
    callbacks.current = { onValueChange, onValueCommit };
  });

  useEffect(() => {
    if (thumbHidden || !live) return;
    let mounted = true;
    sliderMaps().then(
      (next) => mounted && setMaps(next),
      () => undefined,
    );
    return () => {
      mounted = false;
    };
  }, [thumbHidden, live]);

  useLayoutEffect(() => {
    filterUrlRef.current = maps ? sharedFilter(maps, scheme) : null;
    if (maps && !disabled && filterUrlRef.current) rehearse(rehearsal(filterUrlRef.current, maps.shade[scheme]));
  }, [maps, scheme, disabled]);

  const announce = useCallback((v: number) => {
    controlRef.current?.setAttribute("aria-valuenow", formatValue(v));
    if (inputRef.current) inputRef.current.value = formatValue(v);
  }, []);

  const measure = useCallback(() => {
    const el = controlRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    geometry.current = { width: rect.width, left: rect.left, neutral: neutral === null ? null : fillAt(neutral, rect.width), bare: thumbHidden };
    return rect;
  }, [neutral, thumbHidden]);

  const restFrame = useCallback(
    (fraction: number, w: number): SliderFrame => {
      const { thumbWidth, thumbHeight } = SLIDER_SIZE;
      return { value: fraction, x: thumbAt(fraction, w), width: thumbWidth, height: thumbHeight, fillEnd: thumbHidden ? fraction * w : fillAt(fraction, w), over: 0, lift: 0, glass: 0, frost: 0, strength: 1, lifted: false, held: false };
    },
    [thumbHidden],
  );

  const paintRest = useCallback(() => {
    measure();
    const { width: w } = geometry.current;
    if (!w || physics.current) return;
    const f = toFraction(valueRef.current);
    currentX.current = thumbAt(f, w);
    paint(restFrame(f, w), layers(), null, geometry.current);
    announce(valueRef.current);
  }, [measure, restFrame, toFraction, announce]);

  useLayoutEffect(() => {
    const el = controlRef.current;
    if (!el) return;
    paintRest();
    const observer = new ResizeObserver(() => {
      setWidth(el.getBoundingClientRect().width);
      paintRest();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [paintRest]);

  const shape = useCallback((): SliderShape => ({ width: geometry.current.width, low: 0, high: 1, step: stepFraction, stops, bare: thumbHidden }), [stepFraction, stops, thumbHidden]);

  const drive = useCallback(() => {
    if (frameRef.current) return;
    const report = (editing: boolean) => {
      if (!editing) callbacks.current.onValueCommit?.(valueRef.current);
    };
    const tick = (time: number) => {
      const sim = physics.current;
      if (!sim) {
        frameRef.current = 0;
        return;
      }
      const frame = sim.advance(time);
      const edits = sim.takeEditing();
      const next = fromFraction(frame.value);
      if (next !== valueRef.current) {
        valueRef.current = next;
        announce(next);
        callbacks.current.onValueChange?.(next);
      }
      edits.forEach(report);
      currentX.current = frame.x;
      paint(frame, layers(), filterUrlRef.current, geometry.current);
      if (sim.settled) {
        sim.takeEditing().forEach(report);
        physics.current = null;
        frameRef.current = 0;
        paintRest();
        return;
      }
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
  }, [fromFraction, paintRest, announce]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    },
    [],
  );

  useLayoutEffect(() => {
    if (given === null || pointer.current !== null || given === valueRef.current) return;
    valueRef.current = given;
    physics.current = null;
    cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    paintRest();
  }, [given, paintRest]);

  const setExact = (next: number) => {
    if (next === valueRef.current) return;
    if (given === null) {
      valueRef.current = next;
      physics.current = null;
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
      paintRest();
    }
    onValueChange?.(next);
    onValueCommit?.(next);
  };

  const set = (next: number) => {
    if (stops) {
      const here = toFraction(valueRef.current);
      const along = next > valueRef.current ? stops.find((s) => s > here + 1e-6) : [...stops].reverse().find((s) => s < here - 1e-6);
      if (along !== undefined) setExact(fromFraction(along));
      return;
    }
    setExact(Math.min(hi, Math.max(lo, step ? lo + Math.round((next - lo) / step) * step : next)));
  };

  const grab = useRef(0);
  const follow = (clientX: number) => {
    const { width: w, left } = geometry.current;
    const span = w - SLIDER_SIZE.thumbWidth;
    let f = span > 0 ? Math.min(1, Math.max(0, (clientX - left - grab.current - SLIDER_SIZE.thumbWidth / 2) / span)) : 0;
    if (stops) f = nearestStop(f, stops);
    else if (stepFraction) f = Math.min(1, Math.round(f / stepFraction) * stepFraction);
    const next = fromFraction(f);
    if (next === valueRef.current) return;
    valueRef.current = next;
    paintRest();
    callbacks.current.onValueChange?.(next);
  };

  const handlers = disabled
    ? {}
    : {
        onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
          if (event.button !== 0 || pointer.current !== null) return;
          const rect = measure();
          if (!rect) return;
          const x = event.clientX - rect.left;
          const y = event.clientY - rect.top;
          if (Math.abs(y - SLIDER_SIZE.liftY) > SLIDER_HIT.y || (!thumbHidden && Math.abs(x - currentX.current) > SLIDER_HIT.x)) return;
          pointer.current = event.pointerId;
          touched();
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // Synthetic events have no pointer to capture.
          }
          if (still) {
            grab.current = thumbHidden ? 0 : x - currentX.current;
            if (thumbHidden) follow(event.clientX);
            return;
          }
          physics.current ??= new SliderPhysics(toFraction(valueRef.current), event.timeStamp, shape(), params);
          physics.current.input(event.timeStamp, event.clientX, event.clientY, "began");
          drive();
        },
        onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
          if (event.pointerId !== pointer.current) return;
          if (still) follow(event.clientX);
          else physics.current?.input(event.timeStamp, event.clientX, event.clientY, "moved");
        },
        onPointerUp: (event: PointerEvent<HTMLDivElement>) => {
          if (event.pointerId !== pointer.current) return;
          pointer.current = null;
          if (still) callbacks.current.onValueCommit?.(valueRef.current);
          else physics.current?.input(event.timeStamp, event.clientX, event.clientY, "ended");
        },
        onPointerCancel: (event: PointerEvent<HTMLDivElement>) => {
          if (event.pointerId !== pointer.current) return;
          pointer.current = null;
          if (still) callbacks.current.onValueCommit?.(valueRef.current);
          else physics.current?.input(event.timeStamp, event.clientX, event.clientY, "cancelled");
        },
        onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
          const unit = step ?? (hi - lo) / 100;
          const page = step ? Math.max(step, (hi - lo) / 10) : (hi - lo) / 10;
          const current = valueRef.current;
          const next = { ArrowRight: current + unit, ArrowUp: current + unit, ArrowLeft: current - unit, ArrowDown: current - unit, PageUp: current + page, PageDown: current - page, Home: lo, End: hi }[event.key];
          if (next === undefined) return;
          event.preventDefault();
          set(next);
        },
      };

  const tickMarks = useMemo(
    () => (ticks?.length ? ticks.map(toFraction) : step && hi > lo ? Array.from({ length: Math.floor((hi - lo) / step + 1e-6) + 1 }, (_, i) => (i * step) / (hi - lo)) : []),
    [ticks, step, lo, hi, toFraction],
  );

  return (
    <div
      className={`glass-slider${className ? ` ${className}` : ""}`}
      data-scheme={scheme}
      data-disabled={disabled ? "" : undefined}
      data-thumb-hidden={thumbHidden ? "" : undefined}
      data-labelled={minLabel != null || maxLabel != null ? "" : undefined}
      style={{ ["--slider-tint" as string]: tint ?? colors.tint, ["--slider-track" as string]: colors.track, ["--slider-tick" as string]: colors.tick, ["--slider-shadow" as string]: SHADOW, ...(minLabel != null || maxLabel != null ? { color: labelColor(scheme) } : null), ...style }}
    >
      {minLabel != null ? <span className="glass-slider__label" aria-hidden="true">{minLabel}</span> : null}
      <div
        {...aria}
        ref={controlRef}
        id={id}
        className="glass-slider__control"
        onPointerDownCapture={listRow?.claim}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-valuemin={lo}
        aria-valuemax={hi}
        aria-valuenow={+(value ?? own).toFixed(6)}
        aria-disabled={disabled || undefined}
        aria-orientation="horizontal"
        {...handlers}
      >
        {tickMarks.length ? (
          <span className="glass-slider__ticks" aria-hidden="true">
            {tickMarks.map((f, i) => (
              <span key={i} className="glass-slider__tick" style={{ left: 16.5 + (width - SLIDER_SIZE.thumbWidth) * f }} />
            ))}
          </span>
        ) : null}
        <span ref={trackRef} className="glass-slider__track" aria-hidden="true" style={thumbHidden ? { top: 12, height: 7, borderRadius: 3.5 } : undefined}>
          <span ref={barRef} className="glass-slider__bar" style={thumbHidden ? { borderRadius: 3.5 } : undefined} />
        </span>
        {thumbHidden ? null : (
          <>
            <span ref={lensRef} className="glass-slider__lens" aria-hidden="true" style={{ display: "none", width: SLIDER_LENS_BOX.width, height: SLIDER_LENS_BOX.height, clipPath: LENS_CLIP }} />
            <span
              ref={frostRef}
              className="glass-slider__lens"
              aria-hidden="true"
              style={{ display: "none", width: SLIDER_FROST_BOX.width, height: SLIDER_FROST_BOX.height, maskImage: FROST_MASK, WebkitMaskImage: FROST_MASK, maskSize: "100% 100%" }}
            />
            <span
              ref={shadeRef}
              className="glass-slider__lens"
              aria-hidden="true"
              style={{ display: "none", width: SLIDER_SHADE_BOX.width, height: SLIDER_SHADE_BOX.height, backgroundImage: maps ? `url(${maps.shade[scheme]})` : undefined, backgroundSize: "100% 100%" }}
            />
            <span ref={swellRef} className="glass-slider__swell" aria-hidden="true" style={{ display: "none" }} />
            {render === "frost" ? <span ref={standinRef} className="glass-slider__fill glass-slider__standin" aria-hidden="true" style={{ display: "none", ...fallbackStyle("frost", "clear", scheme, tintAmount, undefined, SLIDER_SIZE.thumbHeight) }} /> : null}
            <span ref={fillRef} className="glass-slider__fill" aria-hidden="true" />
          </>
        )}
      </div>
      {maxLabel != null ? <span className="glass-slider__label" aria-hidden="true">{maxLabel}</span> : null}
      {name !== undefined && !disabled ? <input ref={inputRef} type="hidden" name={name} defaultValue={formatValue(value ?? own)} /> : null}
    </div>
  );
}
