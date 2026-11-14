"use client";

import { type CSSProperties, type HTMLAttributes, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref, type RefObject, startTransition, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type ContainerApi, useGlassContainer } from "./container-context";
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
} from "../motion/motion";
import { parseColor } from "../engine/color";
import { type BakeApi, useBake } from "../engine/bake";
import { exposureFilter } from "../engine/colorSpace";
import { acquireMaps } from "../engine/mapCache";
import type { Tail } from "../engine/shape";
import { glassFilters, stagesFor } from "../engine/filter";
import type { Margins, MaterialMaps } from "../engine/maps";
import { fitMargins } from "../engine/viewportMargins";
import { touched } from "../engine/warmup";
import { type GlassRender, useGlassRender, useGlassSettings, useMaterial } from "./settings";
import { useReducedMotion } from "./media";
import { FallbackGlow, fallbackStyle } from "./fallback";
import type { Material } from "../material";
import { type GroupApi, useGlassGroup } from "../group/GlassGroup";
import { globalId } from "./ids";
import { useBackdropRootWarning } from "./backdrop-root";
import { SrgbBlend, useFilterSpace } from "./srgb";
import { now as clock } from "./testing";

export type Glass = {
  variant?: "regular" | "clear" | "identity";
  /** Any CSS color. */
  tint?: string;
  interactive?: boolean;
};

export type GlassShape =
  | { type: "capsule"; style?: CornerStyle }
  | { type: "circle" }
  | { type: "rect"; cornerRadius: number; style?: CornerStyle };

export type CornerStyle = "continuous" | "circular";

type GlassEffectProps = Omit<HTMLAttributes<HTMLDivElement>, "children" | "className" | "style" | "id"> & {
  /** SwiftUI `.glassEffectID(_:in:)`: matches this glass across changes in its container, for morphs. */
  id?: string;
  /** The DOM id: `id` is the glass's identity in its container. */
  elementId?: string;
  /** SwiftUI `.glassEffectUnion(id:namespace:)`. */
  union?: string;
  /** SwiftUI `.glassEffectTransition(_:)`. */
  transition?: GlassTransition;
  /** Draw as glass of its own even inside a GlassEffectContainer. */
  standalone?: boolean;
  glass?: Glass;
  shape?: GlassShape;
  /** See ShapeGeometry.frostSize. */
  frostSize?: number;
  tail?: Tail;
  /** See ShapeGeometry.tableSize. */
  tableSize?: number;
  /** See ShapeGeometry.lensGrid. */
  lensGrid?: number;
  material?: Material;
  width: number;
  height: number;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /**
   * pt the filter layer reaches past the shape. The default is cut back to the
   * viewport; give a fixed value for glass that moves or scales every frame, so
   * its maps are not rebuilt as it does.
   */
  margin?: number;
  /**
   * For glass drawn scaled at times: keeps its maps whole images, since scaled
   * tiles show seams. Implied by a fixed `margin`.
   */
  scales?: boolean;
  /** Axes sized by the element's own layout: the measured size comes in as width/height and is not written back. */
  autoWidth?: boolean;
  autoHeight?: boolean;
  /** For a size that follows the layout: maps are rebuilt once it holds still, the last ones stretched meanwhile. */
  settle?: boolean;
  rootRef?: Ref<HTMLDivElement>;
};

/**
 * Never past the viewport: Chrome clips a backdrop-filter's input to it and
 * then places the filter's maps against the clipped box, so glass near a
 * screen edge would refract shifted maps.
 */
const MARGIN = 40;

/** While maps for a new size build, the old ones are drawn scaled up to this factor per axis; past it, nothing is drawn. */
const MAX_STALE_SCALE = 2;

/** Below this size (pt) iOS's shadow is under ~1.5%, so none is drawn. */
const SHADOW_FROM = 80;

/**
 * SwiftUI `.glassEffect(glass, in: shape)` on a fixed-size frame. Inside a
 * GlassEffectContainer the container draws its glass, merged with the other
 * members'.
 */
export function GlassEffect(props: GlassEffectProps) {
  const container = useGlassContainer();
  const render = useGlassRender();
  const member = !!container && !props.standalone && (render === "glass" || render === "pending");
  return member ? <ContainerMember {...props} container={container} render={render} /> : <StandaloneGlass {...props} render={render} />;
}

const isSized = (width: number, height: number) => width > 0 && height > 0;

/** Glass sized by its layout has no size until measured, and its first paint (the server's too) still needs round ends. */
function radiusOf(shape: GlassShape, width: number, height: number): number {
  if (isSized(width, height)) return cornerRadius(shape, width, height);
  return shape.type === "rect" ? shape.cornerRadius : 9999;
}

const boxSize = (width: number, height: number, autoWidth: boolean, autoHeight: boolean): CSSProperties => ({ ...(autoWidth ? null : { width }), ...(autoHeight ? null : { height }) });

function useRootRef(root: RefObject<HTMLDivElement | null>, extra: Ref<HTMLDivElement> | undefined) {
  return useCallback(
    (element: HTMLDivElement | null) => {
      root.current = element;
      if (typeof extra === "function") extra(element);
      else if (extra) extra.current = element;
    },
    [root, extra],
  );
}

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
  render,
  elementId,
  autoWidth = false,
  autoHeight = false,
  rootRef,
  settle: _settle,
  standalone: _standalone,
  frostSize: _frostSize,
  tail: _tail,
  tableSize: _tableSize,
  material: _material,
  lensGrid: _lensGrid,
  margin: _margin,
  scales: _scales,
  ...rest
}: GlassEffectProps & { container: ContainerApi; render: GlassRender }) {
  const autoId = useId();
  const memberId = id ?? autoId;
  const root = useRef<HTMLDivElement>(null);
  const setRoot = useRootRef(root, rootRef);
  const content = useRef<HTMLDivElement>(null);
  const highlight = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const { scheme } = useGlassSettings();
  const radius = radiusOf(shape, width, height);
  const registered = render === "glass" && isSized(width, height);
  useLayoutEffect(() => {
    if (!registered) return;
    return container.register(memberId, {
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
    });
  });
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
      ref={setRoot}
      id={elementId}
      className={`glass-effect glass-effect--member${className ? ` ${className}` : ""}`}
      data-variant={glass.variant ?? "regular"}
      style={{ ...boxSize(width, height, autoWidth, autoHeight), borderRadius: radius, ...style }}
      {...withPress(rest, press)}
    >
      {glass.interactive ? <GlowLayer layerRef={highlight} radius={radius} width={width} height={height} /> : null}
      <div ref={content} className="glass-effect__content" style={{ color: labelColor(scheme) }}>
        {children}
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
  margin,
  scales = false,
  standalone = false,
  elementId,
  autoWidth = false,
  autoHeight = false,
  settle = false,
  rootRef,
  render,
  id: _id,
  union: _union,
  transition: _transition,
  ...rest
}: GlassEffectProps & { render: GlassRender }) {
  const variant = glass.variant ?? "regular";
  const radius = radiusOf(shape, width, height);
  const { scheme, tintAmount } = useGlassSettings();
  const live = render === "glass";
  const measuredMaterial = useMaterial(givenMaterial || !live ? "identity" : variant, scheme, tintAmount);
  const material = variant === "identity" || !live ? null : (givenMaterial ?? measuredMaterial);
  const loading = render === "pending" || (live && variant !== "identity" && !material);
  const still = useReducedMotion();
  // Glass that moves or scales is never batched or baked, and glass with a shadow (which must lie under its own glass) is never batched.
  const givenBake = useBake();
  const bake = !standalone && margin === undefined && !scales && material ? givenBake : null;
  const group = useGlassGroup();
  const batched = !!group && !bake && !!material && !standalone && margin === undefined && !scales && !(variant === "regular" && Math.min(width, height) >= SHADOW_FROM);
  const continuous = shape.type !== "circle" && (shape.style ?? "continuous") === "continuous";
  const root = useRef<HTMLDivElement>(null);
  const setRoot = useRootRef(root, rootRef);
  useBackdropRootWarning(root);
  const measured = useViewportMargins(root, width, height, margin === undefined, !!bake);
  const margins = useMemo(
    () => (margin === undefined ? { top: measured.top, right: measured.right, bottom: measured.bottom, left: measured.left } : { top: margin, right: margin, bottom: margin, left: margin }),
    [margin, measured],
  );
  // Margins measured for another size (before they are re-measured) would rasterize maps for nothing.
  const stale = margin === undefined && (measured.width !== width || measured.height !== height);
  // A new filter space (the window moved to another display) needs new filters, under new ids.
  const filterId = globalId(`glass-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}-${useFilterSpace()}`);
  const tint = useMemo(() => (glass.tint ? parseColor(glass.tint) : null), [glass.tint]);
  const prepared = useRef<(maps: ShownMaps) => void>(() => {});
  const interactive = !!glass.interactive && variant !== "identity";
  const highlight = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const press = usePress(root, over, width, height, interactive, batched ? group : null, bake, still);
  const request = useSettledRequest(width, height, margins, stale, settle);
  const mapWidth = request?.width ?? width;
  const mapHeight = request?.height ?? height;
  const mapMargins = request?.margins ?? margins;
  // Interactive glass is drawn scaled when pressed: whole maps, since scaled tiles show seams.
  const shown = useMaterialMaps(
    request ? material : null,
    mapWidth,
    mapHeight,
    cornerRadius(shape, mapWidth, mapHeight),
    continuous,
    mapMargins,
    margin === undefined && !scales && !interactive,
    prepared,
    tableSize,
    frostSize,
    tail,
    lensGrid,
  );
  const [groupReady, setGroupReady] = useState(false);
  useLayoutEffect(() => {
    if (!batched || !material || !root.current) return;
    return group.register({ element: root.current, material, shape: { width, height, radius, continuous, ...(frostSize === undefined ? null : { frostSize }) }, tint, ready: setGroupReady });
  }, [batched, group, material, width, height, radius, continuous, frostSize, tint]);
  useLayoutEffect(() => {
    if (batched) group.touch();
  });
  // iOS draws pressed glass with the lens and rim of its resting size, in pt: scaling the resting maps would scale
  // the lens and blur too. So pressed glass has maps of its own, at the pressed size with the resting size's tables.
  const pressing = interactive && !still;
  const pressedScale = pressing ? pressScale(width, height) : 1;
  const requestScale = pressing && request ? pressScale(mapWidth, mapHeight) : pressedScale;
  const preparedPressed = useRef<(maps: ShownMaps) => void>(() => {});
  const pressedShown = useMaterialMaps(
    pressing && request ? material : null,
    mapWidth * requestScale,
    mapHeight * requestScale,
    cornerRadius(shape, mapWidth, mapHeight) * requestScale,
    continuous,
    mapMargins,
    false,
    preparedPressed,
    tableSize ?? Math.min(mapWidth, mapHeight),
    undefined,
    tail && { side: tail.side, at: tail.at * requestScale },
    lensGrid,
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
  const exact = !!shown && shown.width === width && shown.height === height && sameMargins(shown.margins, margins);
  shownExact.current = exact;
  const scaleX = shown ? width / shown.width : 1;
  const scaleY = shown ? height / shown.height : 1;
  const drawn = exact || (!!shown && (settle || [scaleX, scaleY].every((s) => s >= 1 / MAX_STALE_SCALE && s <= MAX_STALE_SCALE)));
  // New filters go in under new ids, since inserting into a filter the layers use invalidates them per element;
  // the layers then move to them in one style change.
  const { defsHost, filterIds } = useFilterDefs(filterId, material, tint, shown, drawn, prepared);
  const pressedExact = !!pressedShown && pressedShown.width === width * pressedScale && pressedShown.height === height * pressedScale && sameMargins(pressedShown.margins, margins);
  const fallback = render === "frost" || render === "opaque" ? fallbackStyle(render, variant, scheme, tintAmount, glass.tint, Math.min(width, height)) : null;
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
      ref={setRoot}
      id={elementId}
      className={`glass-effect${className ? ` ${className}` : ""}`}
      data-variant={variant}
      data-ready={material ? (exact && (!batched || groupReady) && (!pressing || pressedExact) ? "true" : "false") : loading ? "false" : "true"}
      data-batched={batched ? "true" : undefined}
      data-fallback={live || render === "pending" ? undefined : render}
      style={{
        ...boxSize(width, height, autoWidth, autoHeight),
        borderRadius: radius,
        ...(variant === "regular" && render !== "none" && Math.min(width, height) >= SHADOW_FROM ? { boxShadow: glassShadow(Math.min(width, height), scheme) } : null),
        ...style,
      }}
      {...withPress(rest, press)}
    >
      {material ? <div ref={defsHost} aria-hidden="true" className="glass-effect__defs" /> : null}
      {material && interactive ? <div ref={pressedDefsHost} aria-hidden="true" className="glass-effect__defs" /> : null}
      {bake ? <div ref={bakeHost} aria-hidden="true" className="glass-bake" /> : null}
      {fallback ? <span aria-hidden="true" className="glass-fallback" style={fallback} /> : null}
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
      {interactive && live ? <GlowLayer layerRef={highlight} radius={radius} width={width} height={height} /> : null}
      <div className="glass-effect__content" style={{ color: labelColor(scheme) }}>
        {children}
        {interactive && live ? <GlowLayer layerRef={over} radius={radius} width={width} height={height} over /> : interactive && fallback ? <FallbackGlow layerRef={over} radius={radius} /> : null}
      </div>
    </div>
  );
}

const SETTLE_AFTER = 120;

type MapRequest = { width: number; height: number; margins: Margins };

/**
 * What maps are built for, null while margins are stale or there is no size yet. With `settle`, the first request goes
 * out at once and later ones once the size and margins hold still.
 */
function useSettledRequest(width: number, height: number, margins: Margins, stale: boolean, settle: boolean): MapRequest | null {
  const current = useMemo(() => ({ width, height, margins }), [width, height, margins]);
  const [settled, setSettled] = useState<MapRequest | null>(null);
  const usable = !stale && isSized(width, height);
  useEffect(() => {
    if (!settle || !usable || current === settled) return;
    if (!settled) return void setSettled(current);
    const timer = setTimeout(() => setSettled(current), SETTLE_AFTER);
    return () => clearTimeout(timer);
  }, [settle, usable, current, settled]);
  if (!settle) return usable ? current : null;
  return settled ?? (usable ? current : null);
}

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

/** Drawn back down to the glass's own box: the element carries the press scale, so at full press the maps land 1:1. */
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

function usePress(
  root: RefObject<HTMLDivElement | null>,
  over: RefObject<HTMLDivElement | null>,
  width: number,
  height: number,
  enabled: boolean,
  group: GroupApi | null,
  bake: BakeApi | null,
  still: boolean,
) {
  const state = useRef<PressState>({ pressed: false, still, motion: null, frame: 0, glow: { from: 0, at: 0 }, glowUntil: 0, stretch: NO_STRETCH, target: NO_STRETCH, velocity: { ...NO_STRETCH }, letGo: null, center: null, rested: null });
  state.current.still = still;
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
        // The pull is measured from the resting center: the box less the stretch it still has.
        const rect = root.current?.getBoundingClientRect();
        st.center = rect ? { x: rect.left + rect.width / 2 - st.stretch.x, y: rect.top + rect.height / 2 - st.stretch.y } : null;
        st.letGo = null;
        if (st.center && event && !st.still) st.target = pressStretch(width, height, event.clientX - st.center.x, event.clientY - st.center.y);
      } else {
        st.center = null;
        st.target = NO_STRETCH;
        // On release the lean returns on the release spring, overshooting with the swell.
        st.letGo = st.stretch;
        st.velocity = { ...NO_STRETCH };
      }
      pressTo(st, down, width, height, root.current);
    },
    (event) => {
      glow(root.current, over.current, width, height, event);
      const st = state.current;
      if (!st.pressed || !st.center || st.still) return;
      st.target = pressStretch(width, height, event.clientX - st.center.x, event.clientY - st.center.y);
      animatePress(st, width, height, root.current);
    },
  );
}

/** Pressed mid-scroll, glass in a group draws its own layers and the group leaves it a hole. */
function setLifted(element: HTMLElement | null, group: GroupApi | null, lifted: boolean) {
  if (!element || !group) return;
  if (lifted) element.dataset.lifted = "true";
  else delete element.dataset.lifted;
  group.lift(element, lifted);
}

type PressHandlers = NonNullable<ReturnType<typeof usePressHandlers>>;

/** The caller's handlers run after the press's. */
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

/** The pointer is captured by the element it came down on, so a button inside still gets its click. */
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
  /** Reduced motion: no scale and no lean, only the light. */
  still: boolean;
  motion: Motion<number> | null;
  frame: number;
  glow: { from: number; at: number };
  glowUntil: number;
  stretch: Stretch;
  target: Stretch;
  velocity: Stretch;
  letGo: Stretch | null;
  center: { x: number; y: number } | null;
  rested: (() => void) | null;
};

/**
 * Under the content: most of the exposure. Over it: the label's share and the spot, which is blended in sRGB
 * like iOS (white at alpha over saturated glass is far off blended in P3). The layer carries a container's
 * transform; the opacity goes on what's inside it.
 */
function GlowLayer({ layerRef, radius, width, height, over = false }: { layerRef: RefObject<HTMLDivElement | null>; radius: number; width: number; height: number; over?: boolean }) {
  const space = useFilterSpace();
  const { scheme } = useGlassSettings();
  const { g, s, t } = pressGlow(width, height, scheme);
  const exposure = `url(#${over ? exposureFilter(0, 0, t * LABEL_EXPOSURE, space) : exposureFilter(g, s, t * (1 - LABEL_EXPOSURE), space)})`;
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

function glow(root: HTMLElement | null, over: HTMLElement | null, width: number, height: number, event: { clientX: number; clientY: number } | null) {
  if (!root || !over) return;
  const at: GlowTouch = event ? localPoint(root, width, height, event.clientX, event.clientY) : null;
  glowOf(over).style.background = glowBackground(width, height, at);
}

function pressTo(state: PressState, down: boolean, width: number, height: number, element: HTMLElement | null) {
  const full = state.still ? 1 : pressScale(width, height);
  if (state.pressed === down) return;
  const start = clock();
  const curves = pressCurves(width, height);
  state.motion = motion(scalarAt(state.motion, state.pressed ? full : 1, start), down ? full : 1, down ? curves.press : curves.release, start);
  state.glow = { from: glowLevel(state.pressed, start - state.glow.at, state.glow.from), at: start };
  state.glowUntil = start + (down ? GLOW_SETTLE.press : GLOW_SETTLE.release);
  state.pressed = down;
  animatePress(state, width, height, element);
}

/** Past the geometric middle of its scale, the glass switches to its pressed maps (`data-lens`). */
function animatePress(state: PressState, width: number, height: number, element: HTMLElement | null) {
  // Restarting on every pointer move would step the stretch by ~0 ms each time, so it only caught up once
  // the finger stopped; the running frame reads the new target instead.
  if (state.frame) return;
  const full = state.still ? 1 : pressScale(width, height);
  let last = clock();
  const step = () => {
    const now = clock();
    // Past its end the spring must land exactly on 1: 0.999995 would stay on the element, and glass with a transform can't be baked.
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

function useViewportMargins(ref: RefObject<HTMLElement | null>, width: number, height: number, enabled = true, fullHeight = false): Margins & { width?: number; height?: number } {
  const [margins, setMargins] = useState<Margins & { width?: number; height?: number }>(FULL_MARGINS);
  useLayoutEffect(() => {
    if (!enabled) return;
    const measure = () => {
      const element = ref.current;
      // Transformed glass keeps the margins of its resting box: measuring the transformed box would rebuild its maps every frame.
      if (!element) return;
      if (element.style.transform) {
        setMargins((last) => (last.width === width && last.height === height ? last : { ...last, width, height }));
        return;
      }
      const fit = fitMargins(element.getBoundingClientRect(), MARGIN);
      // Baked glass keeps full top and bottom margins: it moves with the page, and its filters aren't rebuilt when it stops.
      const next = { ...fit, ...(fullHeight ? { top: MARGIN, bottom: MARGIN } : null), width, height };
      setMargins((last) =>
        last.top === next.top && last.right === next.right && last.bottom === next.bottom && last.left === next.left && last.width === width && last.height === height
          ? last
          : next,
      );
    };
    measure();
    // Measure once the resize's relayout has landed, not the old box against the new viewport: each new margin
    // rasterizes the maps anew (~0.1-0.8 s).
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => (frame = requestAnimationFrame(measure)));
    };
    window.addEventListener("resize", later);
    // Margins only grow on scroll end: past an edge the glass is only clipped.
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

type ShownMaps = { maps: MaterialMaps; width: number; height: number; margins: Margins; version: number };

let nextVersion = 1;

const sameMargins = (a: Margins, b: Margins) => a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left;

function useMaterialMaps(
  material: Material | null,
  width: number,
  height: number,
  radius: number,
  continuous: boolean,
  margins: Margins,
  tiled: boolean,
  prepare: RefObject<(maps: ShownMaps) => void>,
  tableSize?: number,
  frostSize?: number,
  tail?: Tail,
  lensGrid?: number,
): ShownMaps | null {
  const [shown, setShown] = useState<ShownMaps | null>(null);

  useEffect(() => {
    if (!material) return;
    let cancelled = false;
    const resolution = Math.max(1, Math.round(window.devicePixelRatio || 1));
    const shape = { width, height, radius, continuous, ...(tableSize === undefined ? null : { tableSize }), ...(frostSize === undefined ? null : { frostSize }), ...(tail ? { tail } : null), ...(lensGrid ? { lensGrid } : null) };
    const release = acquireMaps(material, { shape, margins, resolution, tiled }, (maps) => {
      if (cancelled) return;
      const next = { maps, width, height, margins, version: nextVersion++ };
      prepare.current(next);
      startTransition(() => setShown(next));
    });
    return () => {
      cancelled = true;
      release();
    };
  }, [material, width, height, radius, continuous, margins, tiled, prepare, tableSize, frostSize, tail?.side, tail?.at, lensGrid]);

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

export const labelColor = (scheme: "light" | "dark") => (scheme === "dark" ? "var(--glass-label-dark, #fff)" : "var(--glass-label-light, #000)");
