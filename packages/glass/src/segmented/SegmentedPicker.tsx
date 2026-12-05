"use client";

import { type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type Rehearsal, rehearse, touched, WARM } from "../engine/warmup";
import { useGlassSettings } from "../GlassProvider";
import { LENS_LIFT_H, LENS_LIFT_W, MAP_SCALE, SEGMENTED_BOX, copyFilterUrl, glassFilterUrl, rimFilterUrl, segmentedMaps, setLensField, type SegmentedMaps } from "./lens";
import { SEGMENTED_LIVE, SEGMENTED_PHYSICS, type SegmentedFrame, type SegmentedGeometry, SegmentedPhysics, restFrame, segmentEdges } from "./physics";
import "./segmented.css";

/** UISegmentedControl's colours per scheme (rgba(118,118,128,.12/.24), the thumb (235,235,245,.3) in dark, read from the trace's backgrounds). */
export const SEGMENTED_COLORS = {
  light: { track: "rgba(118, 118, 128, 0.12)", thumb: "rgb(255, 255, 255)", label: "#000", off: "rgba(134, 134, 134, 0.45)" },
  dark: { track: "rgba(118, 118, 128, 0.24)", thumb: "rgba(235, 235, 245, 0.3)", label: "#fff", off: "rgba(134, 134, 134, 0.45)" },
};

export type Segment<T> = {
  /** SwiftUI's `.tag`. */
  value: T;
  /** The title. With an icon too, iOS draws the title alone (`Label` in a segment). */
  label?: string;
  /** A Lucide icon, 17 pt. */
  icon?: ReactNode;
  /** No SwiftUI spelling reaches a segment on iOS 27.2; this is UIKit's `setEnabled(_:forSegmentAt:)`. */
  disabled?: boolean;
  /** Spoken, for an icon. */
  "aria-label"?: string;
};

export type SegmentedPickerProps<T> = {
  segments: Segment<T>[];
  /** SwiftUI `selection`: controlled. Leave it out and the picker keeps its own, from `defaultSelection`. */
  selection?: T;
  defaultSelection?: T;
  /** Runs after the lift-off that changes it (never during a drag), like `Binding.set`. */
  onChange?: (value: T) => void;
  /** `.disabled(_:)`: the whole control at alpha 0.5. */
  disabled?: boolean;
  /** `.fixedSize()`: as wide as its labels need, not as it is offered. */
  fixed?: boolean;
  /** `.controlSize(_:)`: mini, small and regular are 32 pt tall, large and extraLarge 49; the font doesn't change. */
  controlSize?: "mini" | "small" | "regular" | "large" | "extraLarge";
  /** `.tint(_:)` is accepted and changes nothing, as on iOS 27.2 (the fixture's dump: selectedSegmentTintColor stays nil). */
  tint?: string;
  "aria-label"?: string;
  id?: string;
  className?: string;
  style?: CSSProperties;
};

const heightOf = (size: string | undefined) => (size === "large" || size === "extraLarge" ? 49 : 32);
/** Equal segments as wide as the widest needs: the title + 19 (rounded up), an icon + 18, at least 32 (the fixture's intrinsic sizes, 7 cases). */
function fixedWidth<T>(segments: Segment<T>[]) {
  const canvas = document.createElement("canvas").getContext("2d")!;
  canvas.font = '400 13px Inter';
  const need = segments.map((s) => (s.label ? Math.ceil(canvas.measureText(s.label).width + 19) : s.icon ? 35 : 32));
  return Math.max(32, ...need) * segments.length;
}
const replaying = () => typeof window !== "undefined" && !!(window as unknown as { __segmentedReplay?: boolean }).__segmentedReplay;
const params = () => (replaying() ? SEGMENTED_PHYSICS : SEGMENTED_LIVE);

type Layers = {
  fill: HTMLElement | null;
  lens: HTMLElement | null;
  rim: HTMLElement | null;
  shade: HTMLElement | null;
  labels: HTMLElement | null;
  copy: HTMLElement | null;
  copyInner: HTMLElement | null;
  /** Per segment: the regular and the medium title, here and in the copy. */
  texts: { regular: HTMLElement | null; medium: HTMLElement | null }[];
  copyTexts: { regular: HTMLElement | null; medium: HTMLElement | null }[];
};

const capsuleHole = (W: number, H: number, cx: number, cy: number, w: number, h: number, sx: number, sy: number) => {
  // The lens's outline is a capsule of its unstretched size, scaled: its ends are ellipses.
  const ry = h / 2;
  const rx = Math.min(w / 2, (h / sy / 2) * sx);
  const f = (v: number) => v.toFixed(2);
  return `path(evenodd, "M0 0H${W}V${H}H0Z M${f(cx - w / 2 + rx)} ${f(cy - ry)}H${f(cx + w / 2 - rx)}A${f(rx)} ${f(ry)} 0 0 1 ${f(cx + w / 2 - rx)} ${f(cy + ry)}H${f(cx - w / 2 + rx)}A${f(rx)} ${f(ry)} 0 0 1 ${f(cx - w / 2 + rx)} ${f(cy - ry)}Z")`;
};

type PaintShape = { width: number; height: number; inset: number; glass: string | null; copy: string | null; mapW: number; mapH: number };

/** The control's look at a frame of its physics, written straight to its layers (no React in the loop, nothing read back). */
function paint(frame: SegmentedFrame, { fill, lens, rim, shade, labels, copy, copyInner, texts, copyTexts }: Layers, shape: PaintShape, last: { dims: number[]; weights: number[]; up: boolean; restW: number; restH: number }) {
  const { width: W, height: H, glass, copy: copyUrl, mapW, mapH } = shape;
  const cy = H / 2;
  const { x, width: w, height: h, sx, sy, glassLevel: level } = frame;
  const up = level > 0 && !!glass;
  const { pad, shade: shadePad } = SEGMENTED_BOX;
  // Everything but the fill is drawn from the lifted lens's box, scaled.
  const ssx = mapW ? w / mapW : 1;
  const ssy = mapH ? h / mapH : 1;
  const placed = (box: number, parts = "") => `translate(${(x - mapW / 2 - box).toFixed(3)}px, ${(cy - mapH / 2 - box).toFixed(3)}px) scale(${ssx.toFixed(4)}, ${ssy.toFixed(4)})${parts}`;
  if (fill) {
    fill.style.transform = `translate(${(x - last.restW / 2).toFixed(3)}px, ${(cy - last.restH / 2).toFixed(3)}px) scale(${(w / last.restW).toFixed(4)}, ${(h / last.restH).toFixed(4)})`;
    fill.style.opacity = up ? frame.fill.toFixed(3) : "1";
  }
  if (lens) {
    if (!up) {
      if (lens.style.display !== "none") {
        lens.style.display = "none";
        lens.style.backdropFilter = "";
      }
    } else {
      if (lens.style.display === "none") lens.style.display = "";
      if (!lens.style.backdropFilter) lens.style.backdropFilter = glass!;
      lens.style.transform = placed(pad);
      // The glass goes as the fill comes: its hairline lies outside the fill, nothing else would cover it.
      lens.style.opacity = frame.fill > 0.55 ? ((1 - frame.fill) / 0.45).toFixed(3) : "1";
      setLensField(glass!, MAP_SCALE, frame.strength);
    }
  }
  if (rim) {
    if (!up) {
      if (rim.style.display !== "none") {
        rim.style.display = "none";
        rim.style.backdropFilter = "";
      }
    } else {
      if (rim.style.display === "none") rim.style.display = "";
      if (!rim.style.backdropFilter) rim.style.backdropFilter = rimFilterUrl();
      rim.style.transform = placed(pad);
      rim.style.opacity = frame.fill > 0.55 ? ((1 - frame.fill) / 0.45).toFixed(3) : "1";
    }
  }
  if (shade) {
    if (!up) {
      if (shade.style.display !== "none") shade.style.display = "none";
    } else {
      if (shade.style.display === "none") shade.style.display = "";
      // It comes in with the glass, as the fill goes.
      shade.style.opacity = (1 - frame.fill).toFixed(3);
      shade.style.transform = placed(shadePad);
    }
  }
  // Under the glass the labels are a copy over it, with a field of its own; the ones outside are cut around the lens.
  const punch = up && frame.dest > 0.01;
  if (labels) labels.style.clipPath = punch ? capsuleHole(W, H, x, cy, w, h, sx, sy) : "";
  if (copy && copyInner) {
    if (!punch) {
      if (copy.style.display !== "none") copy.style.display = "none";
    } else {
      if (copy.style.display === "none") copy.style.display = "";
      if (copyUrl && copy.dataset.filter !== copyUrl) {
        copy.style.filter = copyUrl;
        copy.dataset.filter = copyUrl;
      }
      copy.style.transform = placed(pad);
      copy.style.opacity = frame.ink.toFixed(3);
      if (copyUrl) setLensField(copyUrl, MAP_SCALE, frame.strength);
      copyInner.style.transform = `translate(${(mapW / 2 + pad - x / ssx).toFixed(3)}px, ${(mapH / 2 + pad - cy / ssy).toFixed(3)}px) scale(${(1 / ssx).toFixed(5)}, ${(1 / ssy).toFixed(5)})`;
    }
  }
  frame.dims.forEach((dim, i) => {
    const weight = frame.weights[i];
    if (last.dims[i] === dim && last.weights[i] === weight) return;
    last.dims[i] = dim;
    last.weights[i] = weight;
    const base = texts[i];
    if (base?.regular) base.regular.style.opacity = (dim * (1 - weight)).toFixed(3);
    if (base?.medium) base.medium.style.opacity = (dim * weight).toFixed(3);
    // In the lens every title is the selected one's, medium (as the tab bar's lens draws selected ink).
    if (copyTexts[i]?.medium) copyTexts[i].medium!.style.opacity = dim.toFixed(3);
  });
}

/** A control nobody sees, through a touch (engine/warmup.ts): more frames than most, as the lens walks over the titles too. */
const WARM_FRAMES = 96;

function warmFrame(u: number, restW: number, restH: number): SegmentedFrame {
  // u 0..1: lifting in place; moving across, stretched and off the grid; held exactly lifted; letting go.
  const phase = Math.min(3, Math.floor(u * 4));
  const t = u * 4 - phase;
  const lift = [t, 1, 1, 1 - t][phase];
  const stretch = phase === 1 ? 1 + 0.12 * Math.sin(Math.PI * 2 * t) : 1;
  const x = 0.5 * restW + 2 + [0, 40 * t + 0.37, 40, 40 * (1 - t)][phase];
  return {
    x,
    width: (restW + LENS_LIFT_W * lift) * stretch,
    height: (restH + LENS_LIFT_H * lift) * (2 - stretch),
    lift,
    sx: stretch,
    sy: 2 - stretch,
    fill: [1 - t, 0, 0, t][phase],
    dest: 1,
    ink: 1 - 0.3 * t,
    dims: [1, 0.6],
    weights: [1, t],
    glassLevel: 1,
    strength: Math.max(0.002, lift),
    selected: 0,
  };
}

function rehearsal(maps: SegmentedMaps, scheme: "light" | "dark", shape: PaintShape): Rehearsal {
  const { pad, shade: shadePad, bleed } = SEGMENTED_BOX;
  const restW = shape.mapW - LENS_LIFT_W;
  const restH = shape.mapH - LENS_LIFT_H;
  const root = document.createElement("div");
  root.className = "glass-segmented glass-segmented__rehearsal";
  root.setAttribute("aria-hidden", "true");
  root.style.width = `${shape.width}px`;
  root.style.setProperty("--segmented-track", SEGMENTED_COLORS[scheme].track);
  root.style.setProperty("--segmented-thumb", SEGMENTED_COLORS[scheme].thumb);
  root.style.color = SEGMENTED_COLORS[scheme].label;
  const span = (className: string, parent: HTMLElement, css: Partial<CSSStyleDeclaration> = {}) => {
    const el = document.createElement("span");
    el.className = className;
    Object.assign(el.style, css);
    parent.appendChild(el);
    return el;
  };
  const box = (extra: number) => ({ width: `${shape.mapW + 2 * extra}px`, height: `${shape.mapH + 2 * extra}px` });
  const track = span("glass-segmented__track", root);
  const lens = span("glass-segmented__layer", root, { ...box(pad), clipPath: `inset(${pad - 1}px round ${shape.mapH / 2 + 1}px)` });
  const maskSize = `${shape.mapW + 2 * pad + 2 * bleed}px ${shape.mapH + 2 * pad + 2 * bleed}px`;
  const rim = span("glass-segmented__layer", root, { ...box(pad), maskImage: `url(${maps.band})`, maskSize, maskPosition: `${-bleed}px ${-bleed}px` });
  const shade = span("glass-segmented__layer", root, { ...box(shadePad), backgroundImage: `url(${maps.shade[scheme]})`, backgroundSize: "100% 100%" });
  const fill = span("glass-segmented__fill", root, { width: `${restW}px`, height: `${restH}px`, borderRadius: `${restH / 2}px` });
  const labels = span("glass-segmented__labels", root);
  const copy = span("glass-segmented__layer glass-segmented__copy", root, { ...box(pad), clipPath: `inset(${pad}px round ${shape.mapH / 2}px)`, mixBlendMode: scheme === "light" ? "multiply" : "screen" });
  const copyInner = span("glass-segmented__copy-inner", copy, { width: `${shape.width}px`, height: `${shape.height}px` });
  const texts: Layers["texts"] = [];
  const copyTexts: Layers["copyTexts"] = [];
  for (const [parent, list] of [[labels, texts], [copyInner, copyTexts]] as const) {
    for (let i = 0; i < 2; i++) {
      const title = span("glass-segmented__title", parent, { left: `${i * 60}px`, width: "60px" });
      const regular = span("glass-segmented__text", title);
      const medium = span("glass-segmented__text", title);
      medium.dataset.medium = "";
      regular.textContent = medium.textContent = "Warm";
      list.push({ regular, medium });
    }
  }
  const layers: Layers = { fill, lens, rim, shade, labels, copy, copyInner, texts, copyTexts };
  root.style.setProperty("--segmented-height", `${shape.height}px`);
  const last = { dims: [] as number[], weights: [] as number[], up: false, restW, restH };
  return {
    key: `segmented ${shape.glass}|${shape.copy}`,
    frames: WARM_FRAMES,
    build: () => root,
    frame(u, opaque, step) {
      const warm = warmFrame(u, restW, restH);
      paint(warm, layers, shape, last);
      const px = 1 / window.devicePixelRatio;
      // Round the lens: what a frame needs depends on what the clip lets through (its rim, the labels cut around it, the copy over it).
      const around = [warm.x - warm.width / 2, warm.x, warm.x + warm.width / 2, 30, 90, warm.x - warm.width / 2 + 3][step % 6];
      root.style.clipPath = opaque ? `xywh(${around.toFixed(2)}px ${12 + (step % 4) * 2}px ${4 * px}px ${4 * px}px)` : "";
      for (const el of [track, lens, rim, labels, copy]) el.style.opacity = opaque ? "" : String(WARM.alpha);
      if (!opaque) {
        fill.style.opacity = String(WARM.alpha);
        shade.style.opacity = String(WARM.alpha);
      }
    },
  };
}

/**
 * Replica of SwiftUI's `Picker` with `.pickerStyle(.segmented)` on iOS 27.2 (a `UISegmentedControl`), as a real `radiogroup`. Its selection is a
 * liquid lens: white at rest; under a finger, clear glass that refracts the track and whatever's behind it (physics.ts, lens.ts).
 */
export function SegmentedPicker<T>({ segments, selection, defaultSelection, onChange, disabled = false, fixed = false, controlSize, className, style, id, "aria-label": ariaLabel }: SegmentedPickerProps<T>) {
  const { scheme } = useGlassSettings();
  const colors = SEGMENTED_COLORS[scheme];
  const indexOf = useCallback((value: T | undefined) => Math.max(0, segments.findIndex((s) => s.value === value)), [segments]);
  const [own, setOwn] = useState(() => indexOf(selection ?? defaultSelection ?? segments[0]?.value));
  const selected = selection !== undefined ? indexOf(selection) : own;
  /** As of now, not React's: the physics writes it at a lift-off. */
  const selectedRef = useRef(selected);
  const count = segments.length;

  const rootRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const lensRef = useRef<HTMLSpanElement>(null);
  const rimRef = useRef<HTMLSpanElement>(null);
  const shadeRef = useRef<HTMLSpanElement>(null);
  const labelsRef = useRef<HTMLSpanElement>(null);
  const copyRef = useRef<HTMLSpanElement>(null);
  const copyInnerRef = useRef<HTMLSpanElement>(null);
  const textRefs = useRef<Layers["texts"]>([]);
  const copyTextRefs = useRef<Layers["copyTexts"]>([]);
  const layers = (): Layers => ({ fill: fillRef.current, lens: lensRef.current, rim: rimRef.current, shade: shadeRef.current, labels: labelsRef.current, copy: copyRef.current, copyInner: copyInnerRef.current, texts: textRefs.current, copyTexts: copyTextRefs.current });

  // The titles' two weights, here and in the copy, for paint to reach without React.
  const titlesKey = segments.map((s) => s.label ?? "*").join("|");
  useLayoutEffect(() => {
    const grab = (parent: HTMLElement | null) => [...(parent?.children ?? [])].map((t) => ({ regular: t.querySelector<HTMLElement>(".glass-segmented__text:not([data-medium])"), medium: t.querySelector<HTMLElement>("[data-medium]") }));
    textRefs.current = grab(labelsRef.current);
    copyTextRefs.current = grab(copyInnerRef.current);
  }, [titlesKey, count]);

  const physics = useRef<SegmentedPhysics | null>(null);
  const frameRef = useRef(0);
  const pointer = useRef<number | null>(null);
  const controlHeight = heightOf(controlSize);
  const [size, setSize] = useState({ width: 0, height: controlHeight });
  const [hug, setHug] = useState<number | null>(null);
  const [maps, setMaps] = useState<SegmentedMaps | null>(null);
  const shapeRef = useRef<PaintShape>({ width: 0, height: 32, inset: 2, glass: null, copy: null, mapW: 1, mapH: 44 });
  const lastRef = useRef({ dims: [] as number[], weights: [] as number[], up: false, restW: 1, restH: 28 });
  const callbacks = useRef({ onChange, segments });
  useLayoutEffect(() => {
    callbacks.current = { onChange, segments };
  });

  useLayoutEffect(() => {
    if (!fixed) return;
    let live = true;
    document.fonts?.ready.then(() => live && setHug(fixedWidth(callbacks.current.segments)));
    return () => {
      live = false;
    };
  }, [fixed, titlesKey]);

  const edges = useMemo(() => segmentEdges(size.width, count), [size.width, count]);
  // Each segment's lens width when lifted: the widest's maps are scaled for a neighbour a point narrower.
  const liftedWidth = Math.max(0, ...edges.slice(1).map((e, i) => e - edges[i])) - 4 + LENS_LIFT_W;
  const mapH = LENS_LIFT_H + size.height - 4;

  useEffect(() => {
    if (!size.width) return;
    let live = true;
    segmentedMaps(Math.round(liftedWidth), mapH).then(
      (next) => live && setMaps(next),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [liftedWidth, mapH, size.width]);

  const geometry = useCallback((): SegmentedGeometry => {
    const rect = rootRef.current!.getBoundingClientRect();
    return { edges, height: controlHeight, left: rect.left, top: rect.top, inset: 2 };
  }, [edges, controlHeight]);

  const paintRest = useCallback(() => {
    if (physics.current || !size.width) return;
    paint(restFrame(geometry(), selectedRef.current, count), layers(), shapeRef.current, lastRef.current);
  }, [geometry, count, size.width]);

  useLayoutEffect(() => {
    shapeRef.current = { width: size.width, height: size.height, inset: 2, glass: maps ? glassFilterUrl(maps, scheme) : null, copy: maps ? copyFilterUrl(maps, scheme) : null, mapW: liftedWidth, mapH };
    lastRef.current.restW = Math.max(1, edges[1] - edges[0] - 4);
    lastRef.current.restH = size.height - 4;
    paintRest();
  }, [maps, scheme, size, liftedWidth, mapH, edges, disabled, paintRest]);

  useLayoutEffect(() => {
    if (maps && !disabled && size.width) return rehearse({ ...rehearsal(maps, scheme, shapeRef.current), near: rootRef.current });
  }, [maps, scheme, size, liftedWidth, mapH, disabled]);

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((s) => (s.width === r.width && s.height === controlHeight ? s : { width: r.width, height: controlHeight }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [controlHeight]);

  const drive = useCallback(() => {
    if (frameRef.current) return;
    const tick = (now: number) => {
      const sim = physics.current;
      if (!sim) {
        frameRef.current = 0;
        return;
      }
      const frame = sim.advance(now);
      const taken = sim.takeSelection();
      if (taken !== null && taken !== selectedRef.current) {
        selectedRef.current = taken;
        setOwn(taken);
        const value = callbacks.current.segments[taken]?.value;
        if (value !== undefined) callbacks.current.onChange?.(value);
      }
      paint(frame, layers(), shapeRef.current, lastRef.current);
      if (sim.settled) {
        physics.current = null;
        frameRef.current = 0;
        paintRest();
        return;
      }
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
  }, [paintRest]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    },
    [],
  );

  const enabledAt = useCallback((i: number) => !callbacks.current.segments[i]?.disabled, []);

  // A selection from outside slides, animation or none (UIKit's own): no lift.
  const slide = useCallback(
    (to: number) => {
      if (!size.width) {
        selectedRef.current = to;
        return;
      }
      physics.current ??= new SegmentedPhysics(geometry(), selectedRef.current, performance.now(), params(), enabledAt);
      physics.current.slideTo(to);
      selectedRef.current = to;
      drive();
    },
    [size.width, geometry, enabledAt, drive],
  );
  useLayoutEffect(() => {
    if (selected !== selectedRef.current && pointer.current === null) slide(selected);
  }, [selected, slide]);

  const select = (index: number) => {
    if (index === selectedRef.current || segments[index]?.disabled) return;
    setOwn(index);
    if (selection === undefined) slide(index);
    onChange?.(segments[index].value);
  };

  const handlers = disabled
    ? {}
    : {
        onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
          if (event.button !== 0 || pointer.current !== null) return;
          pointer.current = event.pointerId;
          touched();
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // Synthetic events have no pointer to capture.
          }
          physics.current ??= new SegmentedPhysics(geometry(), selectedRef.current, event.timeStamp, params(), enabledAt);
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
          const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
          if (!step && event.key !== "Home" && event.key !== "End") return;
          event.preventDefault();
          let next = selectedRef.current;
          if (step) {
            // Past the ends it wraps, as radio groups do; a disabled segment is skipped.
            for (let k = 0; k < count; k++) {
              next = (next + step + count) % count;
              if (!segments[next].disabled) break;
            }
          } else {
            const order = segments.map((_, i) => i).filter((i) => !segments[i].disabled);
            next = event.key === "Home" ? order[0] : order[order.length - 1];
          }
          select(next);
          rootRef.current?.querySelector<HTMLElement>(`[data-segment="${next}"]`)?.focus();
        },
      };

  const title = (segment: Segment<T>, set: "base" | "copy", i: number) => {
    const inLens = set === "copy";
    const body = segment.label ? segment.label : segment.icon;
    const icon = segment.label ? undefined : "";
    return (
      <span key={i} className="glass-segmented__title" data-off={segment.disabled ? "" : undefined} style={{ left: edges[i], width: edges[i + 1] - edges[i] }}>
        {inLens ? null : (
          <span className="glass-segmented__text" data-icon={icon} style={{ opacity: i === selected ? 0 : 1 }}>
            {body}
          </span>
        )}
        <span className="glass-segmented__text" data-medium="" data-icon={icon} style={{ opacity: inLens || i === selected ? 1 : 0 }}>
          {body}
        </span>
      </span>
    );
  };

  const box = SEGMENTED_BOX;
  return (
    <div
      ref={rootRef}
      id={id}
      className={`glass-segmented${className ? ` ${className}` : ""}`}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      data-scheme={scheme}
      data-disabled={disabled ? "" : undefined}
      style={{ ["--segmented-track" as string]: colors.track, ["--segmented-thumb" as string]: colors.thumb, ["--segmented-off" as string]: colors.off, color: colors.label, ["--segmented-height" as string]: `${controlHeight}px`, ...style, ...(fixed && hug !== null ? { width: hug } : null) }}
      {...handlers}
    >
      <span className="glass-segmented__track" aria-hidden="true" />
      <span ref={lensRef} className="glass-segmented__layer" aria-hidden="true" style={{ display: "none", width: liftedWidth + 2 * box.pad, height: mapH + 2 * box.pad, clipPath: `inset(${box.pad - 1}px round ${mapH / 2 + 1}px)` }} />
      <span ref={rimRef} className="glass-segmented__layer" aria-hidden="true" style={{ display: "none", width: liftedWidth + 2 * box.pad, height: mapH + 2 * box.pad, maskImage: maps ? `url(${maps.band})` : undefined, WebkitMaskImage: maps ? `url(${maps.band})` : undefined, maskSize: `${liftedWidth + 2 * box.pad + 2 * box.bleed}px ${mapH + 2 * box.pad + 2 * box.bleed}px`, maskPosition: `${-box.bleed}px ${-box.bleed}px`, WebkitMaskSize: `${liftedWidth + 2 * box.pad + 2 * box.bleed}px ${mapH + 2 * box.pad + 2 * box.bleed}px`, WebkitMaskPosition: `${-box.bleed}px ${-box.bleed}px` }} />
      <span ref={shadeRef} className="glass-segmented__layer" aria-hidden="true" style={{ display: "none", width: liftedWidth + 2 * box.shade, height: mapH + 2 * box.shade, backgroundImage: maps ? `url(${maps.shade[scheme]})` : undefined, backgroundSize: "100% 100%" }} />
      <span ref={fillRef} className="glass-segmented__fill" aria-hidden="true" style={{ width: Math.max(1, edges[1] - edges[0] - 4), height: size.height - 4, borderRadius: (size.height - 4) / 2 }} />
      <span ref={labelsRef} className="glass-segmented__labels" aria-hidden="true">
        {segments.map((segment, i) => title(segment, "base", i))}
      </span>
      <span ref={copyRef} className="glass-segmented__layer glass-segmented__copy" aria-hidden="true" style={{ mixBlendMode: scheme === "light" ? "multiply" : "screen", display: "none", width: liftedWidth + 2 * box.pad, height: mapH + 2 * box.pad, clipPath: `inset(${box.pad}px round ${mapH / 2}px)` }}>
        <span ref={copyInnerRef} className="glass-segmented__copy-inner" style={{ width: size.width, height: size.height, ["--segmented-height" as string]: `${controlHeight}px` }}>
          {segments.map((segment, i) => title(segment, "copy", i))}
        </span>
      </span>
      {segments.map((segment, i) => (
        <button
          key={i}
          type="button"
          role="radio"
          data-segment={i}
          aria-checked={i === selected}
          aria-label={segment["aria-label"] ?? segment.label}
          aria-disabled={disabled || segment.disabled || undefined}
          tabIndex={i === selected && !disabled ? 0 : -1}
          className="glass-segmented__radio"
          style={{ left: edges[i], width: edges[i + 1] - edges[i] }}
          onClick={() => !disabled && select(i)}
        />
      ))}
    </div>
  );
}
