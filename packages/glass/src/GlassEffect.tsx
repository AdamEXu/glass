"use client";

import { type CSSProperties, type HTMLAttributes, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject, startTransition, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type ContainerApi, useGlassContainer } from "./container/context";
import {
  GLOW_SETTLE,
  glowBackground,
  glassShadow,
  glowLevel,
  type GlassTransition,
  type GlowTouch,
  localPoint,
  followStretch,
  type Motion,
  motion,
  NO_STRETCH,
  LABEL_EXPOSURE,
  pressCurves,
  pressGlow,
  pressScale,
  pressStretch,
  progress,
  scalarAt,
  setGlow,
  type Stretch,
} from "./container/motion";
import { parseColor } from "./engine/color";
import { type BakeApi, useBake } from "./engine/bake";
import { exposureFilter } from "./engine/colorSpace";
import { acquireMaps, promoteMaps } from "./engine/mapCache";
import type { Tail } from "./engine/shape";
import { asTintLayer, glassFilters, stagesFor } from "./engine/filter";
import type { MapPriority } from "./engine/mapBuilder";
import type { Margins, MaterialMaps } from "./engine/maps";
import type { MapRequest } from "./engine/rasterize";
import { fitMargins } from "./engine/viewportMargins";
import { touched } from "./engine/warmup";
import { useGlassSettings } from "./GlassProvider";
import { type Material, materialFor } from "./material";
import { type GroupApi, useGlassGroup } from "./group/GlassGroup";
import { NeutralBackdrop, SrgbBlend, useFilterSpace } from "./SrgbFilter";
import "./glass-effect.css";

/** SwiftUI `Glass`: `.regular`, `.clear`, or `.identity`, plus modifiers. */
export type Glass = {
  variant?: "regular" | "clear" | "identity";
  /** SwiftUI `.tint(_:)`. Any CSS color. */
  tint?: string;
  /** SwiftUI `.interactive()`. */
  interactive?: boolean;
};

/** The shape argument of `.glassEffect(_:in:)`. */
export type GlassShape =
  | { type: "capsule"; style?: CornerStyle }
  | { type: "circle" }
  | { type: "rect"; cornerRadius: number; style?: CornerStyle };

export type CornerStyle = "continuous" | "circular";

type GlassEffectProps = Omit<HTMLAttributes<HTMLDivElement>, "children" | "className" | "style" | "id"> & {
  /** SwiftUI `.glassEffectID(_:in:)`: matches this glass across changes in its container, for morphs. */
  id?: string;
  /** SwiftUI `.glassEffectUnion(id:namespace:)`: glass of one union id is drawn as one shape over their frames. */
  union?: string;
  /** SwiftUI `.glassEffectTransition(_:)`, when this glass appears in or leaves its container. */
  transition?: GlassTransition;
  /** Draw as glass of its own even inside a GlassEffectContainer. */
  standalone?: boolean;
  glass?: Glass;
  shape?: GlassShape;
  /** The size whose frost it takes (ShapeGeometry.frostSize). */
  frostSize?: number;
  /** A popover's tail on the shape (ShapeGeometry.tail). */
  tail?: Tail;
  /** The size whose tables draw it (ShapeGeometry.tableSize). */
  tableSize?: number;
  /** The lens's px per pt (ShapeGeometry.lensGrid). */
  lensGrid?: number;
  /** Draw in this material, not the one of its variant and the provider's settings. */
  material?: Material;
  /** How soon its maps are needed: "speculative" for glass prepared before it is shown (a closed menu). */
  need?: MapPriority;
  width: number;
  height: number;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /**
   * How far (pt) the filter layer reaches past the shape on every side. By
   * default MARGIN, cut back to the viewport; give a fixed value for glass that
   * moves or scales every frame, so its maps are not rebuilt as it does.
   */
  margin?: number;
  /**
   * Glass drawn scaled at times (a swell under a finger, a morph): its maps
   * stay whole images, which a scale resamples smoothly, rather than tiles,
   * which would show seams. Implied by a fixed `margin`.
   */
  scales?: boolean;
};

/**
 * The layer the filter runs on extends this far past the shape (pt), so the
 * outline and shadow outside the edge and the glow's reach from backdrop
 * just outside the glass are both rendered. Never past the viewport, though:
 * Chrome clips a backdrop-filter's input to it and then places the filter's
 * maps against the clipped box (glass near a screen edge, like a tab bar,
 * would refract shifted maps). See `useViewportMargins`.
 */
const MARGIN = 40;

/**
 * While a glass's maps for a new size build (off the main thread, a frame or
 * a few), the last ones are drawn scaled onto it: up to this factor per axis.
 * Past it (a bar turning from vertical to horizontal), no glass is drawn until
 * the new maps are in.
 */
const MAX_STALE_SCALE = 2;

/** Glass of its own smaller than this (pt) draws no shadow: under ~1.5% and only below it. */
const SHADOW_FROM = 80;

/**
 * Replica of SwiftUI `.glassEffect(glass, in: shape)` on a fixed-size frame.
 * Defaults match SwiftUI: regular glass in a capsule. Inside a
 * GlassEffectContainer its glass is drawn by the container, merged with the
 * other members'.
 */
export function GlassEffect(props: GlassEffectProps) {
  const container = useGlassContainer();
  return container && !props.standalone ? <ContainerMember {...props} container={container} /> : <StandaloneGlass {...props} />;
}

/** A member of a GlassEffectContainer: its content, laid out where its glass goes; the container draws the glass. */
function ContainerMember({
  id,
  union,
  transition = "matchedGeometry",
  glass = {},
  shape = { type: "capsule" },
  width,
  height,
  children,
  className,
  style,
  container,
  // (Standalone's own; the container sees to these.)
  standalone: _standalone,
  frostSize: _frostSize,
  tail: _tail,
  tableSize: _tableSize,
  material: _material,
  lensGrid: _lensGrid,
  need: _need,
  margin: _margin,
  scales: _scales,
  ...rest
}: GlassEffectProps & { container: ContainerApi }) {
  const autoId = useId();
  const memberId = id ?? autoId;
  const root = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const highlight = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const { scheme } = useGlassSettings();
  const radius = cornerRadius(shape, width, height);
  useLayoutEffect(() =>
    container.register(memberId, {
      shape,
      width,
      height,
      glass,
      union,
      transition,
      element: root.current!,
      content: content.current,
      highlight: highlight.current,
      children,
    }),
  );
  const press = usePressHandlers(
    !!glass.interactive,
    (down, event) => {
      if (down) {
        glow(root.current, over.current, width, height, event);
      }
      container.press(memberId, down);
    },
    (event) => {
      glow(root.current, over.current, width, height, event);
      container.lean(memberId, event.clientX, event.clientY);
    },
  );
  return (
    <div
      ref={root}
      className={`glass-effect glass-effect--member${className ? ` ${className}` : ""}`}
      data-variant={glass.variant ?? "regular"}
      style={{ width, height, borderRadius: radius, ...style }}
      {...withPress(rest, press)}
    >
      {glass.interactive ? <GlowLayer layerRef={highlight} radius={radius} width={width} height={height} /> : null}
      <div ref={content} className="glass-effect__content" style={{ color: scheme === "dark" ? "#fff" : "#000" }}>
        <NeutralBackdrop.Provider value={false}>{children}</NeutralBackdrop.Provider>
        {glass.interactive ? <GlowLayer layerRef={over} radius={radius} width={width} height={height} over /> : null}
      </div>
    </div>
  );
}

function StandaloneGlass({
  glass = {},
  shape = { type: "capsule" },
  width,
  height,
  children,
  className,
  style,
  frostSize,
  tail,
  tableSize,
  material: givenMaterial,
  lensGrid,
  need = "visible",
  margin,
  scales = false,
  standalone = false,
  ...rest
}: GlassEffectProps) {
  const variant = glass.variant ?? "regular";
  const radius = cornerRadius(shape, width, height);
  const { scheme, tintAmount } = useGlassSettings();
  const material = variant === "identity" ? null : (givenMaterial ?? materialFor(variant, scheme, tintAmount));
  // In a GlassGroup its glass is the group's to draw while the page scrolls, and its own the rest of the time. (Glass that
  // moves or scales, or casts a shadow, which must lie under its own glass, stays out.)
  // Glass over a backdrop that moves with it (a list row) is drawn once and scrolls with the page while at rest (engine/bake.ts).
  const givenBake = useBake();
  const bake = !standalone && margin === undefined && !scales && material ? givenBake : null;
  const group = useGlassGroup();
  const batched = !!group && !bake && !!material && !standalone && margin === undefined && !scales && !(variant === "regular" && Math.min(width, height) >= SHADOW_FROM);
  const continuous = shape.type !== "circle" && (shape.style ?? "continuous") === "continuous";
  const root = useRef<HTMLDivElement>(null);
  const measured = useViewportMargins(root, width, height, margin === undefined, !!bake);
  const margins = useMemo(
    () => (margin === undefined ? { top: measured.top, right: measured.right, bottom: measured.bottom, left: measured.left } : { top: margin, right: margin, bottom: margin, left: margin }),
    [margin, measured],
  );
  // Margins measured for another size (the render before they are re-measured) would rasterize maps for nothing.
  const stale = margin === undefined && (measured.width !== width || measured.height !== height);
  // A new space (the window moved to another display) builds new filters, under new ids.
  const filterId = `glass-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}-${useFilterSpace()}`;
  const tint = useMemo(() => (glass.tint ? parseColor(glass.tint) : null), [glass.tint]);
  const separateTint = !!tint && tint.a > 0;
  const prepared = useRef<(maps: ShownMaps) => void>(() => {});
  const interactive = !!glass.interactive && variant !== "identity";
  const highlight = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const press = usePress(root, over, width, height, interactive, batched ? group : null, bake);
  // Interactive glass is drawn scaled when pressed: whole maps, which a scale resamples smoothly.
  const shown = useMaterialMaps(stale ? null : material, width, height, radius, continuous, margins, margin === undefined && !scales && !interactive, prepared, tableSize, frostSize, tail, lensGrid, separateTint, need);
  const [groupReady, setGroupReady] = useState(false);
  useLayoutEffect(() => {
    if (!batched || !material || !root.current) return;
    return group.register({ element: root.current, material, shape: { width, height, radius, continuous, ...(frostSize === undefined ? null : { frostSize }) }, tint, ready: setGroupReady });
  }, [batched, group, material, width, height, radius, continuous, frostSize, tint]);
  useLayoutEffect(() => {
    if (batched) group.touch();
  });
  // Pressed, iOS draws the grown shape with the lens and rim of its resting size, in pt: scaling the resting
  // maps would scale the lens and the blur with it (bending lines much further in). So pressed glass has maps
  // of its own, at the pressed size with the resting size's tables, drawn while it is mostly grown (pressTo).
  const pressedScale = interactive ? pressScale(width, height) : 1;
  const preparedPressed = useRef<(maps: ShownMaps) => void>(() => {});
  const pressedShown = useMaterialMaps(
    interactive && !stale ? material : null,
    width * pressedScale,
    height * pressedScale,
    radius * pressedScale,
    continuous,
    margins,
    false,
    preparedPressed,
    tableSize ?? Math.min(width, height),
    undefined,
    tail && { side: tail.side, at: tail.at * pressedScale },
    lensGrid,
    separateTint,
    need,
  );
  const bakeHost = useRef<HTMLDivElement>(null);
  const shownExact = useRef(false);
  const bakeMaterial = useRef(material);
  bakeMaterial.current = material;
  useLayoutEffect(() => {
    if (!bake || !root.current || !bakeHost.current) return;
    return bake.register({
      element: root.current,
      host: bakeHost.current,
      layers: () => {
        const spans = shownExact.current ? [...root.current!.querySelectorAll<HTMLElement>(":scope > .glass-effect__layer:not(.glass-effect__layer--pressed)")] : [];
        if (!spans.length || root.current!.style.transform) return null;
        const shape = root.current!.getBoundingClientRect();
        const reach = Math.ceil(bakeMaterial.current?.outside ?? 8) + 2;
        return { box: spans[0].getBoundingClientRect(), filters: spans.map((span) => span.style.backdropFilter), reach: new DOMRect(shape.x - reach, shape.y - reach, shape.width + 2 * reach, shape.height + 2 * reach) };
      },
    });
  }, [bake]);
  useLayoutEffect(() => {
    if (bake) bake.touch();
  });
  const maps = shown?.maps ?? null;
  const stages = maps ? stagesFor(maps) : [];
  // Maps of another size (new ones still building) are drawn scaled onto this box, unless that would distort them far.
  const exact = !!shown && shown.width === width && shown.height === height && sameMargins(shown.margins, margins);
  shownExact.current = exact;
  const scaleX = shown ? width / shown.width : 1;
  const scaleY = shown ? height / shown.height : 1;
  const drawn = exact || (!!shown && [scaleX, scaleY].every((s) => s >= 1 / MAX_STALE_SCALE && s <= MAX_STALE_SCALE));
  // The filters, built (from a template shared by glass of the same maps) when maps arrive, in that task: each
  // glass's first load of its map images (~35 µs each) apart from the others'. They go in under new ids (inserting
  // into a filter the layers use invalidates them per element), and the layers move to them in one style change.
  const { defsHost, filterIds } = useFilterDefs(filterId, material, tint, shown, drawn, prepared);
  const pressedExact = !!pressedShown && pressedShown.width === width * pressedScale && pressedShown.height === height * pressedScale && sameMargins(pressedShown.margins, margins);
  const { defsHost: pressedDefsHost, filterIds: pressedFilterIds } = useFilterDefs(`${filterId}-pressed`, material, tint, pressedShown, pressedExact, preparedPressed);
  const layerBox: CSSProperties | null = !shown
    ? null
    : exact
      ? { top: -margins.top, right: -margins.right, bottom: -margins.bottom, left: -margins.left }
      : {
          left: -shown.margins.left,
          top: -shown.margins.top,
          width: shown.width + shown.margins.left + shown.margins.right,
          height: shown.height + shown.margins.top + shown.margins.bottom,
          transform: `scale(${scaleX}, ${scaleY})`,
          transformOrigin: `${shown.margins.left}px ${shown.margins.top}px`,
        };

  return (
    <div
      ref={root}
      className={`glass-effect${className ? ` ${className}` : ""}`}
      data-variant={variant}
      data-ready={material ? (exact && (!batched || groupReady) && (!interactive || pressedExact) ? "true" : "false") : "true"}
      data-batched={batched ? "true" : undefined}
      style={{ width, height, borderRadius: radius, ...(variant === "regular" && Math.min(width, height) >= SHADOW_FROM ? { boxShadow: glassShadow(Math.min(width, height), scheme) } : null), ...style }}
      {...withPress(rest, press)}
    >
      {material ? <div ref={defsHost} aria-hidden="true" className="glass-effect__defs" /> : null}
      {material && interactive ? <div ref={pressedDefsHost} aria-hidden="true" className="glass-effect__defs" /> : null}
      {bake ? <div ref={bakeHost} aria-hidden="true" className="glass-bake" /> : null}
      {material && shown && maps && drawn ? (
        <>
          {stages.map((stage) => (
            <span
              key={stage}
              aria-hidden="true"
              className="glass-effect__layer"
              data-stage={stage}
              style={{
                ...layerBox,
                backdropFilter: `url(#${filterIds}-${stage})`,
                WebkitBackdropFilter: `url(#${filterIds}-${stage})`,
              }}
            />
          ))}
        </>
      ) : null}
      {material && pressedShown && pressedExact
        ? stagesFor(pressedShown.maps).map((stage) => (
            <span
              key={`pressed-${stage}`}
              aria-hidden="true"
              className="glass-effect__layer glass-effect__layer--pressed"
              data-stage={stage}
              style={pressedLayerBox(pressedShown, width, height, pressedScale, pressedFilterIds, stage)}
            />
          ))
        : null}
      {interactive ? <GlowLayer layerRef={highlight} radius={radius} width={width} height={height} /> : null}
      {/* SwiftUI's primary label color on glass: black in light, white in dark. */}
      <div className="glass-effect__content" style={{ color: scheme === "dark" ? "#fff" : "#000" }}>
        <NeutralBackdrop.Provider value={false}>{children}</NeutralBackdrop.Provider>
        {interactive ? <GlowLayer layerRef={over} radius={radius} width={width} height={height} over /> : null}
      </div>
    </div>
  );
}

/**
 * The filters of `shown` maps, under `${filterId}-${version}-STAGE` in `defsHost` (the ones for maps still to
 * show are added by `prepared` as they arrive; the others go once these are up).
 */
function useFilterDefs(
  filterId: string,
  material: Material | null,
  tint: ReturnType<typeof parseColor> | null,
  shown: ShownMaps | null,
  drawn: boolean,
  preparedRef: RefObject<(maps: ShownMaps) => void>,
) {
  const filterIds = shown ? `${filterId}-${shown.version}` : filterId;
  const defsHost = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    preparedRef.current = (next) => {
      const host = defsHost.current;
      if (!host || !material) return;
      const { width: w, height: h, margins: m } = next;
      host.appendChild(glassFilters(`${filterId}-${next.version}`, material, next.maps, tint, w + m.left + m.right, h + m.top + m.bottom));
    };
  });
  useLayoutEffect(() => {
    const host = defsHost.current;
    if (!host) return;
    if (!(material && shown && drawn)) return void host.replaceChildren();
    const current = [...host.children].find((svg) => svg.firstElementChild?.id.startsWith(`${filterIds}-`));
    if (current) {
      for (const svg of [...host.children]) if (svg !== current) svg.remove();
    } else {
      const { width: w, height: h, margins: m } = shown;
      host.replaceChildren(glassFilters(filterIds, material, shown.maps, tint, w + m.left + m.right, h + m.top + m.bottom));
    }
  }, [material, shown, drawn, tint, filterIds]);
  return { defsHost, filterIds };
}

/**
 * A pressed-maps layer: the grown shape's maps drawn back down to the glass's own box (the glass element
 * carries the press scale, so at full press they land 1:1).
 */
function pressedLayerBox(shown: ShownMaps, width: number, height: number, scale: number, filterIds: string, stage: string): CSSProperties {
  const { margins: m } = shown;
  const grownX = (shown.width - width) / 2;
  const grownY = (shown.height - height) / 2;
  return {
    left: -m.left - grownX,
    top: -m.top - grownY,
    width: shown.width + m.left + m.right,
    height: shown.height + m.top + m.bottom,
    transform: `scale(${1 / scale})`,
    transformOrigin: `${m.left + shown.width / 2}px ${m.top + shown.height / 2}px`,
    backdropFilter: `url(#${filterIds}-${stage})`,
    WebkitBackdropFilter: `url(#${filterIds}-${stage})`,
  };
}

/**
 * `.interactive()` on glass of its own: pressed, it scales about its center
 * (its long side grows 16 pt, less on large glass) on iOS's press spring and
 * brightens; released, it springs back (container/motion.ts).
 */
function usePress(
  root: RefObject<HTMLDivElement | null>,
  over: RefObject<HTMLDivElement | null>,
  width: number,
  height: number,
  enabled: boolean,
  group: GroupApi | null,
  bake: BakeApi | null,
) {
  const state = useRef<PressState>({ pressed: false, motion: null, frame: 0, glow: { from: 0, at: 0 }, glowUntil: 0, stretch: NO_STRETCH, target: NO_STRETCH, velocity: { ...NO_STRETCH }, letGo: null, center: null, rested: null });
  useLayoutEffect(() => {
    state.current.rested = () => {
      setLifted(root.current, group, false);
      if (root.current) bake?.hold(root.current, false);
    };
  });
  useEffect(() => () => cancelAnimationFrame(state.current.frame), []);
  return usePressHandlers(
    enabled,
    (down, event) => {
      const st = state.current;
      if (down) {
        setLifted(root.current, group, true);
        if (root.current) bake?.hold(root.current, true);
        glow(root.current, over.current, width, height, event);
        // The resting center (the box less the stretch it still has), which the finger's pull is measured from.
        const rect = root.current?.getBoundingClientRect();
        st.center = rect ? { x: rect.left + rect.width / 2 - st.stretch.x, y: rect.top + rect.height / 2 - st.stretch.y } : null;
        st.letGo = null;
        if (st.center && event) st.target = pressStretch(width, height, event.clientX - st.center.x, event.clientY - st.center.y);
      } else {
        st.center = null;
        st.target = NO_STRETCH;
        // Let go, the lean goes back on the same spring as the swell, past rest with it.
        st.letGo = st.stretch;
        st.velocity = { ...NO_STRETCH };
      }
      pressTo(st, down, width, height, root.current);
    },
    (event) => {
      glow(root.current, over.current, width, height, event);
      const st = state.current;
      if (!st.pressed || !st.center) return;
      st.target = pressStretch(width, height, event.clientX - st.center.x, event.clientY - st.center.y);
      animatePress(st, width, height, root.current);
    },
  );
}

/** Pressed mid-scroll, glass in a group draws its own layers, and the group leaves it a hole. */
function setLifted(element: HTMLElement | null, group: GroupApi | null, lifted: boolean) {
  if (!element || !group) return;
  if (lifted) element.dataset.lifted = "true";
  else delete element.dataset.lifted;
  group.lift(element, lifted);
}

type PressHandlers = NonNullable<ReturnType<typeof usePressHandlers>>;

/** The caller's props on the glass's element, its own handlers running after the press's. */
function withPress(props: HTMLAttributes<HTMLDivElement>, press: PressHandlers | null): HTMLAttributes<HTMLDivElement> {
  if (!press) return props;
  const merged: Record<string, unknown> = { ...props };
  for (const [name, handler] of Object.entries(press) as [keyof PressHandlers, (event: never) => void][]) {
    const theirs = props[name] as ((event: never) => void) | undefined;
    merged[name] = theirs
      ? (event: never) => {
          handler(event);
          theirs(event);
        }
      : handler;
  }
  return merged;
}

type PressCallback = (down: boolean, event: { clientX: number; clientY: number } | null) => void;
type MoveCallback = (event: { clientX: number; clientY: number }) => void;

/**
 * Pointer and keyboard handlers for interactive glass, made once per element
 * and calling the latest callbacks (null when not interactive): a press
 * follows the finger (captured by the element it came down on, so a button
 * inside still gets its click) until it lifts; Space or Enter on something
 * focused inside presses from the center.
 */
function usePressHandlers(enabled: boolean, press: PressCallback, move: MoveCallback) {
  const latest = useRef({ press, move });
  const down = useRef(false);
  useLayoutEffect(() => {
    latest.current = { press, move };
  });
  const handlers = useMemo(
    () => ({
      onPointerDown(event: PointerEvent<HTMLDivElement>) {
        if (event.button !== 0) return;
        (event.target as Element).setPointerCapture?.(event.pointerId);
        touched();
        down.current = true;
        latest.current.press(true, event);
      },
      onPointerMove(event: PointerEvent<HTMLDivElement>) {
        if (down.current || event.buttons & 1) latest.current.move(event);
      },
      onPointerUp() {
        down.current = false;
        latest.current.press(false, null);
      },
      onPointerCancel() {
        down.current = false;
        latest.current.press(false, null);
      },
      onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        if ((event.key === " " || event.key === "Enter") && !event.repeat) latest.current.press(true, null);
      },
      onKeyUp(event: KeyboardEvent<HTMLDivElement>) {
        if (event.key === " " || event.key === "Enter") latest.current.press(false, null);
      },
    }),
    [],
  );
  return enabled ? handlers : null;
}

type PressState = {
  pressed: boolean;
  motion: Motion<number> | null;
  frame: number;
  glow: { from: number; at: number };
  /** When the glow settles (ms, performance.now()). */
  glowUntil: number;
  /** The lean toward a finger off the glass (pressStretch), and where it is heading. */
  stretch: Stretch;
  target: Stretch;
  /** How fast it's leaning (pt/s). */
  velocity: Stretch;
  /** Its lean when the finger lifted, while that goes back. */
  letGo: Stretch | null;
  /** The glass's resting center on screen while pressed (px). */
  center: { x: number; y: number } | null;
  /** Called when a released press has fully come to rest. */
  rested: (() => void) | null;
};

/**
 * One of a press's two layers of light (container/motion.ts pressGlow), which only exist while it is up (`data-glowing`). Under the content: most of the exposure. Over it: the
 * label's share of the exposure, and the spot, which on a P3 display is blended in sRGB like iOS (white at alpha over saturated glass is far off blended in P3). The layer carries a
 * container's transform; what's inside it, the opacity.
 */
function GlowLayer({ layerRef, radius, width, height, over = false }: { layerRef: RefObject<HTMLDivElement | null>; radius: number; width: number; height: number; over?: boolean }) {
  const space = useFilterSpace();
  const { scheme } = useGlassSettings();
  const { g, s, t } = pressGlow(width, height, scheme);
  const exposure = useMemo(() => `url(#${over ? exposureFilter(0, 0, t * LABEL_EXPOSURE, space) : exposureFilter(g, s, t * (1 - LABEL_EXPOSURE), space)})`, [over, g, s, t, space]);
  return (
    <div ref={layerRef} aria-hidden="true" className={`glass-effect__highlight${over ? " glass-effect__highlight--over" : ""}`} style={{ borderRadius: radius }}>
      <div className="glass-effect__exposure" style={{ backdropFilter: exposure, WebkitBackdropFilter: exposure }} />
      {over ? (
        <SrgbBlend active={space === "p3"} live>
          <div className="glass-effect__glow" />
        </SrgbBlend>
      ) : null}
    </div>
  );
}

const glowOf = (layer: HTMLElement) => layer.querySelector<HTMLElement>(".glass-effect__glow")!;
const glowBackgrounds = new WeakMap<HTMLElement, string>();

/** The spot, for the finger at `event` (null: a press from the center). */
function glow(root: HTMLElement | null, over: HTMLElement | null, width: number, height: number, event: { clientX: number; clientY: number } | null) {
  if (!root || !over) return;
  const at: GlowTouch = event ? localPoint(root, width, height, event.clientX, event.clientY) : null;
  const element = glowOf(over);
  const background = glowBackground(width, height, at);
  if (glowBackgrounds.get(element) !== background) {
    element.style.background = background;
    glowBackgrounds.set(element, background);
  }
}

/** Press (or release) glass drawn by `element`, animating its scale and glow until they rest. */
function pressTo(state: PressState, down: boolean, width: number, height: number, element: HTMLElement | null) {
  const full = pressScale(width, height);
  if (state.pressed === down) return;
  const start = performance.now();
  const curves = pressCurves(width, height);
  state.motion = motion(scalarAt(state.motion, state.pressed ? full : 1, start), down ? full : 1, down ? curves.press : curves.release, start);
  state.glow = { from: glowLevel(state.pressed, start - state.glow.at, state.glow.from), at: start };
  state.glowUntil = start + (down ? GLOW_SETTLE.press : GLOW_SETTLE.release);
  state.pressed = down;
  animatePress(state, width, height, element);
}

/**
 * Run the press until scale, glow and stretch rest. Mostly grown (past the geometric middle of its scale), the
 * glass draws its pressed maps (`data-lens`, glass-effect.css), which the scale then takes to 1:1.
 */
function animatePress(state: PressState, width: number, height: number, element: HTMLElement | null) {
  // Already running: the next frame reads the new target. (Restarting on every pointer move would step the
  // stretch by ~0 ms each time, so it only caught up once the finger stopped.)
  if (state.frame) return;
  const full = pressScale(width, height);
  let last = performance.now();
  const step = () => {
    const now = performance.now();
    // (Past its end a spring is where it's going: 0.999995 would stay on the element for good, and glass with a transform can't go back to being baked.)
    const s = state.motion && now < state.motion.end ? scalarAt(state.motion, state.pressed ? full : 1, now) : state.pressed ? full : 1;
    const { stretch: followed, settled } = followStretch(state.stretch, state.target, state.velocity, now - last);
    last = now;
    const running = !!state.motion && now < state.motion.end;
    const back = state.letGo && running ? 1 - progress(state.motion!.curve, now - state.motion!.start) : 0;
    state.stretch = state.letGo ? { x: state.letGo.x * back, y: state.letGo.y * back, width: state.letGo.width * back, height: state.letGo.height * back } : followed;
    const near = state.letGo ? !running : settled;
    if (element) {
      const { x, y, width: dw, height: dh } = state.stretch;
      const still = s === 1 && x === 0 && y === 0 && dw === 0 && dh === 0;
      element.style.transform = still ? "" : `translate(${x}px, ${y}px) scale(${s + dw / width}, ${s + dh / height})`;
      const lens = s > Math.sqrt(full) ? "pressed" : "";
      if ((element.dataset.lens ?? "") !== lens) element.dataset.lens = lens;
      setGlow(element, glowLevel(state.pressed, now - state.glow.at, state.glow.from));
    }
    state.frame = (state.motion && now < state.motion.end) || now < state.glowUntil || !near ? requestAnimationFrame(step) : 0;
    if (state.motion && now >= state.motion.end) state.motion = null;
    if (!state.frame && !state.pressed) state.rested?.();
  };
  step();
}

const FULL_MARGINS: Margins = { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN };

/** MARGIN on each side, cut back to the viewport edge (whole pt). Re-measured after every render, on resize, and when scrolling ends. */
function useViewportMargins(ref: RefObject<HTMLElement | null>, width: number, height: number, enabled = true, fullHeight = false): Margins & { width?: number; height?: number } {
  const [margins, setMargins] = useState<Margins & { width?: number; height?: number }>(FULL_MARGINS);
  useLayoutEffect(() => {
    if (!enabled) return;
    const measure = () => {
      const element = ref.current;
      // Glass being scaled or shifted (a tab bar's platter under a finger) keeps the margins of its resting box:
      // measuring the transformed box would rebuild its maps every frame.
      if (!element) return;
      if (element.style.transform) {
        // (Keep the margins, now for this size.)
        setMargins((last) => (last.width === width && last.height === height ? last : { ...last, width, height }));
        return;
      }
      const fit = fitMargins(element.getBoundingClientRect(), MARGIN);
      // (Baked, it isn't clipped by the viewport as it moves, and its filters aren't rebuilt when it stops.)
      const next = { ...fit, ...(fullHeight ? { top: MARGIN, bottom: MARGIN } : null), width, height };
      setMargins((last) =>
        last.top === next.top && last.right === next.right && last.bottom === next.bottom && last.left === next.left && last.width === width && last.height === height
          ? last
          : next,
      );
    };
    measure();
    // A resize also re-lays out the page (a tab bar moving to its new place): measure once that has landed,
    // not the old box against the new viewport (each margin rasterizes the maps anew, ~0.1-0.8 s).
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => (frame = requestAnimationFrame(measure)));
    };
    window.addEventListener("resize", later);
    // Scrolled (in a scroller of its own, say) to where it was cut back: all of it, now it's at rest. Never less: past an edge, it's only clipped.
    const scrolled = () => {
      const element = ref.current;
      if (!element || element.style.transform) return;
      const fit = fitMargins(element.getBoundingClientRect(), MARGIN);
      setMargins((last) => (fit.top > last.top || fit.right > last.right || fit.bottom > last.bottom || fit.left > last.left ? { top: Math.max(fit.top, last.top), right: Math.max(fit.right, last.right), bottom: Math.max(fit.bottom, last.bottom), left: Math.max(fit.left, last.left), width, height } : last));
    };
    window.addEventListener("scrollend", scrolled, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", later);
      window.removeEventListener("scrollend", scrolled, { capture: true });
    };
  });
  return margins;
}

/** Maps as drawn, with the size and margins they were built for. */
type ShownMaps = { maps: MaterialMaps; width: number; height: number; margins: Margins; version: number };

let nextVersion = 1;

const sameMargins = (a: Margins, b: Margins) => a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left;

/** The latest maps ready for this glass: for its current size once built, else the last ones it had. */
function useMaterialMaps(
  material: Material | null,
  width: number,
  height: number,
  radius: number,
  continuous: boolean,
  margins: Margins,
  tiled: boolean,
  /** Called with maps as they arrive, before they are shown. */
  prepare: RefObject<(maps: ShownMaps) => void>,
  /** Draw with the tables of this size (ShapeGeometry.tableSize). */
  tableSize?: number,
  /** Take the frost of this size (ShapeGeometry.frostSize). */
  frostSize?: number,
  tail?: Tail,
  lensGrid?: number,
  tintLayer = false,
  need: MapPriority = "visible",
): ShownMaps | null {
  const [shown, setShown] = useState<ShownMaps | null>(null);
  const held = useRef<{ material: Material; request: MapRequest } | null>(null);
  const needNow = useRef(need);
  useLayoutEffect(() => {
    needNow.current = need;
    if (need === "visible" && held.current) promoteMaps(held.current.material, held.current.request);
  }, [need]);

  useEffect(() => {
    if (!material) return;
    let cancelled = false;
    const resolution = Math.max(1, Math.round(window.devicePixelRatio || 1));
    const shape = { width, height, radius, continuous, ...(tableSize === undefined ? null : { tableSize }), ...(frostSize === undefined ? null : { frostSize }), ...(tail ? { tail } : null), ...(lensGrid ? { lensGrid } : null) };
    const request = { shape, margins, resolution, tiled };
    held.current = { material, request };
    const release = acquireMaps(material, request, (maps) => {
      if (cancelled) return;
      const next = { maps: tintLayer ? asTintLayer(maps) : maps, width, height, margins, version: nextVersion++ };
      prepare.current(next);
      // A transition: rendered in slices between frames (the old maps stay up meanwhile).
      startTransition(() => setShown(next));
    }, needNow.current);
    return () => {
      cancelled = true;
      held.current = null;
      release();
    };
  }, [material, width, height, radius, continuous, margins, tiled, prepare, tableSize, frostSize, tail?.side, tail?.at, lensGrid, tintLayer]); // eslint-disable-line react-hooks/exhaustive-deps

  return shown;
}

function cornerRadius(shape: GlassShape, width: number, height: number): number {
  switch (shape.type) {
    case "capsule":
    case "circle":
      return Math.min(width, height) / 2;
    case "rect":
      return Math.min(shape.cornerRadius, width / 2, height / 2);
  }
}
