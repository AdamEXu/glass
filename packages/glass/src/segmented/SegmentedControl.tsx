"use client";

import { type AriaAttributes, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type Rehearsal, rehearse, touched, WARM } from "../engine/warmup";
import { fallbackStyle } from "../internal/fallback";
import { useReducedMotion } from "../internal/media";
import { useGlassRender, useGlassSettings } from "../internal/settings";
import { now } from "../internal/testing";
import { copyFilterUrl, glassFilterUrl, LENS_LIFT_H, LENS_LIFT_W, MAP_SCALE, rimFilterUrl, SEGMENTED_BOX, type SegmentedMaps, segmentedMaps, setLensField } from "./lens";
import { restFrame, SEGMENTED_LIVE, type SegmentedFrame, type SegmentedGeometry, SegmentedPhysics, segmentEdges } from "./physics";

export const SEGMENTED_COLORS = {
  light: { track: "rgba(118, 118, 128, 0.12)", thumb: "rgb(255, 255, 255)", label: "#000", off: "rgba(134, 134, 134, 0.45)" },
  dark: { track: "rgba(118, 118, 128, 0.24)", thumb: "rgba(235, 235, 245, 0.3)", label: "#fff", off: "rgba(134, 134, 134, 0.45)" },
};

export type SegmentedItem<T extends string = string> = {
  value: T;
  /** With an icon too, iOS draws the label alone. */
  label?: string;
  icon?: ReactNode;
  disabled?: boolean;
  "aria-label"?: string;
};

export type SegmentedControlSize = "mini" | "small" | "regular" | "large" | "extraLarge";

export type SegmentedControlProps<T extends string = string> = AriaAttributes & {
  items: SegmentedItem<T>[];
  value?: T;
  defaultValue?: T;
  /** Runs after the lift that changes it, never mid-drag. */
  onValueChange?: (value: T) => void;
  /** mini, small and regular are 32 px tall, large and extraLarge 49; the font stays the same. */
  size?: SegmentedControlSize;
  /** As wide as the labels need instead of the space offered. */
  hug?: boolean;
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
  style?: CSSProperties;
};

const heightOf = (size: SegmentedControlSize | undefined) => (size === "large" || size === "extraLarge" ? 49 : 32);

/** Equal segments as wide as the widest needs: its title + 19 rounded up, an icon 35, at least 32. */
function hugWidth(items: SegmentedItem[], root: HTMLElement) {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return null;
  const { fontStyle, fontSize, fontFamily } = getComputedStyle(root);
  context.font = `${fontStyle} 400 ${fontSize} ${fontFamily}`;
  const need = items.map((s) => (s.label ? Math.ceil(context.measureText(s.label).width + 19) : s.icon ? 35 : 32));
  return Math.max(32, ...need) * items.length;
}

type Texts = { regular: HTMLElement | null; medium: HTMLElement | null }[];
type Layers = {
  fill: HTMLElement | null;
  standin?: HTMLElement | null;
  lens: HTMLElement | null;
  rim: HTMLElement | null;
  shade: HTMLElement | null;
  labels: HTMLElement | null;
  copy: HTMLElement | null;
  copyInner: HTMLElement | null;
  texts: Texts;
  copyTexts: Texts;
};

const capsuleHole = (W: number, H: number, cx: number, cy: number, w: number, h: number, sx: number, sy: number) => {
  // The lens's outline is a capsule of its unstretched size, scaled: its ends are ellipses.
  const ry = h / 2;
  const rx = Math.min(w / 2, (h / sy / 2) * sx);
  const f = (v: number) => v.toFixed(2);
  return `path(evenodd, "M0 0H${W}V${H}H0Z M${f(cx - w / 2 + rx)} ${f(cy - ry)}H${f(cx + w / 2 - rx)}A${f(rx)} ${f(ry)} 0 0 1 ${f(cx + w / 2 - rx)} ${f(cy + ry)}H${f(cx - w / 2 + rx)}A${f(rx)} ${f(ry)} 0 0 1 ${f(cx - w / 2 + rx)} ${f(cy - ry)}Z")`;
};

type PaintShape = { width: number; height: number; inset: number; glass: string | null; copy: string | null; mapW: number; mapH: number };
type Last = { dims: number[]; weights: number[]; restW: number; restH: number };

function paint(frame: SegmentedFrame, { fill, standin, lens, rim, shade, labels, copy, copyInner, texts, copyTexts }: Layers, shape: PaintShape, last: Last) {
  const { width: W, height: H, glass, copy: copyUrl, mapW, mapH } = shape;
  const cy = H / 2;
  const { x, width: w, height: h, sx, sy, glassLevel: level } = frame;
  const up = level > 0 && !!glass;
  const { pad, shade: shadePad } = SEGMENTED_BOX;
  // Everything but the fill is drawn from the lifted lens's box, scaled.
  const ssx = mapW ? w / mapW : 1;
  const ssy = mapH ? h / mapH : 1;
  const placed = (box: number) => `translate(${(x - mapW / 2 - box).toFixed(3)}px, ${(cy - mapH / 2 - box).toFixed(3)}px) scale(${ssx.toFixed(4)}, ${ssy.toFixed(4)})`;
  const frosted = level > 0 && !glass && !!standin;
  const thumb = `translate(${(x - last.restW / 2).toFixed(3)}px, ${(cy - last.restH / 2).toFixed(3)}px) scale(${(w / last.restW).toFixed(4)}, ${(h / last.restH).toFixed(4)})`;
  if (fill) {
    fill.style.transform = thumb;
    fill.style.opacity = up || frosted ? frame.fill.toFixed(3) : "1";
  }
  if (standin) {
    standin.style.display = frosted ? "" : "none";
    if (frosted) {
      standin.style.transform = thumb;
      standin.style.opacity = (1 - frame.fill).toFixed(3);
    }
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
      // The glass goes as the fill comes: its hairline lies outside the fill, which would not cover it.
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
    }
  }
  if (shade) {
    if (!up) {
      if (shade.style.display !== "none") shade.style.display = "none";
    } else {
      if (shade.style.display === "none") shade.style.display = "";
      shade.style.opacity = (1 - frame.fill).toFixed(3);
      shade.style.transform = placed(shadePad);
    }
  }
  // Under the glass the labels are a copy over it with a field of its own; the ones outside are cut around the lens.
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
    // In the lens every title is drawn as the selected one's, medium.
    if (copyTexts[i]?.medium) copyTexts[i].medium!.style.opacity = dim.toFixed(3);
  });
}

/** More frames than most rehearsals: the lens walks over the titles too. */
const WARM_FRAMES = 96;

function warmFrame(u: number, restW: number, restH: number): SegmentedFrame {
  // Four phases: lifting in place; moving across, stretched and off the pixel grid; held lifted; letting go.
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
  const texts: Texts = [];
  const copyTexts: Texts = [];
  for (const [parent, list] of [
    [labels, texts],
    [copyInner, copyTexts],
  ] as const) {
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
  const last: Last = { dims: [], weights: [], restW, restH };
  return {
    key: `segmented ${shape.glass}|${shape.copy}`,
    frames: WARM_FRAMES,
    build: () => root,
    frame(u, opaque, step) {
      const warm = warmFrame(u, restW, restH);
      paint(warm, layers, shape, last);
      const px = 1 / window.devicePixelRatio;
      // Round the lens: what a frame needs depends on what the clip lets through (the rim, the cut labels, the copy).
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
 * iOS's segmented control, as a `radiogroup`. The selection is white at rest; under a finger it lifts into clear glass that
 * refracts the track and whatever is behind it.
 */
export function SegmentedControl<T extends string = string>({
  items,
  value,
  defaultValue,
  onValueChange,
  size,
  hug = false,
  disabled = false,
  name,
  id,
  className,
  style,
  ...aria
}: SegmentedControlProps<T>) {
  const { scheme, tintAmount } = useGlassSettings();
  const render = useGlassRender();
  const live = render === "glass";
  const still = useReducedMotion();
  const colors = SEGMENTED_COLORS[scheme];
  const indexOf = useCallback((v: T | undefined) => Math.max(0, items.findIndex((s) => s.value === v)), [items]);
  const [own, setOwn] = useState(() => indexOf(value ?? defaultValue ?? items[0]?.value));
  const selected = value !== undefined ? indexOf(value) : own;
  /** As of now, not React's: the physics writes it at a lift-off. */
  const selectedRef = useRef(selected);
  const count = items.length;

  const rootRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const standinRef = useRef<HTMLSpanElement>(null);
  const lensRef = useRef<HTMLSpanElement>(null);
  const rimRef = useRef<HTMLSpanElement>(null);
  const shadeRef = useRef<HTMLSpanElement>(null);
  const labelsRef = useRef<HTMLSpanElement>(null);
  const copyRef = useRef<HTMLSpanElement>(null);
  const copyInnerRef = useRef<HTMLSpanElement>(null);
  const textRefs = useRef<Texts>([]);
  const copyTextRefs = useRef<Texts>([]);
  const layers = (): Layers => ({ fill: fillRef.current, standin: standinRef.current, lens: lensRef.current, rim: rimRef.current, shade: shadeRef.current, labels: labelsRef.current, copy: copyRef.current, copyInner: copyInnerRef.current, texts: textRefs.current, copyTexts: copyTextRefs.current });

  const titlesKey = items.map((s) => s.label ?? "*").join("|");
  useLayoutEffect(() => {
    const grab = (parent: HTMLElement | null) => [...(parent?.children ?? [])].map((t) => ({ regular: t.querySelector<HTMLElement>(".glass-segmented__text:not([data-medium])"), medium: t.querySelector<HTMLElement>("[data-medium]") }));
    textRefs.current = grab(labelsRef.current);
    copyTextRefs.current = grab(copyInnerRef.current);
  }, [titlesKey, count]);

  const physics = useRef<SegmentedPhysics | null>(null);
  const frameRef = useRef(0);
  const pointer = useRef<number | null>(null);
  const controlHeight = heightOf(size);
  const [box, setBox] = useState({ width: 0, height: controlHeight });
  const [hugged, setHugged] = useState<number | null>(null);
  const [loaded, setMaps] = useState<SegmentedMaps | null>(null);
  const maps = live ? loaded : null;
  const shapeRef = useRef<PaintShape>({ width: 0, height: 32, inset: 2, glass: null, copy: null, mapW: 1, mapH: 44 });
  const lastRef = useRef<Last>({ dims: [], weights: [], restW: 1, restH: 28 });
  const callbacks = useRef({ onValueChange, items });
  useLayoutEffect(() => {
    callbacks.current = { onValueChange, items };
  });

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!hug || !root) return;
    let live = true;
    const measure = () => live && setHugged(hugWidth(callbacks.current.items, root));
    measure();
    void document.fonts?.ready.then(measure);
    return () => {
      live = false;
    };
  }, [hug, titlesKey]);

  const edges = useMemo(() => segmentEdges(box.width, count), [box.width, count]);
  // Each segment's lifted lens: the widest's maps, scaled for a neighbour a point narrower.
  const liftedWidth = Math.max(0, ...edges.slice(1).map((e, i) => e - edges[i])) - 4 + LENS_LIFT_W;
  const mapH = LENS_LIFT_H + box.height - 4;

  useEffect(() => {
    if (!box.width || !live) return;
    let mounted = true;
    segmentedMaps(Math.round(liftedWidth), mapH).then(
      (next) => mounted && setMaps(next),
      () => undefined,
    );
    return () => {
      mounted = false;
    };
  }, [liftedWidth, mapH, box.width, live]);

  const geometry = useCallback((): SegmentedGeometry => {
    const rect = rootRef.current!.getBoundingClientRect();
    return { edges, height: controlHeight, left: rect.left, top: rect.top, inset: 2 };
  }, [edges, controlHeight]);

  const paintRest = useCallback(() => {
    if (physics.current || !box.width) return;
    paint(restFrame(geometry(), selectedRef.current, count), layers(), shapeRef.current, lastRef.current);
  }, [geometry, count, box.width]);

  useLayoutEffect(() => {
    shapeRef.current = { width: box.width, height: box.height, inset: 2, glass: maps ? glassFilterUrl(maps, scheme) : null, copy: maps ? copyFilterUrl(maps, scheme) : null, mapW: liftedWidth, mapH };
    lastRef.current.restW = Math.max(1, edges[1] - edges[0] - 4);
    lastRef.current.restH = box.height - 4;
    if (maps && !disabled && box.width) rehearse(rehearsal(maps, scheme, shapeRef.current));
    paintRest();
  }, [maps, scheme, box, liftedWidth, mapH, edges, disabled, paintRest]);

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setBox((s) => (s.width === r.width && s.height === controlHeight ? s : { width: r.width, height: controlHeight }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [controlHeight]);

  const drive = useCallback(() => {
    if (frameRef.current) return;
    const tick = (time: number) => {
      const sim = physics.current;
      if (!sim) {
        frameRef.current = 0;
        return;
      }
      const frame = sim.advance(time);
      const taken = sim.takeSelection();
      if (taken !== null && taken !== selectedRef.current) {
        selectedRef.current = taken;
        setOwn(taken);
        const next = callbacks.current.items[taken]?.value;
        if (next !== undefined) callbacks.current.onValueChange?.(next);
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

  const enabledAt = useCallback((i: number) => !callbacks.current.items[i]?.disabled, []);

  const slide = useCallback(
    (to: number) => {
      if (!box.width || still) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = 0;
        physics.current = null;
        selectedRef.current = to;
        paintRest();
        return;
      }
      physics.current ??= new SegmentedPhysics(geometry(), selectedRef.current, now(), SEGMENTED_LIVE, enabledAt);
      physics.current.slideTo(to);
      selectedRef.current = to;
      drive();
    },
    [box.width, geometry, enabledAt, drive, still, paintRest],
  );
  useLayoutEffect(() => {
    if (selected !== selectedRef.current && pointer.current === null) slide(selected);
  }, [selected, slide]);

  const select = (index: number) => {
    if (index === selectedRef.current || items[index]?.disabled) return;
    setOwn(index);
    if (value === undefined) slide(index);
    onValueChange?.(items[index].value);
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
          if (still) return;
          physics.current ??= new SegmentedPhysics(geometry(), selectedRef.current, event.timeStamp, SEGMENTED_LIVE, enabledAt);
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
          if (still) {
            const x = event.clientX - geometry().left;
            const at = edges.findIndex((edge, i) => i < count && x >= edge && x < edges[i + 1]);
            if (at >= 0) select(at);
            return;
          }
          physics.current?.input(event.timeStamp, event.clientX, event.clientY, "ended");
        },
        onPointerCancel: (event: PointerEvent<HTMLDivElement>) => {
          if (event.pointerId !== pointer.current) return;
          pointer.current = null;
          physics.current?.input(event.timeStamp, event.clientX, event.clientY, "cancelled");
        },
        onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
          const step = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[event.key];
          if (!step && event.key !== "Home" && event.key !== "End") return;
          event.preventDefault();
          const order = items.map((_, i) => i).filter((i) => !items[i].disabled);
          if (!order.length) return;
          let next = selectedRef.current;
          if (step) {
            // Past the ends it wraps, as radio groups do, skipping disabled segments.
            for (let k = 0; k < count; k++) {
              next = (next + step + count) % count;
              if (!items[next].disabled) break;
            }
          } else next = event.key === "Home" ? order[0] : order[order.length - 1];
          select(next);
          rootRef.current?.querySelector<HTMLElement>(`[data-segment="${next}"]`)?.focus();
        },
      };

  const title = (item: SegmentedItem<T>, inLens: boolean, i: number) => {
    const body = item.label ? item.label : item.icon ? <span className="glass-segmented__icon">{item.icon}</span> : null;
    return (
      <span key={i} className="glass-segmented__title" data-off={item.disabled ? "" : undefined} style={{ left: edges[i], width: edges[i + 1] - edges[i] }}>
        {inLens ? null : (
          <span className="glass-segmented__text" style={{ opacity: i === selected ? 0 : 1 }}>
            {body}
          </span>
        )}
        <span className="glass-segmented__text" data-medium="" style={{ opacity: inLens || i === selected ? 1 : 0 }}>
          {body}
        </span>
      </span>
    );
  };

  const { pad, bleed, shade } = SEGMENTED_BOX;
  const lensBox = { width: liftedWidth + 2 * pad, height: mapH + 2 * pad };
  const maskSize = `${lensBox.width + 2 * bleed}px ${lensBox.height + 2 * bleed}px`;
  return (
    <div
      {...aria}
      ref={rootRef}
      id={id}
      className={`glass-segmented${className ? ` ${className}` : ""}`}
      role="radiogroup"
      aria-disabled={disabled || undefined}
      data-scheme={scheme}
      data-disabled={disabled ? "" : undefined}
      style={{
        ["--segmented-track" as string]: colors.track,
        ["--segmented-thumb" as string]: colors.thumb,
        ["--segmented-off" as string]: colors.off,
        color: colors.label,
        ["--segmented-height" as string]: `${controlHeight}px`,
        ...style,
        ...(hug && hugged !== null ? { width: hugged } : null),
      }}
      {...handlers}
    >
      <span className="glass-segmented__track" aria-hidden="true" />
      <span ref={lensRef} className="glass-segmented__layer" aria-hidden="true" style={{ display: "none", ...lensBox, clipPath: `inset(${pad - 1}px round ${mapH / 2 + 1}px)` }} />
      <span
        ref={rimRef}
        className="glass-segmented__layer"
        aria-hidden="true"
        style={{
          display: "none",
          ...lensBox,
          maskImage: maps ? `url(${maps.band})` : undefined,
          WebkitMaskImage: maps ? `url(${maps.band})` : undefined,
          maskSize,
          maskPosition: `${-bleed}px ${-bleed}px`,
          WebkitMaskSize: maskSize,
          WebkitMaskPosition: `${-bleed}px ${-bleed}px`,
        }}
      />
      <span
        ref={shadeRef}
        className="glass-segmented__layer"
        aria-hidden="true"
        style={{ display: "none", width: liftedWidth + 2 * shade, height: mapH + 2 * shade, backgroundImage: maps ? `url(${maps.shade[scheme]})` : undefined, backgroundSize: "100% 100%" }}
      />
      {render === "frost" ? (
        <span
          ref={standinRef}
          className="glass-segmented__fill glass-segmented__standin"
          aria-hidden="true"
          style={{ display: "none", width: Math.max(1, edges[1] - edges[0] - 4), height: box.height - 4, borderRadius: (box.height - 4) / 2, ...fallbackStyle("frost", "clear", scheme, tintAmount, undefined, box.height - 4) }}
        />
      ) : null}
      <span ref={fillRef} className="glass-segmented__fill" aria-hidden="true" style={{ width: Math.max(1, edges[1] - edges[0] - 4), height: box.height - 4, borderRadius: (box.height - 4) / 2 }} />
      <span ref={labelsRef} className="glass-segmented__labels" aria-hidden="true">
        {items.map((item, i) => title(item, false, i))}
      </span>
      <span
        ref={copyRef}
        className="glass-segmented__layer glass-segmented__copy"
        aria-hidden="true"
        style={{ mixBlendMode: scheme === "light" ? "multiply" : "screen", display: "none", ...lensBox, clipPath: `inset(${pad}px round ${mapH / 2}px)` }}
      >
        <span ref={copyInnerRef} className="glass-segmented__copy-inner" style={{ width: box.width, height: box.height, ["--segmented-height" as string]: `${controlHeight}px` }}>
          {items.map((item, i) => title(item, true, i))}
        </span>
      </span>
      {items.map((item, i) => (
        <button
          key={i}
          type="button"
          role="radio"
          data-segment={i}
          aria-checked={i === selected}
          aria-label={item["aria-label"] ?? item.label}
          aria-disabled={disabled || item.disabled || undefined}
          tabIndex={i === selected && !disabled ? 0 : -1}
          className="glass-segmented__radio"
          style={{ left: edges[i], width: edges[i + 1] - edges[i] }}
          onClick={() => !disabled && select(i)}
        />
      ))}
      {name !== undefined && !disabled && items[selected] ? <input type="hidden" name={name} value={items[selected].value} /> : null}
    </div>
  );
}
