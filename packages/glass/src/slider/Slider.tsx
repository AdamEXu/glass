"use client";

import { type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { setThumbField, thumbFilter } from "../engine/thumbLens";
import { type Rehearsal, rehearse, touched, WARM } from "../engine/warmup";
import { useGlassSettings } from "../GlassProvider";
import { GAIN_SCALE, MAP_SCALE, SLIDER_FROST_BOX, SLIDER_FROST_PAD, SLIDER_LENS_BOX, SLIDER_LENS_PAD, SLIDER_OPTICS, SLIDER_SHADE_BOX, sliderMaps, type SliderMaps } from "./lens";
import { fieldStrength, fillAt, nearestStop, PAD_SLIDER_LIVE, PAD_SLIDER_PHYSICS, SLIDER_HIT, SLIDER_LIVE, SLIDER_PHYSICS, SLIDER_SIZE, type SliderFrame, SliderPhysics, type SliderShape, thumbAt } from "./physics";
import "./slider.css";

/** UISlider's colours per scheme: the accent (a `.tint` replaces it), the track, the ticks. */
export const SLIDER_COLORS = {
  light: { tint: "rgb(0, 136, 255)", track: "rgba(0, 0, 0, 0.1)", tick: "rgb(198, 198, 200)", label: "#000" },
  dark: { tint: "rgb(0, 145, 255)", track: "rgba(255, 255, 255, 0.1)", tick: "rgb(56, 56, 58)", label: "#fff" },
};
/** The resting thumb's shadow, the same in both schemes and over anything (black at an alpha, measured over white and gray). */
const SHADOW = "0 2px 11.2px rgba(0, 0, 0, 0.116)";

export type SliderProps = {
  /** SwiftUI `value`: a controlled value. Leave it out and the slider keeps its own, from `defaultValue`. */
  value?: number;
  defaultValue?: number;
  /** Runs per frame of a drag and of the run-on after it, like `Binding.set`. */
  onChange?: (value: number) => void;
  /** SwiftUI `in:` (default 0...1). */
  in?: [number, number];
  /** SwiftUI `step:`. Ticks at every step come with it, as on iOS. */
  step?: number;
  /** SwiftUI `neutralValue:`: the fill runs from here to the thumb. */
  neutralValue?: number;
  /** SwiftUI `enabledBounds:`. Only the upper bound stops a drag on iOS 27.2 (the lower lets it through), and so here. */
  enabledBounds?: [number, number];
  /** SwiftUI `ticks:`: marks at these values. */
  ticks?: number[];
  /** SwiftUI's `label:`, only spoken on iOS; its `currentValueLabel:` too, as the value's text. */
  label?: string;
  currentValueLabel?: string;
  minimumValueLabel?: ReactNode;
  maximumValueLabel?: ReactNode;
  /** SwiftUI's `onEditingChanged`: true at the first change of a drag (a press alone reports nothing), false when the value has stopped. */
  onEditingChanged?: (editing: boolean) => void;
  /** SwiftUI `.tint(_:)`: any CSS colour. */
  tint?: string;
  /** SwiftUI `.disabled(_:)`. */
  disabled?: boolean;
  /** SwiftUI `.sliderThumbVisibility(.hidden)`. */
  thumbHidden?: boolean;
  /** `withAnimation`: a new `value` from outside springs there instead of jumping. */
  animated?: boolean;
  /** The device whose feel to match: the look is the same on all, but an iPad's pan holds a moment longer (physics.ts). */
  idiom?: "phone" | "pad" | "duo";
  "aria-label"?: string;
  id?: string;
  className?: string;
  style?: CSSProperties;
};

/** A mask, not a clip: Chrome cuts a clipped backdrop blur's input off at the clip, and iOS's frost reads past the lens. */
const FROST_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='${SLIDER_FROST_BOX.width}' height='${SLIDER_FROST_BOX.height}'><rect x='${SLIDER_FROST_PAD}' y='${SLIDER_FROST_PAD}' width='${SLIDER_SIZE.liftedWidth}' height='${SLIDER_SIZE.liftedHeight}' rx='${SLIDER_SIZE.liftedHeight / 2}'/></svg>`,
)}")`;

/** Replays of the trace (scripts/slider-shots.mjs) use iOS's own latency; live, the browser has its own. */
const params = (idiom: string) => {
  const replay = typeof window !== "undefined" && (window as unknown as { __sliderReplay?: boolean }).__sliderReplay;
  return replay ? (idiom === "pad" ? PAD_SLIDER_PHYSICS : SLIDER_PHYSICS) : idiom === "pad" ? PAD_SLIDER_LIVE : SLIDER_LIVE;
};

const LENS_CLIP = `inset(${SLIDER_LENS_PAD}px round ${SLIDER_SIZE.liftedHeight / 2}px)`;

type Layers = { track: HTMLElement | null; bar: HTMLElement | null; swell: HTMLElement | null; fill: HTMLElement | null; lens: HTMLElement | null; frost: HTMLElement | null; shade: HTMLElement | null };
/** What paint needs of the slider itself. */
type Geometry = { width: number; left: number; neutral: number | null; bare: boolean };

/** The slider's look at a frame of its physics, written straight to its layers (no React in the loop). */
function paint(frame: SliderFrame, { track, bar, swell, fill, lens, frost, shade }: Layers, filterUrl: string | null, { width, left, neutral, bare }: Geometry) {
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
      // Pulled past an end it thins, with or without a thumb (fl-ends, sl-hidden). No thumb: the track itself swells under a finger, 7 -> 16.8 tall.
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
      // Pulled past the left end there's no fill at all.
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
    // While the glass overshoots, the fill swells inside the lens (6 -> 7.4 pt, ~100 ms). A field set with no fill (sl-pulse) has none of it: it isn't the
    // backdrop's displacement, so it's a shape over the lens here, not in the filter. It takes no neutral value.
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
  if (fill) {
    fill.style.transform = `translate(${(cx - thumbWidth / 2).toFixed(3)}px, ${(cy - thumbHeight / 2).toFixed(3)}px) scale(${(frame.width / thumbWidth).toFixed(4)}, ${(frame.height / thumbHeight).toFixed(4)})`;
    // No lens yet (its maps on their way): the thumb stays solid, it never shows a raw backdrop.
    fill.style.opacity = up ? String(Math.min(1, Math.max(0, 1 - frame.glass))) : "1";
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
    // The layer's scale scales its backdrop blur too: iOS's radius is on the screen (rel-look: 9.7 pt of band against 13.7 at radius 5.5).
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

/** The one filter every slider's lens uses, per scheme and display space. */
function sharedFilter(maps: SliderMaps, scheme: "light" | "dark"): string {
  const { width, height, bleed } = SLIDER_LENS_BOX;
  return thumbFilter({ id: `glass-slider-lens-${scheme}`, defsClass: "glass-slider__defs", width, height, bleed, maps, mapScale: MAP_SCALE, gainScale: GAIN_SCALE, soft: SLIDER_OPTICS.soft, mapInverse: true });
}

/** A slider nobody sees, through a touch (engine/warmup.ts). */

function warmFrame(u: number): SliderFrame {
  // u 0..1: lifting in place; moving across, stretched and off the grid; held exactly lifted; letting go and frosting.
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

/**
 * Replica of SwiftUI's `Slider` on iOS 27.2 (a `UISlider`: same on every device and at every control size), as a real
 * `role="slider"`. Under a finger the thumb is a clear glass droplet that refracts the track and whatever is behind it (physics.ts).
 */
export function Slider({
  value,
  defaultValue,
  onChange,
  in: range = [0, 1],
  step,
  neutralValue,
  enabledBounds,
  ticks,
  label,
  currentValueLabel,
  minimumValueLabel,
  maximumValueLabel,
  onEditingChanged,
  tint,
  disabled = false,
  thumbHidden = false,
  animated = false,
  idiom = "phone",
  className,
  style,
  id,
  "aria-label": ariaLabel,
}: SliderProps) {
  const { scheme } = useGlassSettings();
  const colors = SLIDER_COLORS[scheme];
  const [lo, hi] = range;
  const toFraction = useCallback((v: number) => (hi === lo ? 0 : Math.min(1, Math.max(0, (v - lo) / (hi - lo)))), [lo, hi]);
  const fromFraction = useCallback((f: number) => lo + (hi - lo) * f, [lo, hi]);
  const stops = useMemo(() => (ticks?.length ? [...ticks].sort((a, b) => a - b).map(toFraction) : undefined), [ticks, toFraction]);
  const snapToStops = useCallback((v: number) => (stops ? fromFraction(nearestStop(toFraction(v), stops)) : v), [stops, fromFraction, toFraction]);
  const [own] = useState(snapToStops(defaultValue ?? lo + (hi - lo) * 0.5));
  /** The value as of now, not React's: a drag writes it per frame with no render. */
  const valueRef = useRef(value ?? own);
  const given = value ?? null;
  const stepFraction = step && hi > lo ? step / (hi - lo) : 0;

  const controlRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const lensRef = useRef<HTMLSpanElement>(null);
  const frostRef = useRef<HTMLSpanElement>(null);
  const shadeRef = useRef<HTMLSpanElement>(null);
  const swellRef = useRef<HTMLSpanElement>(null);
  const layers = (): Layers => ({ track: trackRef.current, bar: barRef.current, swell: swellRef.current, fill: fillRef.current, lens: lensRef.current, frost: frostRef.current, shade: shadeRef.current });

  const physics = useRef<SliderPhysics | null>(null);
  const frameRef = useRef(0);
  const pointer = useRef<number | null>(null);
  const [maps, setMaps] = useState<SliderMaps | null>(null);
  const filterUrlRef = useRef<string | null>(null);
  const callbacks = useRef({ onChange, onEditingChanged });
  const neutral = neutralValue === undefined ? null : toFraction(neutralValue);
  const [width, setWidth] = useState(0);
  const geometry = useRef<Geometry>({ width: 0, left: 0, neutral: null, bare: thumbHidden });
  const currentX = useRef(0);

  useLayoutEffect(() => {
    callbacks.current = { onChange, onEditingChanged };
  });

  useEffect(() => {
    if (thumbHidden) return;
    let live = true;
    sliderMaps().then(
      (next) => live && setMaps(next),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [thumbHidden]);

  useLayoutEffect(() => {
    filterUrlRef.current = maps ? sharedFilter(maps, scheme) : null;
    if (maps && !disabled && filterUrlRef.current) return rehearse({ ...rehearsal(filterUrlRef.current, maps.shade[scheme]), near: controlRef.current });
  }, [maps, scheme, disabled]);

  const measure = useCallback(() => {
    const el = controlRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    geometry.current = { width: rect.width, left: rect.left, neutral: neutral === null ? null : fillAt(neutral, rect.width), bare: thumbHidden };
    return rect;
  }, [neutral, thumbHidden]);

  const restFrame = useCallback((fraction: number, w: number): SliderFrame => {
    const { thumbWidth, thumbHeight } = SLIDER_SIZE;
    return { value: fraction, x: thumbAt(fraction, w), width: thumbWidth, height: thumbHeight, fillEnd: thumbHidden ? fraction * w : fillAt(fraction, w), over: 0, lift: 0, glass: 0, frost: 0, strength: 1, lifted: false, held: false };
  }, [thumbHidden]);

  const paintRest = useCallback(() => {
    measure();
    const { width: w } = geometry.current;
    if (!w || physics.current) return;
    const f = toFraction(valueRef.current);
    currentX.current = thumbAt(f, w);
    paint(restFrame(f, w), layers(), null, geometry.current);
    controlRef.current?.setAttribute("aria-valuenow", String(valueRef.current));
  }, [measure, restFrame, toFraction]);

  // Keeps the layers on the width, whichever way it changes.
  useLayoutEffect(() => {
    const el = controlRef.current;
    if (!el) return;
    paintRest();
    const observer = new ResizeObserver(() => {
      const w = el.getBoundingClientRect().width;
      setWidth(w);
      paintRest();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [paintRest]);

  const shape = useCallback((): SliderShape => {
    const w = geometry.current.width;
    // On iOS only the upper bound holds a drag (sl-enabled).
    return { width: w, low: 0, high: enabledBounds ? toFraction(enabledBounds[1]) : 1, step: stepFraction, stops, bare: thumbHidden };
  }, [enabledBounds, stepFraction, stops, thumbHidden, toFraction]);

  const drive = useCallback(() => {
    if (frameRef.current) return;
    const tick = (now: number) => {
      const sim = physics.current;
      if (!sim) {
        frameRef.current = 0;
        return;
      }
      const frame = sim.advance(now);
      for (const editing of sim.takeEditing()) callbacks.current.onEditingChanged?.(editing);
      const next = fromFraction(frame.value);
      if (next !== valueRef.current) {
        valueRef.current = next;
        controlRef.current?.setAttribute("aria-valuenow", String(+next.toFixed(6)));
        callbacks.current.onChange?.(next);
      }
      currentX.current = frame.x;
      paint(frame, layers(), filterUrlRef.current, geometry.current);
      if (sim.settled) {
        for (const editing of sim.takeEditing()) callbacks.current.onEditingChanged?.(editing);
        physics.current = null;
        frameRef.current = 0;
        paintRest();
        return;
      }
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
  }, [fromFraction, paintRest]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    },
    [],
  );

  // A value from outside (`value`, the keyboard): it jumps, or with `animated` springs, with no lift.
  useLayoutEffect(() => {
    if (given === null || pointer.current !== null || given === valueRef.current) return;
    if (physics.current && animated) {
      physics.current.setValue(toFraction(given), true);
      valueRef.current = given;
      drive();
      return;
    }
    if (animated) {
      measure();
      const from = toFraction(valueRef.current);
      physics.current = new SliderPhysics(from, performance.now(), shape(), params(idiom));
      valueRef.current = given;
      physics.current.setValue(toFraction(given), true);
      drive();
      return;
    }
    valueRef.current = given;
    physics.current = null;
    cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    paintRest();
  }, [given, animated, idiom, toFraction, measure, shape, drive, paintRest]);

  const set = (next: number) => {
    const clamped = Math.min(enabledBounds ? enabledBounds[1] : hi, Math.max(lo, step ? lo + Math.round((next - lo) / step) * step : next));
    if (stops) {
      // The keyboard walks the stops.
      const here = toFraction(valueRef.current);
      const along = next > valueRef.current ? stops.find((s) => s > here + 1e-6) : [...stops].reverse().find((s) => s < here - 1e-6);
      return along === undefined ? undefined : setExact(fromFraction(along));
    }
    setExact(clamped);
  };

  const setExact = (clamped: number) => {
    if (clamped === valueRef.current) return;
    if (given === null) {
      valueRef.current = clamped;
      physics.current = null;
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
      paintRest();
    }
    onChange?.(clamped);
  };

  const handlers = disabled
    ? {}
    : {
        onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
          if (event.button !== 0 || pointer.current !== null) return;
          const rect = measure();
          if (!rect) return;
          // Only the thumb takes a touch: on the track a tap, a hold and a drag do nothing.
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
          physics.current ??= new SliderPhysics(toFraction(valueRef.current), event.timeStamp, shape(), params(idiom));
          physics.current.input(event.timeStamp, event.clientX, event.clientY, "began");
          drive();
        },
        onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
          if (event.pointerId !== pointer.current) return;
          physics.current?.input(event.timeStamp, event.clientX, event.clientY, "moved");
        },
        onPointerUp: (event: PointerEvent<HTMLDivElement>) => {
          if (event.pointerId !== pointer.current) return;
          pointer.current = null;
          physics.current?.input(event.timeStamp, event.clientX, event.clientY, "ended");
        },
        onPointerCancel: (event: PointerEvent<HTMLDivElement>) => {
          if (event.pointerId !== pointer.current) return;
          pointer.current = null;
          physics.current?.input(event.timeStamp, event.clientX, event.clientY, "cancelled");
        },
        onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
          const unit = step ?? (hi - lo) / 100;
          const page = step ?? (hi - lo) / 10;
          const current = valueRef.current;
          const next = { ArrowRight: current + unit, ArrowUp: current + unit, ArrowLeft: current - unit, ArrowDown: current - unit, PageUp: current + page, PageDown: current - page, Home: lo, End: hi }[event.key];
          if (next === undefined) return;
          event.preventDefault();
          set(next);
        },
      };

  const tickMarks = useMemo(() => {
    const at = ticks?.length ? ticks.map(toFraction) : step && hi > lo ? Array.from({ length: Math.floor((hi - lo) / step + 1e-6) + 1 }, (_, i) => (i * step) / (hi - lo)) : [];
    return at;
  }, [ticks, step, lo, hi, toFraction]);

  return (
    <div
      className={`glass-slider${className ? ` ${className}` : ""}`}
      data-scheme={scheme}
      data-disabled={disabled ? "" : undefined}
      data-thumb-hidden={thumbHidden ? "" : undefined}
      style={{ ["--slider-tint" as string]: tint ?? colors.tint, ["--slider-track" as string]: colors.track, ["--slider-tick" as string]: colors.tick, ["--slider-shadow" as string]: SHADOW, color: colors.label, ...style }}
    >
      {minimumValueLabel != null ? <span className="glass-slider__label">{minimumValueLabel}</span> : null}
      <div
        ref={controlRef}
        id={id}
        className="glass-slider__control"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={ariaLabel ?? label}
        aria-valuemin={lo}
        aria-valuemax={hi}
        aria-valuenow={value ?? own}
        aria-valuetext={currentValueLabel}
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
            <span ref={frostRef} className="glass-slider__lens" aria-hidden="true" style={{ display: "none", width: SLIDER_FROST_BOX.width, height: SLIDER_FROST_BOX.height, maskImage: FROST_MASK, WebkitMaskImage: FROST_MASK, maskSize: "100% 100%" }} />
            <span ref={shadeRef} className="glass-slider__lens" aria-hidden="true" style={{ display: "none", width: SLIDER_SHADE_BOX.width, height: SLIDER_SHADE_BOX.height, backgroundImage: maps ? `url(${maps.shade[scheme]})` : undefined, backgroundSize: "100% 100%" }} />
            <span ref={swellRef} className="glass-slider__swell" aria-hidden="true" style={{ display: "none" }} />
            <span ref={fillRef} className="glass-slider__fill" aria-hidden="true" />
          </>
        )}
      </div>
      {maximumValueLabel != null ? <span className="glass-slider__label">{maximumValueLabel}</span> : null}
    </div>
  );
}
