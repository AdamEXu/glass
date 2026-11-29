"use client";

import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { GlassEffect, type GlassShape } from "./GlassEffect";
import { useGlassSettings } from "./GlassProvider";
import { parseColor, type Rgba } from "./engine/color";
import { asTintLayer, glassFilters, stagesFor } from "./engine/filter";
import { composeMaps, LiveFilter } from "./engine/liveFilter";
import { warmWorkers } from "./engine/mapBuilder";
import { acquireMaps } from "./engine/mapCache";
import { type LiveScene, liveScene, type MaterialMaps } from "./engine/maps";
import type { MapRequest } from "./engine/rasterize";
import { liveClusters, scenePatches, type SceneShape } from "./engine/scene";
import { fitMargins } from "./engine/viewportMargins";
import {
  curveOf,
  emergeDot,
  EMERGE_DELAY,
  UNION_DELAY,
  ICON_BLUR,
  iconBlurAt,
  type Swell,
  swellEnd,
  swellRate,
  swollen,
  type Frame,
  frameAt,
  gap,
  type GlassAnimation,
  MATERIALIZE_SCALE,
  type Motion,
  motion,
  NO_STRETCH,
  pressStretch,
  type Stretch,
  STRETCH_CURVE,
  stretchFrame,
  glassShadow,
  shadowParams,
  glowLevel,
  lerpFrame,
  pressCurves,
  pressScale,
  progress,
  scalarAt,
  scaleFrame,
  setGlow,
} from "./container/motion";
import { materialFor } from "./material";
import { type ContainerApi, ContainerContext, type MemberSpec } from "./container/context";
import { useFilterSpace } from "./SrgbFilter";
import "./glass-effect.css";

export type { GlassAnimation, GlassTransition } from "./container/motion";
export { useGlassContainer } from "./container/context";

/** Default `spacing` of SwiftUI's GlassEffectContainer (the smoothness its shapes merge with when none is given). */
const DEFAULT_SPACING = 8;
/** How far the filter layer reaches past the members (pt), cut back to the viewport (see GlassEffect's MARGIN). */
const MARGIN = 40;
/** Map frames of a running animation, per second. */
const SAMPLE_RATE = 60;
/** How far a moving stack's layers reach past its members (pt). */
const LIVE_MARGIN = 12;
/** Moved less recently than this (ms), a moving container goes back to its resting maps. */
const LIVE_HOLD = 120;
/** Updates arriving closer than this (ms) mean something is moving members continuously: it stops being a morph to plan ahead. */
const CONTINUOUS = 60;
const SAMPLE_EDGE_STOP_DEVICE_PX = 0.02;
/** Frames waiting for their merged regions, at most. */
const LIVE_PENDING = 3;

type Member = MemberSpec & {
  id: string;
  order: number;
  /** Laid-out frame in the container (pt). */
  target: Frame | null;
  /** The glass frame's motion toward `target` (null: at rest there). */
  move: Motion<Frame> | null;
  /** Press scale. */
  pressMotion: Motion<number> | null;
  pressed: boolean;
  /** The press glow's level when it last changed direction, and when (container/motion.ts glowLevel). */
  glow: { from: number; at: number };
  /** Drawn as its own glass, fading: in (1) or out (-1), with its motion. */
  materialize: { direction: 1 | -1; motion: Motion<number> } | null;
  /** Gone from the page, kept while it animates out. */
  leaving: boolean;
  /** Content fading in (a member that grew out of another). */
  fadeIn: Motion<number> | null;
  /** Not drawn (`visibility: hidden` on the member). */
  hidden: boolean;
  /** A scale the member is drawn at (`transform: scale(s)` on it, as a press-grow sets it), followed at once. */
  scale: number;
  /** Where its glass is on screen while the container moves (null: where its motion says): its content stays there. */
  drawn: Frame | null;
  /** Its share of the glass's shadow, under everything. */
  shadow: HTMLDivElement | null;
  /** A union joined or left: its element's frame moves from what it was to what it is now (geometry). */
  reshape: Motion<Frame> | null;
  /** Its union when the glass was last drawn. */
  drawnUnion: string | undefined;
  /** Swelling beside a morph. */
  swell: Swell | null;
  /** Pressed, leaning after a finger that has left it (pressStretch): where it's going, and from. */
  lean: Motion<Stretch> | null;
  /** The last time the lean's target was taken up. */
  leanAt: number;
  /** The lean's target waiting for its turn. */
  leanTimer: number;
  /** Where the finger is on screen (px). */
  leanTo: { x: number; y: number };
};

type GeometryShape = { member: Member; frame: Frame };

/** A frame of a moving container: its clusters of merging members, with the merged regions it can't be drawn without. */
type LiveFrame = {
  seq: number;
  clusters: {
    shapes: { member: Member; frame: Frame }[];
    tints: string[];
    patches: { maps: MaterialMaps | null; region: Frame; release: () => void }[];
  }[];
};

/** The pieces of a member at a size, built once. */
type LivePieces = { maps: MaterialMaps | null; release: () => void };

/** One cluster's filter layers. */
type LiveStack = {
  element: HTMLDivElement;
  filter: LiveFilter;
  layer: Frame;
  /** Its only member, which moves and scales with the layer (the rest of them move in its filter). */
  lone: Member | null;
  /** That member's frame without its press (on the device's pixels). */
  rest: Frame | null;
  transform: string;
  /** Where its members were last drawn, and whether they've moved since it rested. */
  place: string;
  moving: boolean;
};

/** A moving container: its clusters' filters (rebuilt only when a cluster's members change), and the frames on their way to them. */
type Live = {
  scene: LiveScene | null;
  sceneKey: string;
  stacks: Map<string, LiveStack>;
  pieces: Map<string, LivePieces>;
  frames: LiveFrame[];
  nextSeq: number;
  shownSeq: number;
  signature: string;
  lastChange: number;
  shownPatches: { release: () => void }[];
  /** Still (a draggable container): full detail and margins. */
  resting: boolean;
};

type Sample = {
  time: number;
  request: MapRequest | null;
  maps: MaterialMaps | null;
  release: () => void;
  filterId: string;
};

type Timeline = {
  layer: Frame;
  samples: Sample[];
  /** Index of the sample shown, -1 for none yet. */
  shown: number;
  retired: number;
  end: number;
};

let nextTimeline = 1;

/**
 * The time motions run on: performance.now(), or in development a test's
 * frozen clock (window.__glassTime, ms), for capturing a morph frame by frame.
 */
const clock = () => (window as unknown as { __glassTime?: number }).__glassTime ?? performance.now();

/**
 * Replica of SwiftUI's `GlassEffectContainer(spacing:)`: the GlassEffects
 * inside draw as one piece of glass, merging where they come within
 * `spacing` of each other (engine/scene.ts), with one filter for all of them.
 * Members with an `id` morph when they move, change shape, appear or leave,
 * along `animation` (SwiftUI's transaction; null changes them at once).
 */
export function GlassEffectContainer({
  spacing = DEFAULT_SPACING,
  animation = "default",
  draggable = false,
  tintLayer = true,
  margin,
  children,
  className,
  style,
}: {
  spacing?: number;
  /** How far the filter layer reaches past the members (pt), by default 40 cut back to the viewport. A fixed value isn't cut. */
  margin?: number;
  animation?: GlassAnimation | null;
  /**
   * Members will be moved directly (dragged): the glass stays one stack of filters per cluster even at rest, more render
   * passes than the one filter of other containers, so that a touch finds them up. Created by the touch, Chrome holds their
   * first frame ~250 ms decoding their maps, with the finger already moving.
   */
  draggable?: boolean;
  /** Members' tints drawn by a filter of their own (the default); false keeps them in the finish. */
  tintLayer?: boolean;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const root = useRef<HTMLDivElement>(null);
  const glassLayer = useRef<HTMLDivElement>(null);
  const defsHost = useRef<HTMLDivElement>(null);
  const members = useRef(new Map<string, Member>());
  const order = useRef(0);
  const { scheme, tintAmount } = useGlassSettings();
  const [ghosts, setGhosts] = useState<Member[]>([]);
  const [materializing, setMaterializing] = useState<Member[]>([]);
  const timeline = useRef<Timeline | null>(null);
  const frame = useRef(0);
  const mounted = useRef(true);
  const settings = useRef({ spacing, animation, scheme, tintAmount });
  settings.current = { spacing, animation, scheme, tintAmount };
  const fixedMargin = useRef(margin);
  fixedMargin.current = margin;
  const alwaysLive = useRef(draggable);
  alwaysLive.current = draggable;
  const tintLayerRef = useRef(tintLayer);
  tintLayerRef.current = tintLayer;
  const dirty = useRef(false);
  /** A member's look changed (tint, shape, union), not only its frame: new maps even if nothing moved. */
  const replan = useRef(false);
  const live = useRef<Live | null>(null);
  const liveHost = useRef<HTMLDivElement>(null);
  const shadowHost = useRef<HTMLDivElement>(null);
  /** Members' position-independent maps, built ahead at rest so a first touch waits for nothing, and kept for the next drag. */
  const warmPieces = useRef(new Map<string, LivePieces>());
  /** Where members' glass was at the last resting or planned sample put on screen. */
  const shownFrames = useRef(new Map<string, Frame>());
  const warmedTables = useRef("");
  const lastMove = useRef(-Infinity);

  const variant = useCallback(() => {
    for (const m of members.current.values()) if (!m.leaving) return m.glass.variant ?? "regular";
    return "regular";
  }, []);

  /** Every member's glass frame at `now`, as the scene draws it (unions merged, materializing ones apart). */
  const geometry = useCallback((now: number) => {
    const shapes: { member: Member; frame: Frame }[] = [];
    const unions = new Map<string, { member: Member; frame: Frame }>();
    const joining: Member[] = [];
    const sorted = [...members.current.values()].sort((a, b) => a.order - b.order);
    for (const m of sorted) {
      if (!m.target || m.hidden || (m.glass.variant ?? "regular") === "identity" || m.materialize) continue;
      let f = frameAt(m.move, m.target, now);
      const s = scalarAt(m.pressMotion, m.pressed ? pressScale(m.target.width, m.target.height) : 1, now) * m.scale;
      f = stretchFrame(scaleFrame(f, s), leanAt(m, now));
      if (m.swell && m.swell.kind !== "union") f = swollen(f, m.swell, now);
      if (f.width < 0.5 || f.height < 0.5) continue;
      if (m.union) {
        const u = unions.get(m.union);
        if (u) {
          const x = Math.min(u.frame.x, f.x);
          const y = Math.min(u.frame.y, f.y);
          u.frame = { x, y, width: Math.max(u.frame.x + u.frame.width, f.x + f.width) - x, height: Math.max(u.frame.y + u.frame.height, f.y + f.height) - y };
          // Joining: its glass stays until it has flowed into the union's.
          if (m.reshape) joining.push(m);
          continue;
        }
        const entry = { member: m, frame: f };
        unions.set(m.union, entry);
        shapes.push(entry);
      } else {
        shapes.push({ member: m, frame: f });
      }
    }
    // Elements on their way from what a union change made of them.
    for (const m of joining) shapes.push({ member: m, frame: unions.get(m.union!)!.frame });
    return shapes.map((shape) => {
      const { reshape, swell } = shape.member;
      const flowed = reshape ? lerpFrame(reshape.from, shape.frame, progress(reshape.curve, now - reshape.start)) : shape.frame;
      return { ...shape, frame: swell?.kind === "union" && !swell.icon ? swollen(flowed, swell, now) : flowed };
    });
  }, []);

  /** The map request for `shapes` on `layer`, and the tints its members use. */
  const requestAt = useCallback(
    (shapes: GeometryShape[], layer: Frame, tints: string[], moving = false): MapRequest | null => {
      if (!shapes.length) return null;
      const sceneShapes = shapes.map(({ member, frame: f }) => sceneShape(member, f, layer, tints));
      const resolution = Math.max(1, Math.round(window.devicePixelRatio || 1));
      return {
        scene: { shapes: sceneShapes, smoothness: settings.current.spacing },
        layer: { width: layer.width, height: layer.height },
        resolution,
        tints: tints.length > 1 ? tints.filter(Boolean).length : 0,
        // Frames of a motion draw merged glass's tone at 1 px per pt (built 4-9x faster; motion hides it).
        ...(moving ? { detail: 1 } : {}),
      };
    },
    [],
  );

  /** Distinct tints of the members ("" for none), in member order. */
  const tintList = useCallback(() => {
    const list: string[] = [];
    for (const m of [...members.current.values()].sort((a, b) => a.order - b.order)) {
      if ((m.leaving && !m.move) || m.hidden || !m.target) continue;
      const t = m.glass.tint ?? "";
      if (!list.includes(t)) list.push(t);
    }
    // Untinted last: the weight maps cover the tinted ones.
    return list.includes("") ? [...list.filter(Boolean), ""] : list;
  }, []);

  const material = useCallback(() => {
    const v = variant();
    return v === "identity" ? null : materialFor(v, settings.current.scheme, settings.current.tintAmount);
  }, [variant]);

  /** Lay the glass's maps out over time from now until every motion rests, sampled at SAMPLE_RATE. */
  const plan = useCallback(() => {
    const host = defsHost.current;
    const container = root.current;
    const mat = material();
    if (!host || !container) return;
    // Moving, or always ready to: the next frame draws whatever changed.
    if (alwaysLive.current && !live.current) startLive();
    if (live.current) {
      live.current.signature = "";
      live.current.resting = false;
      tick();
      return;
    }
    const now = clock();
    let end = now;
    for (const m of members.current.values()) end = Math.max(end, m.move?.end ?? 0, m.pressMotion?.end ?? 0, m.lean?.end ?? 0, m.materialize?.motion.end ?? 0, m.reshape?.end ?? 0, m.swell ? swellEnd(m.swell) : 0);
    const times: number[] = [];
    for (let t = now; t < end; t += 1000 / SAMPLE_RATE) times.push(t);
    times.push(end);
    // One layer for the whole run: every sample's members, plus margins cut to the viewport.
    const geometries = times.map((t) => geometry(t));
    const dpr = window.devicePixelRatio || 1;
    const final = geometries[geometries.length - 1];
    let cut = times.length - 1;
    while (cut > 1 && edgeResidualDevicePx(geometries[cut - 1], final, dpr) <= SAMPLE_EDGE_STOP_DEVICE_PX && sameDeviceEdges(geometries[cut - 1], final, dpr)) cut -= 1;
    times.length = cut + 1;
    geometries.length = cut + 1;
    const boxes = geometries.flatMap((shapes) => shapes.map((g) => g.frame));
    const old = timeline.current;
    if (!boxes.length || !mat) {
      if (old) retire(old, -1);
      timeline.current = null;
      if (glassLayer.current) glassLayer.current.style.visibility = "hidden";
      container.dataset.ready = "true";
      return;
    }
    const bounds = boundsOf(boxes);
    const layer = planLayer(bounds);
    const tints = tintList();
    const tintColors = tints.filter(Boolean).map((t) => parseColor(t)).filter((c): c is Rgba => !!c);
    const tint = tints.length > 1 ? tintColors : tints[0] ? (tintColors[0] ?? null) : null;
    const tinted = Array.isArray(tint) ? tint.some((c) => c.a > 0) : !!tint && tint.a > 0;
    const id = `glass-container-${nextTimeline++}`;
    const next: Timeline = { layer, samples: [], shown: -1, retired: 0, end };
    next.samples = times.map((time, i) => {
      const moving = times.length > 1 && i < times.length - 1;
      const request = requestAt(geometries[i], layer, tints, moving);
      const sample: Sample = { time, request, maps: null, release: () => {}, filterId: `${id}-${i}` };
      if (request) {
        sample.release = acquireMaps(mat, request, (maps) => {
          if (timeline.current !== next) return;
          // (`tintLayer`: a tint in a filter of its own, not lerped in the finish, which evaluates all of it twice.)
          const own = tintLayerRef.current && tinted ? asTintLayer(maps) : maps;
          sample.maps = own;
          host.appendChild(glassFilters(sample.filterId, mat, own, tint, layer.width, layer.height, { once: moving }));
          tick();
        });
      }
      return sample;
    });
    timeline.current = next;
    container.dataset.ready = "false";
    // The old run's sample on screen stays up until the new one has one to show; the rest of it goes now
    // (maps not built yet are dropped before a worker takes them).
    if (old) {
      old.samples.forEach((s, i) => {
        if (i === old.shown) return;
        releaseHold(s);
      });
      pending.current.push(old);
    }
    tick();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tick and retire are stable (refs only)
  }, [geometry, material, requestAt, tintList]);

  const pending = useRef<Timeline[]>([]);

  /** A resting or planned run's layer around `bounds`: margins, on whole pt. */
  function planLayer(bounds: Frame): Frame {
    const rect = root.current!.getBoundingClientRect();
    const fixed = fixedMargin.current;
    const left0 = rect.left + bounds.x;
    const top0 = rect.top + bounds.y;
    const m = fixed === undefined ? fitMargins({ left: left0, top: top0, right: left0 + bounds.width, bottom: top0 + bounds.height }, MARGIN) : { top: fixed, right: fixed, bottom: fixed, left: fixed };
    return {
      x: Math.floor(bounds.x - m.left),
      y: Math.floor(bounds.y - m.top),
      width: Math.ceil(bounds.x + bounds.width + m.right) - Math.floor(bounds.x - m.left),
      height: Math.ceil(bounds.y + bounds.height + m.bottom) - Math.floor(bounds.y - m.top),
    };
  }

  /** Scrolling ended: members may have moved in the container (a scroller inside it); layers cut back to the viewport get what's now in view. */
  function scrolled() {
    if (!root.current) return;
    if (dirty.current || measure()) return;
    const L = live.current;
    if (L) {
      L.signature = "";
      tick();
      return;
    }
    const t = timeline.current;
    if (!t || t.samples.length !== 1) return;
    const boxes = geometry(t.samples[0].time).map((g) => g.frame);
    if (!boxes.length) return;
    const wanted = planLayer(boundsOf(boxes));
    // Grown only: past an edge it's just clipped.
    if (wanted.x < t.layer.x || wanted.y < t.layer.y || wanted.x + wanted.width > t.layer.x + t.layer.width || wanted.y + wanted.height > t.layer.y + t.layer.height) plan();
  }

  /** Drop a timeline's maps and filters, keeping sample `keep`'s filter (the one on screen). */
  function retire(t: Timeline, keep: number) {
    t.samples.forEach((s, i) => {
      if (i === keep) return;
      releaseHold(s);
      defsHost.current?.querySelector(`#${CSS.escape(`${s.filterId}-lens`)}`)?.parentElement?.remove();
    });
  }

  /** Per display frame while anything moves: content transforms, and the latest ready map sample. */
  function tick() {
    cancelAnimationFrame(frame.current);
    const now = clock();
    let moving = false;
    for (const m of members.current.values()) {
      if (!m.target) continue;
      const swell = m.swell;
      const moved = frameAt(m.move, m.target, now);
      const f = m.drawn ?? (swell && swell.kind !== "union" ? swollen(moved, swell, now) : moved);
      const lean = m.drawn ? NO_STRETCH : leanAt(m, now);
      const s = m.drawn ? m.drawn.width / (m.target.width * m.scale) : scalarAt(m.pressMotion, m.pressed ? pressScale(m.target.width, m.target.height) : 1, now) * (f.width / moved.width);
      const sy = m.drawn ? m.drawn.height / (m.target.height * m.scale) : s + lean.height / m.target.height;
      const sx = s + lean.width / m.target.width;
      const content = m.content;
      if (content) {
        const dx = f.x + lean.x + f.width / 2 - (m.target.x + m.target.width / 2);
        const dy = f.y + lean.y + f.height / 2 - (m.target.y + m.target.height / 2);
        content.style.transform = dx || dy || sx !== 1 || sy !== 1 ? `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` : "";
        if (m.fadeIn) {
          // Content of glass growing out of another fades in from a blur.
          const p = Math.min(1, Math.max(0, progress(m.fadeIn.curve, now - m.fadeIn.start)));
          content.style.opacity = p < 1 ? String(p) : "";
          content.style.filter = p < 1 ? `blur(${6 * (1 - p)}px)` : "";
          if (now >= m.fadeIn.end) m.fadeIn = null;
          else moving = true;
        }
      }
      if (swell) {
        // Its icon blurs and fades a little with it, then comes back (filmed).
        const b = iconBlurAt(swell, now);
        if (content) {
          content.style.filter = b > 0 ? `blur(${(ICON_BLUR * b).toFixed(2)}px)` : "";
          content.style.opacity = b > 0 ? (1 - 0.55 * b).toFixed(3) : "";
        }
        if (now >= swellEnd(swell)) m.swell = null;
        else moving = true;
      }
      if (m.highlight) {
        const lit = glowLevel(m.pressed, now - m.glow.at, m.glow.from);
        setGlow(m.element, lit);
        if (lit > 0 && lit < 1) moving = true;
        m.highlight.style.transform = sx !== 1 || sy !== 1 || lean.x || lean.y || f.x !== m.target.x || f.y !== m.target.y ? `translate(${f.x + lean.x + f.width / 2 - (m.target.x + m.target.width / 2)}px, ${f.y + lean.y + f.height / 2 - (m.target.y + m.target.height / 2)}px) scale(${sx}, ${sy})` : "";
      }
      if ((m.lean && now < m.lean.end) || (m.move && now < m.move.end) || (m.pressMotion && now < m.pressMotion.end) || (m.materialize && now < m.materialize.motion.end) || (m.reshape && now < m.reshape.end)) moving = true;
    }
    // Members that faded in join the glass; ones that left are gone.
    let changed = false;
    for (const m of [...members.current.values()]) {
      if (m.materialize && now >= m.materialize.motion.end) {
        if (m.materialize.direction === -1) forget(m);
        m.materialize = null;
        changed = true;
      }
      if (m.leaving && m.move && now >= m.move.end) {
        forget(m);
        changed = true;
      }
      if (m.move && now >= m.move.end) m.move = null;
      if (m.reshape && now >= m.reshape.end) m.reshape = null;
      if (m.pressMotion && now >= m.pressMotion.end && !m.pressed) m.pressMotion = null;
      if (m.lean && now >= m.lean.end && !m.pressed) m.lean = null;
    }
    if (changed) {
      setGhosts([...members.current.values()].filter((m) => m.leaving));
      setMaterializing([...members.current.values()].filter((m) => m.materialize));
      plan();
      return;
    }
    const shapes = geometry(now);
    placeShadows(shapes);
    if (live.current) {
      if (liveStep(now, shapes)) frame.current = requestAnimationFrame(tick);
      return;
    }
    // The map sample for now: the latest one ready at or before it.
    const t = timeline.current;
    let settled = false;
    if (t) {
      let best = -1;
      for (let i = 0; i < t.samples.length; i += 1) {
        if (t.samples[i].time > now + 4) break;
        if (t.samples[i].maps) best = i;
      }
      if (best >= 0 && best !== t.shown) show(t, best);
      if (t.samples.some((sample) => sample.maps && sample.time > now + 4)) moving = true;
      settled = best === t.samples.length - 1 && t.shown === t.samples.length - 1;
    }
    if (moving) frame.current = requestAnimationFrame(tick);
    else if (t && settled && t.samples.length > 1) plan(); // At rest: maps on a layer fitted to where things ended.
  }

  /** Put sample `index` of `t` on screen. */
  function show(t: Timeline, index: number) {
    const layerEl = glassLayer.current;
    const sample = t.samples[index];
    if (!layerEl || !sample.maps) return;
    const stages = stagesFor(sample.maps);
    const spans = [...layerEl.querySelectorAll<HTMLElement>(".glass-effect__layer")];
    // Spans are kept, never replaced: menus and edit surfaces clip them in place (Menu setSourceHidden, EditSurface).
    while (spans.length < stages.length) {
      const span = document.createElement("span");
      span.className = "glass-effect__layer";
      span.style.inset = "0";
      spans.push(layerEl.appendChild(span));
    }
    stages.forEach((stage, i) => {
      const span = spans[i];
      span.style.backdropFilter = `url(#${sample.filterId}-${stage})`;
      span.style.setProperty("-webkit-backdrop-filter", `url(#${sample.filterId}-${stage})`);
      span.style.display = "";
    });
    spans.slice(stages.length).forEach((span) => (span.style.display = "none"));
    Object.assign(layerEl.style, {
      left: `${t.layer.x}px`,
      top: `${t.layer.y}px`,
      width: `${t.layer.width}px`,
      height: `${t.layer.height}px`,
      visibility: "visible",
    });
    const previous = t.shown;
    t.shown = index;
    shownFrames.current = new Map(geometry(sample.time).map(({ member, frame: f }) => [member.id, f]));
    if (root.current) root.current.dataset.ready = index === t.samples.length - 1 ? "true" : "false";
    if (index === t.samples.length - 1) setTimeout(warmLive);
    // Earlier samples, and earlier runs, are done with.
    t.samples.forEach((s, i) => {
      if (i < index && i !== previous) releaseHold(s);
    });
    for (const old of pending.current.splice(0)) retire(old, -1);
    for (const element of liveLeftovers.current.splice(0)) element.remove();
    const stale = t.retired;
    t.retired = Math.max(t.retired, index);
    requestAnimationFrame(() => {
      for (let i = stale; i < index; i += 1) document.getElementById(`${t.samples[i].filterId}-lens`)?.parentElement?.remove();
    });
  }


  const liveLeftovers = useRef<HTMLElement[]>([]);

  /** Everything continuous goes through here from now until it rests: no map is planned ahead, none is waited on but a merge's. */
  function startLive() {
    const container = root.current;
    if (!container) return;
    if (!live.current) {
      live.current = { scene: null, sceneKey: "", stacks: new Map(), pieces: warmPieces.current, frames: [], nextSeq: 1, shownSeq: 0, signature: "", lastChange: clock(), shownPatches: [], resting: false };
      // Content stays with the glass on screen until the first frame is up.
      for (const m of members.current.values()) m.drawn = m.target && !m.union ? (shownFrames.current.get(m.id) ?? m.target) : null;
      // What the resting plan still has queued (a press's spring is a whole scene per frame) would run before anything of this.
      const t = timeline.current;
      t?.samples.forEach((sample, i) => {
        if (i === t.shown) return;
        releaseHold(sample);
      });
    }
    tick();
  }

  /** One display frame of a moving container. False once it has gone back to rest. */
  function liveStep(now: number, at: GeometryShape[]): boolean {
    const L = live.current!;
    const mat = material();
    const shapes = at.map(({ member, frame: f }) => ({ member, frame: snapFrame(f) }));
    if (!mat || !defsHost.current || !root.current || !shapes.length) return endLive();
    const signature = JSON.stringify(shapes.map(({ member, frame: f }) => [member.id, f.x, f.y, f.width, f.height, member.glass.tint]));
    if (signature !== L.signature && L.resting) L.resting = false;
    const moving = [...members.current.values()].some((m) => (m.lean && now < m.lean.end) || (m.move && now < m.move.end) || (m.pressMotion && now < m.pressMotion.end) || (m.reshape && now < m.reshape.end));
    if (signature !== L.signature && L.frames.length < LIVE_PENDING) {
      L.signature = signature;
      L.lastChange = now;
      requestLiveFrame(L, shapes, mat);
    }
    settleLive(L);
    // Moved last, and shown: done.
    if (!moving && !L.frames.length && signature === L.signature && now - L.lastChange > LIVE_HOLD) {
      if (!alwaysLive.current) return endLive();
      if (!L.resting) {
        // One more frame, at full detail and margins.
        L.resting = true;
        requestLiveFrame(L, shapes, mat);
        settleLive(L);
        return true;
      }
      if (root.current) root.current.dataset.ready = "true";
      setTimeout(warmLive);
      return false;
    }
    return true;
  }

  /** Back to the resting maps; what's on screen stays up until they are in. */
  function endLive(): boolean {
    const L = live.current;
    live.current = null;
    if (L) {
      for (const f of L.frames) for (const c of f.clusters) for (const p of c.patches) releaseHold(p);
      for (const p of L.shownPatches) releaseHold(p);
      for (const stack of L.stacks.values()) liveLeftovers.current.push(stack.element);
    }
    for (const m of members.current.values()) m.drawn = null;
    plan();
    return false;
  }

  /** Starts the frame for `shapes`: at once if nothing merges, else when its merged regions are in. Nothing in flight is ever dropped for a newer frame. */
  function requestLiveFrame(L: Live, shapes: LiveFrame["clusters"][number]["shapes"], mat: NonNullable<ReturnType<typeof material>>) {
    const resolution = Math.max(1, Math.round(window.devicePixelRatio || 1));
    const all = shapes.map(({ member, frame: f }) => sceneShape(member, f, { x: 0, y: 0 }, []));
    const sceneKey = `${mat.config}|${resolution}|${all.map((shape) => shape.tableSize).join()}`;
    if (L.sceneKey !== sceneKey) {
      L.scene = liveScene(mat, all, resolution);
      L.sceneKey = sceneKey;
    }
    const scene = L.scene!;
    const smoothness = settings.current.spacing;
    const out: LiveFrame = { seq: L.nextSeq++, clusters: [] };
    // Merging members move inside a filter, and each change to a filter redraws every filter on the page: then one filter
    // for everything (a merged drag: 568 render passes a frame -> 297).
    const planned = liveClusters(all, smoothness, scene.reach);
    for (const group of planned.some((g) => g.length > 1) ? [planned.flat()] : planned) {
      const groupShapes = group.map((i) => shapes[i]);
      const tints: string[] = [];
      for (const { member } of groupShapes) if (!tints.includes(member.glass.tint ?? "")) tints.push(member.glass.tint ?? "");
      const ordered = tints.includes("") ? [...tints.filter(Boolean), ""] : tints;
      const weights = ordered.length > 1 ? ordered.filter(Boolean).length : 0;
      const cluster: LiveFrame["clusters"][number] = { shapes: groupShapes, tints: ordered, patches: [] };
      const onScene = groupShapes.map(({ member, frame: f }) => sceneShape(member, f, { x: 0, y: 0 }, ordered));
      for (const { region, shapes: near } of scenePatches(onScene, smoothness, scene.reach)) {
        const entry: LiveFrame["clusters"][number]["patches"][number] = { maps: null, region, release: () => {} };
        cluster.patches.push(entry);
        // Patches are drawn relative to their region, so a member coming back to a place finds them built.
        const local = near.map((i) => ({ ...onScene[i], x: round3(onScene[i].x - region.x), y: round3(onScene[i].y - region.y) }));
        entry.release = acquireMaps(
          mat,
          { patch: { shapes: local, smoothness, region: { x: 0, y: 0, width: region.width, height: region.height }, layer: { width: region.width, height: region.height }, toneSize: scene.toneSize, scale: scene.scale, tints: weights, detail: L.resting ? resolution : 1 }, resolution },
          (maps) => {
            entry.maps = maps;
            if (live.current === L) settleLive(L);
          },
        );
      }
      out.clusters.push(cluster);
    }
    for (const cluster of out.clusters) pieceEntries(L, cluster.shapes, mat, resolution);
    L.frames.push(out);
  }

  /** Puts the newest complete frame on screen; older ones are dropped only once a newer one is up. */
  function settleLive(L: Live) {
    let index = -1;
    for (let i = L.frames.length - 1; i >= 0; i -= 1) {
      if (L.frames[i].clusters.every((c) => c.patches.every((p) => p.maps))) {
        index = i;
        break;
      }
    }
    if (index < 0) return;
    const next = L.frames[index];
    if (!commitLive(L, next)) return;
    for (const old of L.frames.splice(0, index)) for (const c of old.clusters) for (const p of c.patches) releaseHold(p);
    L.frames.shift();
    for (const p of L.shownPatches) releaseHold(p);
    L.shownPatches = next.clusters.flatMap((c) => c.patches);
    L.shownSeq = next.seq;
  }

  /** At rest: every member's pieces ready for a drag. */
  function warmLive() {
    if (!mounted.current) return;
    const mat = material();
    if (!mat || (live.current && !live.current.resting)) return;
    const resolution = Math.max(1, Math.round(window.devicePixelRatio || 1));
    const shapes = geometry(clock()).map(({ member, frame: f }) => ({ member, frame: snapFrame(f) }));
    if (!shapes.length) return;
    const warm = { scene: liveScene(mat, shapes.map(({ member, frame: f }) => sceneShape(member, f, { x: 0, y: 0 }, [])), resolution), pieces: warmPieces.current };
    // (A changed scene orphans the old ones: let them go now and then.)
    if (warm.pieces.size > 64) {
      for (const p of warm.pieces.values()) releaseHold(p);
      warm.pieces.clear();
    }
    pieceEntries(warm, shapes, mat, resolution);
    // Each worker's distance tables, which a merge's first frame would otherwise wait for.
    const smoothness = settings.current.spacing;
    const local = shapes.map(({ member, frame: f }) => ({ ...sceneShape(member, f, { x: 0, y: 0 }, []), x: 0, y: 0 }));
    const key = JSON.stringify([smoothness, local.map((s) => [s.width, s.height, s.radius])]);
    if (warmedTables.current !== key) {
      warmedTables.current = key;
      warmWorkers(mat, { patch: { shapes: local, smoothness, region: { x: 0, y: 0, width: 1, height: 1 }, layer: { width: 1, height: 1 }, toneSize: warm.scene.toneSize, scale: warm.scene.scale, tints: 0, detail: 1 }, resolution });
    }
  }

  /** Each member with its pieces, asking for the ones not built yet (kept across moves: where a member is doesn't change them). */
  function pieceEntries(L: Pick<Live, "scene" | "pieces">, shapes: LiveFrame["clusters"][number]["shapes"], mat: NonNullable<ReturnType<typeof material>>, resolution: number) {
    const scene = L.scene!;
    return shapes.map(({ member, frame: at }) => {
      // Resting pieces, stretched to the frame however far it's pressed: a filter of new images mid-press stalled the first
      // drag's first frames ~220 ms, as the finger starts to move. At rest the exact pressed maps come back (plan).
      const whole = !!member.union;
      const raw = { width: whole ? at.width : member.width, height: whole ? at.height : member.height };
      const circle = member.shape.type === "circle";
      const side = Math.min(raw.width, raw.height);
      const width = circle ? side : raw.width;
      const height = circle ? side : raw.height;
      const radius = round3(cornerRadius(member.shape, width, height));
      const key = `${width}x${height}|${member.shape.type}|${radius}|${scene.scale}|${scene.toneSize}`;
      let held = L.pieces.get(key);
      if (!held) {
        const entry: LivePieces = { maps: null, release: () => {} };
        L.pieces.set(key, entry);
        entry.release = acquireMaps(
          mat,
          {
            member: { width, height, radius, continuous: member.shape.type !== "circle" && (member.shape.style ?? "continuous") === "continuous", tableSize: Math.min(member.width, member.height), toneSize: scene.toneSize, scale: scene.scale },
            resolution,
          },
          (maps) => {
            entry.maps = maps;
            if (live.current) settleLive(live.current);
          },
        );
        held = entry;
      }
      return { key, member, at, width, height, maps: held.maps };
    });
  }

  /** Draws frame `f`, one stack of filter layers per cluster. False if a member's pieces aren't built yet. */
  function commitLive(L: Live, f: LiveFrame): boolean {
    const mat = material();
    const host = liveHost.current;
    if (!mat || !host) return false;
    const resolution = Math.max(1, Math.round(window.devicePixelRatio || 1));
    const scene = L.scene!;
    const clusters = f.clusters.map((cluster) => ({ cluster, entries: pieceEntries(L, cluster.shapes, mat, resolution) }));
    if (clusters.some((c) => c.entries.some((e) => !e.maps))) return false;
    const rect = root.current!.getBoundingClientRect();
    const used = new Set<string>();
    for (const { cluster, entries } of clusters) {
      const key = `${mat.config}|${cluster.tints.join()}|${entries.map((e) => `${e.member.id}:${e.key}`).join()}|${cluster.patches.length}`;
      used.add(key);
      let stack = L.stacks.get(key);
      if (!stack) {
        stack = buildStack(scene, mat, cluster, entries);
        L.stacks.set(key, stack);
        host.appendChild(stack.element);
      }
      // A lone member's press is a CSS scale of its stack, its filter untouched: each change to a filter redraws every filter
      // on the page, and that spring, as the finger starts to move, was the drag's first ~200 ms at ~35 ms a frame.
      const lone = stack.lone && !stack.lone.union ? entries[0] : null;
      const atRest = lone ? restFrame(lone.at, lone.width, lone.height) : null;
      // The layer: its members plus margins, inside the viewport.
      const b = atRest ?? boundsOf(entries.map((e) => e.at));
      // (Whole device pixels, with its members at a fixed place in it: a lone member's filter never changes.)
      const dpr = window.devicePixelRatio || 1;
      const snap = (v: number) => Math.round(v * dpr) / dpr;
      // Tight while anything moves, still glass too: Chrome redraws every filter the moving one's damage touches, and that
      // grows with their reach (a merged drag: 40 pt, ~40 fps; 12 pt, ~65). Against resting maps: mostly within 2 levels.
      const place = JSON.stringify(entries.map((e) => [e.at.x, e.at.y, e.at.width, e.at.height]));
      if (L.resting) stack.moving = false;
      else if (stack.place && stack.place !== place) stack.moving = true;
      stack.place = place;
      // (Only what moves: others left alone have nothing to rebuild, and any rebuild redraws every filter on the page, which here is the drag's first frames.)
      const reach = fixedMargin.current ?? (stack.moving ? LIVE_MARGIN : MARGIN);
      const m = fixedMargin.current === undefined ? fitMargins({ left: rect.left + b.x, top: rect.top + b.y, right: rect.left + b.x + b.width, bottom: rect.top + b.y + b.height }, reach) : { top: reach, right: reach, bottom: reach, left: reach };
      const x0 = snap(b.x - m.left);
      const y0 = snap(b.y - m.top);
      const x1 = snap(b.x + b.width + m.right);
      const y1 = snap(b.y + b.height + m.bottom);
      const layer = { x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) };
      if (lone && atRest) {
        stack.rest = atRest;
        const placed = sceneShape(lone.member, atRest, layer, []);
        const pivot = { x: atRest.x + atRest.width / 2 - layer.x, y: atRest.y + atRest.height / 2 - layer.y };
        moveStack(stack, layer, { sx: lone.at.width / atRest.width, sy: lone.at.height / atRest.height, pivot });
        stack.filter.place(0, placed.x, placed.y, placed.width / lone.width, placed.height / lone.height);
      } else {
        moveStack(stack, layer);
        entries.forEach((e, owner) => {
          const placed = sceneShape(e.member, e.at, stack!.layer, []);
          stack!.filter.place(owner, placed.x, placed.y, placed.width / e.width, placed.height / e.height);
        });
      }
      cluster.patches.forEach((p, slot) => stack!.filter.fill(slot, p.maps!, p.region.x - stack!.layer.x, p.region.y - stack!.layer.y));
    }
    for (const [key, stack] of L.stacks) {
      if (used.has(key)) continue;
      // (Its shadow lands on what carries it next.)
      for (const shadow of stack.element.querySelectorAll(".glass-container__shadow")) shadowHost.current?.appendChild(shadow);
      stack.element.remove();
      L.stacks.delete(key);
    }
    // The resting run this replaced, and stacks from before it.
    if (glassLayer.current) glassLayer.current.style.visibility = "hidden";
    if (root.current) root.current.dataset.ready = "false";
    if (timeline.current) retire(timeline.current, -1);
    timeline.current = null;
    for (const old of pending.current.splice(0)) retire(old, -1);
    for (const element of liveLeftovers.current.splice(0)) element.remove();
    // Content and glow stay on the glass.
    for (const { entries } of clusters) {
      for (const e of entries) {
        if (e.member.union) continue;
        e.member.drawn = e.at;
        drawMember(e.member);
      }
    }
    return true;
  }

  /** A stack of filter layers for one cluster. */
  function buildStack(scene: LiveScene, mat: NonNullable<ReturnType<typeof material>>, cluster: LiveFrame["clusters"][number], entries: ReturnType<typeof pieceEntries>): LiveStack {
    const { tints } = cluster;
    const weights = tints.length > 1 ? tints.filter(Boolean).length : 0;
    const colors = tints.filter(Boolean).map((t) => parseColor(t)).filter((c): c is Rgba => !!c);
    const tint = tints.length > 1 ? colors : tints[0] ? (colors[0] ?? null) : null;
    const composed = composeMaps(
      scene,
      entries.map((e) => ({ maps: e.maps!, width: e.width, height: e.height, tint: weights ? tints.indexOf(e.member.glass.tint ?? "") : -1 })),
      cluster.patches.map((p) => p.maps!),
      weights,
      tints.some(Boolean) && tintLayerRef.current,
    );
    const id = `glass-container-${nextTimeline++}`;
    const filter = new LiveFilter(id, mat, composed, tint, 1, 1);
    const element = document.createElement("div");
    element.className = "glass-container__glass";
    element.setAttribute("aria-hidden", "true");
    Object.assign(element.style, { position: "absolute", left: "0", top: "0", zIndex: "-1", pointerEvents: "none" });
    const defs = document.createElement("div");
    defs.className = "glass-effect__defs";
    defs.appendChild(filter.svg);
    element.appendChild(defs);
    for (const stage of stagesFor(composed)) {
      const span = document.createElement("span");
      span.className = "glass-effect__layer";
      Object.assign(span.style, { inset: "0", backdropFilter: `url(#${id}-${stage})` });
      span.style.setProperty("-webkit-backdrop-filter", `url(#${id}-${stage})`);
      element.appendChild(span);
    }
    return { element, filter, layer: { x: 0, y: 0, width: 0, height: 0 }, lone: entries.length === 1 ? entries[0].member : null, rest: null, transform: "", place: "", moving: false };
  }

  /** The stack to `layer`: a translation of its layers alone unless its size changes (a filter left alone isn't rebuilt, and a lone member costs nothing else to move). */
  function moveStack(stack: LiveStack, layer: Frame, scale?: { sx: number; sy: number; pivot: { x: number; y: number } }) {
    const old = stack.layer;
    const scaled = scale && (scale.sx !== 1 || scale.sy !== 1) ? ` scale(${scale.sx}, ${scale.sy})` : "";
    const transform = `translate(${layer.x}px, ${layer.y}px)${scaled}`;
    if (stack.transform !== transform) {
      stack.transform = transform;
      stack.element.style.transform = transform;
      if (scale) stack.element.style.transformOrigin = `${scale.pivot.x}px ${scale.pivot.y}px`;
    }
    if (old.width !== layer.width || old.height !== layer.height) {
      stack.element.style.width = `${layer.width}px`;
      stack.element.style.height = `${layer.height}px`;
      stack.filter.resize(layer.width, layer.height);
    }
    stack.layer = layer;
  }

  /**
   * Members' shadows, sized by the container's material (its largest member). Apart, each is a box
   * shadow. Close enough to overlap, iOS has one shadow for their union, none of it under the glass: their shapes through
   * one filter, which blurs them together and keeps what falls outside them (Chrome adds overlapping box shadows up).
   */
  function placeShadows(shapes: GeometryShape[]) {
    const host = shadowHost.current;
    if (!host) return;
    const size = shapes.length ? Math.max(...shapes.map(({ member }) => Math.min(member.width, member.height))) : 0;
    const plain = variant() !== "regular";
    const params = shadowParams(size, settings.current.scheme);
    const reach = 3 * params.sigma + params.dy;
    const drawn = shapes.filter(({ member }) => !member.union);
    // (At rest: a filter on the shadows, as members move, is one more thing every other filter redraws for: a merged drag at 30 updates/s, not 50.)
    const resting = !live.current || live.current.resting;
    const united = resting && !plain && params.alpha > 0 && drawn.some((a, i) => drawn.some((b, j) => j > i && gap(a.frame, b.frame) < reach));
    const shadow = plain || united ? "none" : glassShadow(size, settings.current.scheme);
    host.style.filter = united ? `url(#${shadowFilter(host, params)})` : "";
    // (Its strength as opacity: in the filter, its faint alpha would be rounded to a few 8-bit levels.)
    host.style.opacity = united ? String(params.alpha) : "";
    const seen = new Set<Member>();
    for (const { member: m, frame: moved } of drawn) {
      seen.add(m);
      const el = (m.shadow ??= host.appendChild(Object.assign(document.createElement("div"), { className: "glass-container__shadow" })));
      // A lone moving member's shadow rides on its stack's layer: nothing to repaint, and no damage of its own.
      const carrier = !united ? [...(live.current?.stacks.values() ?? [])].find((stack) => stack.lone === m && stack.rest) : undefined;
      const parent = carrier?.element ?? host;
      if (el.parentElement !== parent) parent.appendChild(el);
      const origin = carrier?.layer ?? { x: 0, y: 0 };
      const f = carrier?.rest ?? moved;
      const circle = m.shape.type === "circle";
      const side = Math.min(f.width, f.height);
      const w = circle ? side : f.width;
      const h = circle ? side : f.height;
      Object.assign(el.style, {
        position: "absolute",
        left: "0",
        top: "0",
        pointerEvents: "none",
        width: `${w}px`,
        height: `${h}px`,
        borderRadius: `${cornerRadius(m.shape, w, h)}px`,
        boxShadow: shadow,
        background: united ? "#000" : "",
        transform: `translate(${f.x + (f.width - w) / 2 - origin.x}px, ${f.y + (f.height - h) / 2 - origin.y}px)`,
      });
    }
    for (const m of members.current.values()) {
      if (m.shadow && !seen.has(m)) {
        m.shadow.remove();
        m.shadow = null;
      }
    }
  }

  /** A member is gone: its shadow with it (left behind, a union's is a solid black shape once the filter on the shadows goes). */
  function forget(m: Member) {
    m.shadow?.remove();
    members.current.delete(m.id);
  }

  /** A member's content and glow, where its glass is. */
  function drawMember(m: Member) {
    if (!m.target || !m.drawn) return;
    const f = m.drawn;
    const s = f.width / (m.target.width * m.scale);
    const sy = f.height / (m.target.height * m.scale);
    const dx = f.x + f.width / 2 - (m.target.x + m.target.width / 2);
    const dy = f.y + f.height / 2 - (m.target.y + m.target.height / 2);
    const transform = dx || dy || s !== 1 || sy !== 1 ? `translate(${dx}px, ${dy}px) scale(${s}, ${sy})` : "";
    if (m.content) m.content.style.transform = transform;
    if (m.highlight) m.highlight.style.transform = transform;
  }

  /** Where a member with no element of its own on screen comes from: the on-screen element whose frame holds its center. */
  function unionOrigin(member: Member, before: Map<string, Frame>): Frame | null {
    const t = member.target!;
    const cx = t.x + t.width / 2;
    const cy = t.y + t.height / 2;
    for (const f of before.values()) if (cx >= f.x && cx <= f.x + f.width && cy >= f.y && cy <= f.y + f.height) return f;
    return null;
  }

  /** Measure members' laid-out frames; start morphs for the ones that changed. */
  const measure = useCallback(() => {
    dirty.current = false;
    const container = root.current;
    if (!container) return;
    const origin = container.getBoundingClientRect();
    // Under a scaled ancestor (a sheet): rects are on screen, frames are laid out. Exactly 1 otherwise.
    const k = container.offsetWidth && origin.width ? container.offsetWidth / origin.width : 1;
    const now = clock();
    const anim = settings.current.animation;
    const curve = anim ? curveOf(anim) : null;
    let changed = replan.current;
    replan.current = false;
    // Members moved, none resized: with no animation (set directly) or arriving continuously, there's nothing to plan ahead.
    let moved = false;
    let resized = false;
    const current = (m: Member) => (m.target ? frameAt(m.move, m.target, now) : null);
    const resting = [...members.current.values()].filter((m) => m.target && !m.leaving && !m.materialize);
    for (const m of members.current.values()) {
      // Leaving, or already off the page (its unregistering is on the way).
      if (m.leaving || !m.element.isConnected) continue;
      const r = m.element.getBoundingClientRect();
      // A member's own transform (a scale it is drawn at) is not its layout: measure its untransformed box.
      const target = { x: (r.left - origin.left) * k, y: (r.top - origin.top) * k, width: m.width, height: m.height };
      if (m.element.style.transform) {
        target.x += (r.width * k - m.width) / 2;
        target.y += (r.height * k - m.height) / 2;
      }
      // Shown or hidden, and drawn scaled: followed at once (not morphs).
      const hidden = m.element.style.visibility === "hidden";
      const scale = Number(/scale\(([\d.]+)\)/.exec(m.element.style.transform)?.[1] ?? 1);
      if (hidden !== m.hidden || scale !== m.scale) {
        m.hidden = hidden;
        m.scale = scale;
        changed = true;
      }
      const prev = m.target;
      if (prev && Math.abs(prev.x - target.x) < 0.01 && Math.abs(prev.y - target.y) < 0.01 && prev.width === target.width && prev.height === target.height) continue;
      changed = true;
      if (!prev) {
        // Appearing.
        m.target = target;
        if (!curve || m.transition === "identity" || !resting.length) continue;
        const near = resting.filter((o) => o !== m).sort((a, b) => gap(a.target!, target) - gap(b.target!, target))[0];
        if (m.transition === "matchedGeometry" && near && gap(current(near)!, target) < settings.current.spacing) {
          m.move = motion(emergeDot(current(near)!), target, curve, now + EMERGE_DELAY);
          m.fadeIn = motion(0, 1, curve, now);
          // It swells away from the new glass, from its top, across the distance between them.
          const from = current(near)!;
          near.swell = { kind: "emerge", start: now, rate: swellRate(curve), icon: true, anchor: { x: 2 * (from.x + from.width / 2) - (target.x + target.width / 2), y: from.y } };
        } else {
          m.materialize = { direction: 1, motion: motion(0, 1, curve, now) };
        }
      } else {
        const from = current(m)!;
        moved = true;
        if (prev.width !== target.width || prev.height !== target.height) resized = true;
        m.target = target;
        m.move = curve ? motion(from, target, curve, now) : null;
      }
    }
    // A union joined or left: each element leaves from the frame its first member had on screen (or its own, if it had none).
    const reunited = [...members.current.values()].filter((m) => m.drawnUnion !== m.union);
    if (reunited.length) {
      for (const m of reunited) m.drawnUnion = m.union;
      if (curve) {
        const before = shownFrames.current;
        for (const member of reunited) {
          const from = before.get(member.id) ?? (member.target ? unionOrigin(member, before) : null);
          if (from) member.reshape = motion(from, member.target ?? from, curve, now + UNION_DELAY);
        }
        // The first of a union carries the swell; the others' icons blur as their glass goes into it.
        reunited.forEach((member, i) => {
          if (member.union) member.swell = { kind: "union", start: now, rate: swellRate(curve), icon: i > 0, anchor: null };
        });
      }
    }
    if (changed) {
      setMaterializing([...members.current.values()].filter((m) => m.materialize));
      const continuous = moved && !resized && (!curve || (now - lastMove.current > 4 && now - lastMove.current < CONTINUOUS));
      if (moved) lastMove.current = now;
      if (continuous || (live.current && moved)) startLive();
      else plan();
    }
    return changed;
  }, [plan]);

  const api = useMemo<ContainerApi>(
    () => ({
      register(id, spec) {
        let m = members.current.get(id);
        if (m && m.leaving) {
          // Back before it finished leaving: morph from where it is.
          m.leaving = false;
        }
        if (!m) {
          m = { ...spec, id, order: order.current++, target: null, move: null, pressMotion: null, pressed: false, glow: { from: 0, at: 0 }, materialize: null, leaving: false, fadeIn: null, hidden: false, scale: 1, drawn: null, shadow: null, reshape: null, drawnUnion: spec.union, swell: null, lean: null, leanAt: 0, leanTimer: 0, leanTo: { x: 0, y: 0 } };
          members.current.set(id, m);
          replan.current = true;
        } else {
          if (m.glass.tint !== spec.glass.tint || m.glass.variant !== spec.glass.variant || m.shape.type !== spec.shape.type || m.union !== spec.union) replan.current = true;
          Object.assign(m, spec);
        }
        if (!dirty.current) {
          dirty.current = true;
          queueMicrotask(() => {
            if (dirty.current) measure();
          });
        }
        const member = m;
        return () => {
          // Unmounted: animate out (with the transaction's animation), else drop it.
          queueMicrotask(() => {
            if (members.current.get(id) !== member || member.element.isConnected) return;
            const now = clock();
            const anim = settings.current.animation;
            const curve = anim ? curveOf(anim) : null;
            // (Members leaving in this same change, not yet marked, are no one to shrink into.)
            const others = [...members.current.values()].filter((o) => o !== member && o.target && !o.leaving && o.element.isConnected);
            if (!curve || !member.target || member.transition === "identity") {
              members.current.delete(id);
            } else {
              const from = frameAt(member.move, member.target, now);
              const near = others.sort((a, b) => gap(a.target!, from) - gap(b.target!, from))[0];
              member.leaving = true;
              if (member.transition === "matchedGeometry" && near && gap(near.target!, from) < settings.current.spacing) {
                member.target = emergeDot(near.target!);
                member.move = motion(from, member.target, curve, now);
                near.swell = { kind: "leave", start: now, rate: swellRate(curve), icon: true, anchor: { x: near.target!.x, y: near.target!.y } };
              } else {
                member.materialize = { direction: -1, motion: motion(0, 1, curve, now) };
              }
            }
            setGhosts([...members.current.values()].filter((o) => o.leaving));
            setMaterializing([...members.current.values()].filter((o) => o.materialize));
            plan();
          });
        };
      },
      press(id, down) {
        const m = members.current.get(id);
        if (!m || !m.target || m.pressed === down) return;
        const now = clock();
        const full = pressScale(m.target.width, m.target.height);
        const s = scalarAt(m.pressMotion, m.pressed ? full : 1, now);
        m.glow = { from: glowLevel(m.pressed, now - m.glow.at, m.glow.from), at: now };
        m.pressed = down;
        const curves = pressCurves(m.target.width, m.target.height);
        m.pressMotion = motion(s, down ? full : 1, down ? curves.press : curves.release, now);
        clearTimeout(m.leanTimer);
        m.leanTimer = 0;
        if (down) m.lean = null;
        // Let go, the lean goes back on the same spring as the swell, past rest with it.
        else if (m.lean) m.lean = motion(leanAt(m, now), NO_STRETCH, curves.release, now);
        plan();
      },
      lean(id, clientX, clientY) {
        const m = members.current.get(id);
        if (!m || !m.target || !m.pressed) return;
        // The glass's drawn from maps (workers', each change a new filter): its small, slow lean no more often than this.
        const take = () => {
          m.leanTimer = 0;
          if (!m.pressed || !m.target) return;
          const r = m.element.getBoundingClientRect();
          const to = pressStretch(m.target.width, m.target.height, m.leanTo.x - (r.left + r.width / 2), m.leanTo.y - (r.top + r.height / 2));
          const now = clock();
          const from = leanAt(m, now);
          const last = m.lean?.to ?? NO_STRETCH;
          if (Math.max(Math.abs(to.x - last.x), Math.abs(to.y - last.y), Math.abs(to.width - last.width), Math.abs(to.height - last.height)) < LEAN_STEP) return;
          m.lean = motion(from, to, STRETCH_CURVE, now);
          m.leanAt = now;
          plan();
        };
        m.leanTo = { x: clientX, y: clientY };
        const wait = m.leanAt + LEAN_EVERY - clock();
        if (wait <= 0) take();
        else if (!m.leanTimer) m.leanTimer = window.setTimeout(take, wait);
      },
    }),
    [measure, plan],
  );

  // Development: the container's state, for tests (window.__glassContainers).
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const w = window as unknown as { __glassContainers?: Set<unknown> };
    const entry = { members: members.current, timeline, live, tick: () => tick() };
    (w.__glassContainers ??= new Set()).add(entry);
    return () => void w.__glassContainers?.delete(entry);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tick is stable (refs only)
  }, []);

  // Every render of the container (members re-render with it) may have moved things.
  useLayoutEffect(() => {
    measure();
  });
  // Scheme, tint amount or spacing: new maps; the filter space (another display): new filters.
  const space = useFilterSpace();
  useLayoutEffect(() => {
    plan();
  }, [scheme, tintAmount, spacing, margin, space, plan, tintLayer]);
  useEffect(() => {
    const element = root.current;
    const pendingTimelines = pending.current;
    const memberMap = members.current;
    const warm = warmPieces.current;
    const onResize = () => requestAnimationFrame(() => plan());
    const onScrollEnd = () => scrolled();
    window.addEventListener("resize", onResize);
    window.addEventListener("scrollend", onScrollEnd, { capture: true, passive: true });
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scrollend", onScrollEnd, { capture: true });
      cancelAnimationFrame(frame.current);
      if (timeline.current) retire(timeline.current, -1);
      for (const p of warm.values()) releaseHold(p);
      warm.clear();
      // Still in the document (StrictMode's second setup, a hidden Activity): the live stacks and the shown run come back with it.
      if (element?.isConnected) return;
      mounted.current = false;
      timeline.current = null;
      for (const old of pendingTimelines.splice(0)) retire(old, -1);
      const L = live.current;
      live.current = null;
      if (L) {
        for (const f of L.frames) for (const c of f.clusters) for (const p of c.patches) releaseHold(p);
        for (const p of L.shownPatches) releaseHold(p);
      }
      for (const m of memberMap.values()) {
        clearTimeout(m.leanTimer);
        m.leanTimer = 0;
      }
    };
     
  }, [plan]);

  return (
    <ContainerContext.Provider value={api}>
      <div ref={root} className={`glass-container${className ? ` ${className}` : ""}`} style={{ position: "relative", isolation: "isolate", ...style }}>
        <div ref={glassLayer} aria-hidden="true" className="glass-container__glass" style={{ position: "absolute", zIndex: -1, pointerEvents: "none", visibility: "hidden" }}>
          <div ref={defsHost} className="glass-effect__defs" />
          {["frost", "lens", "finish", "tint"].map((stage) => (
            <span key={stage} className="glass-effect__layer" style={{ inset: 0 }} />
          ))}
        </div>
        <div ref={liveHost} style={{ display: "contents" }} />
        {/*
          Over the glass, not under it (they lie outside its shapes): anything moving under a backdrop filter damages it, and Chrome grows that damage by
          the filter's blur reach, to every filter it then touches (a drag: every stack on the page, ~500 render passes a frame, 45 fps; so, ~125).
        */}
        <div ref={shadowHost} aria-hidden="true" className="glass-container__shadows" style={{ position: "absolute", inset: 0, zIndex: -1, pointerEvents: "none" }} />
        {materializing.map((m) => (
          <Materializing key={m.id} member={m} />
        ))}
        {children}
        {ghosts.map((m) =>
          m.target ? (
            <Ghost key={m.id} member={m} scheme={scheme} />
          ) : null,
        )}
      </div>
    </ContainerContext.Provider>
  );
}

/** A member drawn as its own glass while it materializes (fades in from 1.2×) or dematerializes. */
function Materializing({ member }: { member: Member }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const step = () => {
      const el = ref.current;
      const mz = member.materialize;
      if (!el || !mz) return;
      const p = Math.min(1, Math.max(0, progress(mz.motion.curve, clock() - mz.motion.start)));
      const shown = mz.direction === 1 ? p : 1 - p;
      el.style.setProperty("--glass-alpha", String(shown));
      el.style.transform = `scale(${MATERIALIZE_SCALE + (1 - MATERIALIZE_SCALE) * shown})`;
      if (member.content) member.content.style.opacity = member.leaving ? "0" : String(shown);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(raf);
  }, [member]);
  const t = member.target!;
  return (
    <div ref={ref} style={{ position: "absolute", left: t.x, top: t.y, width: t.width, height: t.height, pointerEvents: "none", zIndex: -1 }}>
      <GlassEffect glass={{ ...member.glass, interactive: false }} shape={member.shape} width={member.width} height={member.height} margin={12} scales standalone />
    </div>
  );
}

/** A member that left the page: its last content, fading out where its glass goes. */
function Ghost({ member, scheme }: { member: Member; scheme: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const from = member.move?.from ?? member.target!;
    const step = () => {
      const el = ref.current;
      if (!el) return;
      const m = member.move ?? member.materialize?.motion;
      const p = m ? Math.min(1, Math.max(0, progress(m.curve, clock() - m.start))) : 1;
      el.style.opacity = String(1 - p);
      el.style.filter = `blur(${6 * p}px)`;
      if (member.move) {
        const f = frameAt(member.move, member.target!, clock());
        el.style.transform = `translate(${f.x + f.width / 2 - (from.x + from.width / 2)}px, ${f.y + f.height / 2 - (from.y + from.height / 2)}px)`;
      }
      if (p < 1) raf = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(raf);
  }, [member]);
  const f = member.move?.from ?? member.target!;
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="glass-effect__content"
      style={{ position: "absolute", left: f.x, top: f.y, width: f.width, height: f.height, pointerEvents: "none", color: scheme === "dark" ? "#fff" : "#000" }}
    >
      {member.children}
    </div>
  );
}

/**
 * The filter of a union's shadow: the shapes' alpha blurred and offset, outside the shapes. Its
 * id, in a `<svg>` in the host itself (what's up there can't be lost, which would leave the shapes as they are, black).
 */
function shadowFilter(host: HTMLElement, { dy, sigma }: ReturnType<typeof shadowParams>): string {
  const id = `glass-shadow-${dy.toFixed(1)}-${sigma.toFixed(1)}`.replace(/\./g, "_");
  if (host.querySelector(`#${id}`)) return id;
  const ns = "http://www.w3.org/2000/svg";
  const make = (tag: string, attributes: Record<string, string | number>, ...children: Element[]) => {
    const element = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
    element.append(...children);
    return element;
  };
  const svg = make(
    "svg",
    { width: 0, height: 0, "aria-hidden": "true", style: "position: absolute" },
    make(
      "filter",
      { id, filterUnits: "userSpaceOnUse", x: -1000, y: -1000, width: 6000, height: 6000, "color-interpolation-filters": "sRGB" },
      make("feGaussianBlur", { in: "SourceAlpha", stdDeviation: sigma, result: "soft" }),
      make("feOffset", { in: "soft", dy, result: "moved" }),
      make("feComposite", { in: "moved", in2: "SourceAlpha", operator: "out" }),
    ),
  );
  host.appendChild(svg);
  return id;
}

/** A frame without a press: its center, its resting size (whole device pixels). */
function restFrame(at: Frame, width: number, height: number): Frame {
  const dpr = window.devicePixelRatio || 1;
  return { x: Math.round((at.x + (at.width - width) / 2) * dpr) / dpr, y: Math.round((at.y + (at.height - height) / 2) * dpr) / dpr, width, height };
}

function edgeResidualDevicePx(at: GeometryShape[], end: GeometryShape[], dpr: number): number {
  if (at.length !== end.length) return Infinity;
  let residual = 0;
  for (let i = 0; i < at.length; i += 1) {
    if (at[i].member !== end[i].member) return Infinity;
    const shape = at[i].frame;
    const frame = end[i].frame;
    residual = Math.max(
      residual,
      Math.abs((shape.x - frame.x) * dpr),
      Math.abs((shape.y - frame.y) * dpr),
      Math.abs((shape.x + shape.width - frame.x - frame.width) * dpr),
      Math.abs((shape.y + shape.height - frame.y - frame.height) * dpr),
    );
  }
  return residual;
}

function sameDeviceEdges(at: GeometryShape[], end: GeometryShape[], dpr: number): boolean {
  if (at.length !== end.length) return false;
  const snap = (v: number) => Math.round(v * dpr);
  return at.every(({ member, frame: shape }, i) => {
    const frame = end[i].frame;
    return member === end[i].member &&
      snap(shape.x) === snap(frame.x) &&
      snap(shape.y) === snap(frame.y) &&
      snap(shape.x + shape.width) === snap(frame.x + frame.width) &&
      snap(shape.y + shape.height) === snap(frame.y + frame.height);
  });
}

function releaseHold(held: { release: () => void }) {
  const release = held.release;
  held.release = () => {};
  release();
}

/** A member's lean at `now`. */
function leanAt(m: Member, now: number): Stretch {
  const l = m.lean;
  if (!l) return NO_STRETCH;
  // (Past its end a spring is where it's going: its last frame must leave nothing on the element.)
  if (now >= l.end) return l.to;
  const p = progress(l.curve, now - l.start);
  return { x: l.from.x + (l.to.x - l.from.x) * p, y: l.from.y + (l.to.y - l.from.y) * p, width: l.from.width + (l.to.width - l.from.width) * p, height: l.from.height + (l.to.height - l.from.height) * p };
}
/** The lean's target is taken up at most this often (ms), and for a change of at least this (pt). */
const LEAN_EVERY = 40;
const LEAN_STEP = 0.1;

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** On the device's pixel grid: maps stay 1:1 on it (fractions would resample them, and shimmer as they move). */
function snapFrame(f: Frame): Frame {
  const dpr = window.devicePixelRatio || 1;
  const x = Math.round(f.x * dpr) / dpr;
  const y = Math.round(f.y * dpr) / dpr;
  return { x, y, width: Math.round(f.width * dpr) / dpr, height: Math.round(f.height * dpr) / dpr };
}

/** A member's shape for the merged field, on a layer at (`layer.x`, `layer.y`). */
function sceneShape(member: Member, f: Frame, layer: { x: number; y: number }, tints: string[]): SceneShape {
  const radius = cornerRadius(member.shape, f.width, f.height);
  const circle = member.shape.type === "circle";
  const size = circle ? Math.min(f.width, f.height) : 0;
  const box = circle ? { x: f.x + (f.width - size) / 2, y: f.y + (f.height - size) / 2, width: size, height: size } : f;
  return {
    x: round3(box.x - layer.x),
    y: round3(box.y - layer.y),
    width: round3(box.width),
    height: round3(box.height),
    radius: round3(radius),
    continuous: !circle && (member.shape.type === "capsule" || member.shape.type === "rect" ? (member.shape.style ?? "continuous") === "continuous" : false),
    tint: tints.length > 1 ? tints.indexOf(member.glass.tint ?? "") : -1,
    // Pressed glass keeps its resting size's tables (and the container's look doesn't change with a press).
    tableSize: Math.min(member.width, member.height),
  };
}

function boundsOf(frames: Frame[]): Frame {
  const x = Math.min(...frames.map((f) => f.x));
  const y = Math.min(...frames.map((f) => f.y));
  return { x, y, width: Math.max(...frames.map((f) => f.x + f.width)) - x, height: Math.max(...frames.map((f) => f.y + f.height)) - y };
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
