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
import { GlassEffect, type GlassShape, labelColor } from "./primitive";
import { parseColor, type Rgba } from "../engine/color";
import { glassFilters, stagesFor } from "../engine/filter";
import { composeMaps, LiveFilter } from "../engine/liveFilter";
import { warmWorkers } from "../engine/pool";
import { acquireMaps } from "../engine/mapCache";
import { type LiveScene, liveScene, type MaterialMaps } from "../engine/maps";
import type { MapRequest } from "../engine/rasterize";
import { liveClusters, scenePatches, type SceneShape } from "../engine/scene";
import { fitMargins } from "../engine/viewportMargins";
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
} from "../motion/motion";
import { materialFor } from "../material";
import { useGlassSettings, useMaterialsVersion } from "./settings";
import { type ContainerApi, ContainerContext, type MemberSpec } from "./container-context";
import { globalId } from "./ids";
import { useBackdropRootWarning } from "./backdrop-root";
import { useFilterSpace } from "./srgb";
import { now } from "./testing";

export type { GlassAnimation, GlassTransition } from "../motion/motion";
export { useGlassContainer } from "./container-context";

/** SwiftUI's GlassEffectContainer default. */
const DEFAULT_SPACING = 8;
const MARGIN = 40;
const SAMPLE_RATE = 60;
const LIVE_MARGIN = 12;
/** ms without movement before a live container goes back to its resting maps. */
const LIVE_HOLD = 120;
/** Updates closer than this (ms) mean members are being moved continuously, so there is no morph to plan ahead. */
const CONTINUOUS = 60;
const LIVE_PENDING = 3;

type Member = MemberSpec & {
  id: string;
  order: number;
  target: Frame | null;
  move: Motion<Frame> | null;
  pressMotion: Motion<number> | null;
  pressed: boolean;
  glow: { from: number; at: number };
  materialize: { direction: 1 | -1; motion: Motion<number> } | null;
  leaving: boolean;
  fadeIn: Motion<number> | null;
  hidden: boolean;
  scale: number;
  /** While live: where its glass is on screen, which its content follows. */
  drawn: Frame | null;
  shadow: HTMLDivElement | null;
  reshape: Motion<Frame> | null;
  drawnUnion: string | undefined;
  swell: Swell | null;
  lean: Motion<Stretch> | null;
  leanAt: number;
  leanTimer: number;
  leanTo: { x: number; y: number };
};

type LiveFrame = {
  seq: number;
  clusters: {
    shapes: { member: Member; frame: Frame }[];
    tints: string[];
    patches: { maps: MaterialMaps | null; region: Frame; release: () => void }[];
  }[];
};

type LivePieces = { maps: MaterialMaps | null; release: () => void };

type LiveStack = {
  element: HTMLDivElement;
  filter: LiveFilter;
  layer: Frame;
  /** A lone member moves and scales with the layer itself; a cluster's members move inside its filter. */
  lone: Member | null;
  rest: Frame | null;
  transform: string;
  place: string;
  moving: boolean;
};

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
  shown: number;
  end: number;
};

let nextTimeline = 1;

const clock = now;

/**
 * SwiftUI's `GlassEffectContainer(spacing:)`: the GlassEffects inside merge
 * within `spacing` of each other and draw through one filter. Members with an
 * `id` morph along `animation` when they move, change shape, appear or leave
 * (null applies changes at once).
 */
export function GlassEffectContainer({
  spacing = DEFAULT_SPACING,
  animation = "default",
  draggable = false,
  tintLayer = false,
  still = false,
  margin,
  children,
  className,
  style,
}: {
  spacing?: number;
  /** pt past the members. The default, 40, is cut back to the viewport; a value given here isn't. */
  margin?: number;
  animation?: GlassAnimation | null;
  /**
   * For members moved directly (dragged). Keeps one filter stack per cluster even at rest, costing more render
   * passes: stacks created on touch hold their first frame ~250 ms in Chrome while their maps decode.
   */
  draggable?: boolean;
  /** Draw tints in a filter of their own: fewer passes, for glass that moves with what's under it. */
  tintLayer?: boolean;
  /** Reduced motion: presses neither scale nor lean. */
  still?: boolean;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const root = useRef<HTMLDivElement>(null);
  useBackdropRootWarning(root);
  const glassLayer = useRef<HTMLDivElement>(null);
  const defsHost = useRef<HTMLDivElement>(null);
  const members = useRef(new Map<string, Member>());
  const order = useRef(0);
  const { scheme, tintAmount } = useGlassSettings();
  const [ghosts, setGhosts] = useState<Member[]>([]);
  const [materializing, setMaterializing] = useState<Member[]>([]);
  const timeline = useRef<Timeline | null>(null);
  const frame = useRef(0);
  const settings = useRef({ spacing, animation, scheme, tintAmount, still });
  settings.current = { spacing, animation, scheme, tintAmount, still };
  const pressedScale = useCallback((target: Frame) => (settings.current.still ? 1 : pressScale(target.width, target.height)), []);
  const fixedMargin = useRef(margin);
  fixedMargin.current = margin;
  const alwaysLive = useRef(draggable);
  alwaysLive.current = draggable;
  const tintLayerRef = useRef(tintLayer);
  tintLayerRef.current = tintLayer;
  const dirty = useRef(false);
  const replan = useRef(false);
  const live = useRef<Live | null>(null);
  const liveHost = useRef<HTMLDivElement>(null);
  const shadowHost = useRef<HTMLDivElement>(null);
  const warmPieces = useRef(new Map<string, LivePieces>());
  const shownFrames = useRef(new Map<string, Frame>());
  const warmedTables = useRef("");
  const lastMove = useRef(-Infinity);

  const variant = useCallback(() => {
    for (const m of members.current.values()) if (!m.leaving) return m.glass.variant ?? "regular";
    return "regular";
  }, []);

  const geometry = useCallback((now: number) => {
    const shapes: { member: Member; frame: Frame }[] = [];
    const unions = new Map<string, { member: Member; frame: Frame }>();
    const joining: Member[] = [];
    const sorted = [...members.current.values()].sort((a, b) => a.order - b.order);
    for (const m of sorted) {
      if (!m.target || m.hidden || (m.glass.variant ?? "regular") === "identity" || m.materialize) continue;
      let f = frameAt(m.move, m.target, now);
      const s = scalarAt(m.pressMotion, m.pressed ? pressedScale(m.target) : 1, now) * m.scale;
      f = stretchFrame(scaleFrame(f, s), leanAt(m, now));
      if (m.swell && m.swell.kind !== "union") f = swollen(f, m.swell, now);
      if (f.width < 0.5 || f.height < 0.5) continue;
      if (m.union) {
        const u = unions.get(m.union);
        if (u) {
          const x = Math.min(u.frame.x, f.x);
          const y = Math.min(u.frame.y, f.y);
          u.frame = { x, y, width: Math.max(u.frame.x + u.frame.width, f.x + f.width) - x, height: Math.max(u.frame.y + u.frame.height, f.y + f.height) - y };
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
    for (const m of joining) shapes.push({ member: m, frame: unions.get(m.union!)!.frame });
    return shapes.map((shape) => {
      const { reshape, swell } = shape.member;
      const flowed = reshape ? lerpFrame(reshape.from, shape.frame, progress(reshape.curve, now - reshape.start)) : shape.frame;
      return { ...shape, frame: swell?.kind === "union" && !swell.icon ? swollen(flowed, swell, now) : flowed };
    });
  }, []);

  const requestAt = useCallback(
    (now: number, layer: Frame, tints: string[], moving = false): MapRequest | null => {
      const shapes = geometry(now);
      if (!shapes.length) return null;
      const sceneShapes = shapes.map(({ member, frame: f }) => sceneShape(member, f, layer, tints));
      const resolution = Math.max(1, Math.round(window.devicePixelRatio || 1));
      return {
        scene: { shapes: sceneShapes, smoothness: settings.current.spacing },
        layer: { width: layer.width, height: layer.height },
        resolution,
        tints: tints.length > 1 ? tints.filter(Boolean).length : 0,
        // Motion frames build merged tone at 1 px per pt: 4-9x faster, and the motion hides it.
        ...(moving ? { detail: 1 } : {}),
      };
    },
    [geometry],
  );

  const tintList = useCallback(() => {
    const list: string[] = [];
    for (const m of [...members.current.values()].sort((a, b) => a.order - b.order)) {
      if ((m.leaving && !m.move) || m.hidden || !m.target) continue;
      const t = m.glass.tint ?? "";
      if (!list.includes(t)) list.push(t);
    }
    // Untinted must come last: the weight maps cover only the tinted ones.
    return list.includes("") ? [...list.filter(Boolean), ""] : list;
  }, []);

  const material = useCallback(() => {
    const v = variant();
    return v === "identity" ? null : materialFor(v, settings.current.scheme, settings.current.tintAmount);
  }, [variant]);

  const plan = useCallback(() => {
    const host = defsHost.current;
    const container = root.current;
    const mat = material();
    if (!host || !container) return;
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
    const boxes = times.flatMap((t) => geometry(t).map((g) => g.frame));
    const old = timeline.current;
    if (!boxes.length || !mat) {
      if (old) retire(old, -1);
      timeline.current = null;
      if (glassLayer.current) glassLayer.current.style.visibility = "hidden";
      container.dataset.ready = boxes.length && variant() !== "identity" ? "false" : "true";
      return;
    }
    const bounds = boundsOf(boxes);
    const layer = planLayer(bounds);
    const tints = tintList();
    const tintColors = tints.filter(Boolean).map((t) => parseColor(t)).filter((c): c is Rgba => !!c);
    const tint = tints.length > 1 ? tintColors : tints[0] ? (tintColors[0] ?? null) : null;
    const id = globalId(`glass-container-${nextTimeline++}`);
    const next: Timeline = { layer, samples: [], shown: -1, end };
    next.samples = times.map((time, i) => {
      const request = requestAt(time, layer, tints, times.length > 1 && i < times.length - 1);
      const sample: Sample = { time, request, maps: null, release: () => {}, filterId: `${id}-${i}` };
      if (request) {
        sample.release = acquireMaps(mat, request, (maps) => {
          if (timeline.current !== next) return;
          const own = tintLayerRef.current && maps.tints > 0 ? { ...maps, tintLayer: true } : maps;
          sample.maps = own;
          host.appendChild(glassFilters(sample.filterId, mat, own, tint, layer.width, layer.height));
          tick();
        });
      }
      return sample;
    });
    timeline.current = next;
    container.dataset.ready = "false";
    // The old run's on-screen sample stays up until the new run has one to show.
    if (old) {
      old.samples.forEach((s, i) => {
        if (i === old.shown) return;
        s.release();
        s.release = () => {};
      });
      pending.current.push(old);
    }
    tick();
  }, [geometry, material, requestAt, tintList]);

  const pending = useRef<Timeline[]>([]);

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

  /** Layers cut back to the viewport must grow to cover what scrolled into view. */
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
    if (wanted.x < t.layer.x || wanted.y < t.layer.y || wanted.x + wanted.width > t.layer.x + t.layer.width || wanted.y + wanted.height > t.layer.y + t.layer.height) plan();
  }

  function retire(t: Timeline, keep: number) {
    t.samples.forEach((s, i) => {
      if (i === keep) return;
      s.release();
      defsHost.current?.querySelector(`#${CSS.escape(`${s.filterId}-lens`)}`)?.parentElement?.remove();
    });
  }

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
      const s = m.drawn ? m.drawn.width / (m.target.width * m.scale) : scalarAt(m.pressMotion, m.pressed ? pressedScale(m.target) : 1, now) * (f.width / moved.width);
      const sy = m.drawn ? m.drawn.height / (m.target.height * m.scale) : s + lean.height / m.target.height;
      const sx = s + lean.width / m.target.width;
      const content = m.content;
      if (content) {
        const dx = f.x + lean.x + f.width / 2 - (m.target.x + m.target.width / 2);
        const dy = f.y + lean.y + f.height / 2 - (m.target.y + m.target.height / 2);
        content.style.transform = dx || dy || sx !== 1 || sy !== 1 ? `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` : "";
        if (m.fadeIn) {
          const p = Math.min(1, Math.max(0, progress(m.fadeIn.curve, now - m.fadeIn.start)));
          content.style.opacity = p < 1 ? String(p) : "";
          content.style.filter = p < 1 ? `blur(${6 * (1 - p)}px)` : "";
          if (now >= m.fadeIn.end) m.fadeIn = null;
          else moving = true;
        }
      }
      if (swell) {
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
    placeShadows(now);
    if (live.current) {
      if (liveStep(now)) frame.current = requestAnimationFrame(tick);
      return;
    }
    const t = timeline.current;
    if (t) {
      let best = -1;
      for (let i = 0; i < t.samples.length; i += 1) {
        if (t.samples[i].time > now + 4) break;
        if (t.samples[i].maps) best = i;
      }
      if (best >= 0 && best !== t.shown) show(t, best);
      if (best < t.samples.length - 1 || t.shown < t.samples.length - 1) moving = true;
    }
    if (moving) frame.current = requestAnimationFrame(tick);
    else if (t && t.samples.length > 1) plan(); // At rest: replan on a layer fitted to where things ended.
  }

  function show(t: Timeline, index: number) {
    const layerEl = glassLayer.current;
    const sample = t.samples[index];
    if (!layerEl || !sample.maps) return;
    const stages = stagesFor(sample.maps);
    const spans = [...layerEl.querySelectorAll<HTMLElement>(".glass-effect__layer")];
    stages.forEach((stage, i) => {
      const span = spans[i];
      if (!span) return;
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
    t.samples.forEach((s, i) => {
      if (i < index && i !== previous) {
        s.release();
        s.release = () => {};
      }
    });
    for (const old of pending.current.splice(0)) retire(old, -1);
    for (const element of liveLeftovers.current.splice(0)) element.remove();
    requestAnimationFrame(() => {
      t.samples.forEach((s, i) => {
        if (i < index) document.getElementById(`${s.filterId}-lens`)?.parentElement?.remove();
      });
    });
  }

  const liveLeftovers = useRef<HTMLElement[]>([]);

  /** Live mode until rest: nothing is planned ahead, and only merged regions are waited on. */
  function startLive() {
    const container = root.current;
    if (!container) return;
    if (!live.current) {
      live.current = { scene: null, sceneKey: "", stacks: new Map(), pieces: warmPieces.current, frames: [], nextSeq: 1, shownSeq: 0, signature: "", lastChange: clock(), shownPatches: [], resting: false };
      for (const m of members.current.values()) m.drawn = m.target && !m.union ? (shownFrames.current.get(m.id) ?? m.target) : null;
      // Queued resting samples (a press spring is a whole scene per frame) would otherwise build before any live frame.
      const t = timeline.current;
      t?.samples.forEach((sample, i) => {
        if (i === t.shown) return;
        sample.release();
        sample.release = () => {};
      });
    }
    tick();
  }

  function liveStep(now: number): boolean {
    const L = live.current!;
    const mat = material();
    const shapes = geometry(now).map(({ member, frame: f }) => ({ member, frame: snapFrame(f) }));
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
    if (!moving && !L.frames.length && signature === L.signature && now - L.lastChange > LIVE_HOLD) {
      if (!alwaysLive.current) return endLive();
      if (!L.resting) {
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

  function endLive(): boolean {
    const L = live.current;
    live.current = null;
    if (L) {
      for (const f of L.frames) for (const c of f.clusters) for (const p of c.patches) p.release();
      for (const p of L.shownPatches) p.release();
      for (const stack of L.stacks.values()) liveLeftovers.current.push(stack.element);
    }
    for (const m of members.current.values()) m.drawn = null;
    plan();
    return false;
  }

  /** Nothing in flight is ever dropped for a newer frame. */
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
    // Merging members move inside a filter, and any change to a filter redraws every filter on the page, so once
    // anything merges everything goes in one filter (a merged drag: 568 render passes a frame down to 297).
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
        // Relative to their region, so a member coming back to a place finds its patches already built.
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
    for (const old of L.frames.splice(0, index)) for (const c of old.clusters) for (const p of c.patches) p.release();
    L.frames.shift();
    for (const p of L.shownPatches) p.release();
    L.shownPatches = next.clusters.flatMap((c) => c.patches);
    L.shownSeq = next.seq;
  }

  function warmLive() {
    const mat = material();
    if (!mat || (live.current && !live.current.resting)) return;
    const resolution = Math.max(1, Math.round(window.devicePixelRatio || 1));
    const shapes = geometry(clock()).map(({ member, frame: f }) => ({ member, frame: snapFrame(f) }));
    if (!shapes.length) return;
    const warm = { scene: liveScene(mat, shapes.map(({ member, frame: f }) => sceneShape(member, f, { x: 0, y: 0 }, [])), resolution), pieces: warmPieces.current };
    // A changed scene orphans old pieces: let them go now and then.
    if (warm.pieces.size > 64) {
      for (const p of warm.pieces.values()) p.release();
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

  function pieceEntries(L: Pick<Live, "scene" | "pieces">, shapes: LiveFrame["clusters"][number]["shapes"], mat: NonNullable<ReturnType<typeof material>>, resolution: number) {
    const scene = L.scene!;
    return shapes.map(({ member, frame: at }) => {
      // Resting pieces stretched to the pressed frame: a filter of new images mid-press stalled the first drag's first
      // frames ~220 ms. At rest, plan() brings back the exact pressed maps.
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
      // A lone member's press is a CSS scale of its stack, leaving its filter untouched: any filter change redraws every
      // filter on the page, and the press spring cost a drag's first ~200 ms at ~35 ms a frame.
      const lone = stack.lone && !stack.lone.union ? entries[0] : null;
      const atRest = lone ? restFrame(lone.at, lone.width, lone.height) : null;
      const b = atRest ?? boundsOf(entries.map((e) => e.at));
      // Whole device pixels, with members at a fixed place in it, so a lone member's filter never changes.
      const dpr = window.devicePixelRatio || 1;
      const snap = (v: number) => Math.round(v * dpr) / dpr;
      // Tight margins on moving stacks: Chrome redraws every filter the moving one's damage touches, and that grows with
      // the reach (a merged drag: 40 pt ~40 fps, 12 pt ~65). Stacks left alone keep theirs, since any rebuild redraws every filter.
      const place = JSON.stringify(entries.map((e) => [e.at.x, e.at.y, e.at.width, e.at.height]));
      if (L.resting) stack.moving = false;
      else if (stack.place && stack.place !== place) stack.moving = true;
      stack.place = place;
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
      for (const shadow of stack.element.querySelectorAll(".glass-container__shadow")) shadowHost.current?.appendChild(shadow);
      stack.element.remove();
      L.stacks.delete(key);
    }
    if (glassLayer.current) glassLayer.current.style.visibility = "hidden";
    if (root.current) root.current.dataset.ready = "false";
    if (timeline.current) retire(timeline.current, -1);
    timeline.current = null;
    for (const old of pending.current.splice(0)) retire(old, -1);
    for (const element of liveLeftovers.current.splice(0)) element.remove();
    for (const { entries } of clusters) {
      for (const e of entries) {
        if (e.member.union) continue;
        e.member.drawn = e.at;
        drawMember(e.member);
      }
    }
    return true;
  }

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
      tints.some(Boolean),
    );
    const id = globalId(`glass-container-${nextTimeline++}`);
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

  /** Only a size change touches the filter: a filter left alone isn't rebuilt. */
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
   * Overlapping shadows: iOS draws one for the union, none of it under the glass, while Chrome would add box shadows up.
   * So close members' shapes go through one filter that blurs them together and keeps what falls outside them.
   */
  function placeShadows(now: number) {
    const host = shadowHost.current;
    if (!host) return;
    const shapes = geometry(now);
    const size = shapes.length ? Math.max(...shapes.map(({ member }) => Math.min(member.width, member.height))) : 0;
    const plain = variant() !== "regular";
    const params = shadowParams(size, settings.current.scheme);
    const reach = 3 * params.sigma + params.dy;
    const drawn = shapes.filter(({ member }) => !member.union);
    // Only at rest: a filter on moving shadows is one more thing every other filter redraws for (a merged drag at 30 updates/s, not 50).
    const resting = !live.current || live.current.resting;
    const united = resting && !plain && params.alpha > 0 && drawn.some((a, i) => drawn.some((b, j) => j > i && gap(a.frame, b.frame) < reach));
    const shadow = plain || united ? "none" : glassShadow(size, settings.current.scheme);
    host.style.filter = united ? `url(#${shadowFilter(host, params)})` : "";
    // Strength as opacity: in the filter, the faint alpha would round to a few 8-bit levels.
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

  /** Left behind, a union's shadow is a solid black shape once the filter on the shadows goes. */
  function forget(m: Member) {
    m.shadow?.remove();
    members.current.delete(m.id);
  }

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

  function unionOrigin(member: Member, before: Map<string, Frame>): Frame | null {
    const t = member.target!;
    const cx = t.x + t.width / 2;
    const cy = t.y + t.height / 2;
    for (const f of before.values()) if (cx >= f.x && cx <= f.x + f.width && cy >= f.y && cy <= f.y + f.height) return f;
    return null;
  }

  const measure = useCallback(() => {
    dirty.current = false;
    const container = root.current;
    if (!container) return;
    const origin = container.getBoundingClientRect();
    // Under a scaled ancestor (a sheet), rects are on screen but frames are in layout space.
    const k = container.offsetWidth && origin.width ? container.offsetWidth / origin.width : 1;
    const now = clock();
    const anim = settings.current.animation;
    const curve = anim ? curveOf(anim) : null;
    let changed = replan.current;
    replan.current = false;
    let moved = false;
    let resized = false;
    const current = (m: Member) => (m.target ? frameAt(m.move, m.target, now) : null);
    const resting = [...members.current.values()].filter((m) => m.target && !m.leaving && !m.materialize);
    for (const m of members.current.values()) {
      if (m.leaving || !m.element.isConnected) continue;
      const r = m.element.getBoundingClientRect();
      // A member's own transform is not its layout: measure its untransformed box.
      const target = { x: (r.left - origin.left) * k, y: (r.top - origin.top) * k, width: m.width, height: m.height };
      if (m.element.style.transform) {
        target.x += (r.width * k - m.width) / 2;
        target.y += (r.height * k - m.height) / 2;
      }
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
        m.target = target;
        if (!curve || m.transition === "identity" || !resting.length) continue;
        const near = resting.filter((o) => o !== m).sort((a, b) => gap(a.target!, target) - gap(b.target!, target))[0];
        if (m.transition === "matchedGeometry" && near && gap(current(near)!, target) < settings.current.spacing) {
          m.move = motion(emergeDot(current(near)!), target, curve, now + EMERGE_DELAY);
          m.fadeIn = motion(0, 1, curve, now);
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
    const reunited = [...members.current.values()].filter((m) => m.drawnUnion !== m.union);
    if (reunited.length) {
      for (const m of reunited) m.drawnUnion = m.union;
      if (curve) {
        const before = shownFrames.current;
        for (const member of reunited) {
          const from = before.get(member.id) ?? (member.target ? unionOrigin(member, before) : null);
          if (from) member.reshape = motion(from, member.target ?? from, curve, now + UNION_DELAY);
        }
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
          queueMicrotask(() => {
            if (members.current.get(id) !== member || member.element.isConnected) return;
            const now = clock();
            const anim = settings.current.animation;
            const curve = anim ? curveOf(anim) : null;
            // Members leaving in this same change aren't marked yet: none of them can be shrunk into.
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
        const full = pressedScale(m.target);
        const s = scalarAt(m.pressMotion, m.pressed ? full : 1, now);
        m.glow = { from: glowLevel(m.pressed, now - m.glow.at, m.glow.from), at: now };
        m.pressed = down;
        const curves = pressCurves(m.target.width, m.target.height);
        m.pressMotion = motion(s, down ? full : 1, down ? curves.press : curves.release, now);
        clearTimeout(m.leanTimer);
        m.leanTimer = 0;
        if (down) m.lean = null;
        // On release the lean returns on the release spring, overshooting with the swell.
        else if (m.lean) m.lean = motion(leanAt(m, now), NO_STRETCH, curves.release, now);
        plan();
      },
      lean(id, clientX, clientY) {
        const m = members.current.get(id);
        if (!m || !m.target || !m.pressed || settings.current.still) return;
        // Each lean change is a new filter, so the target is taken up at most every LEAN_EVERY ms.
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

  // No deps: every render of the container may have moved members.
  useLayoutEffect(() => {
    measure();
  });
  const space = useFilterSpace();
  const tables = useMaterialsVersion();
  useLayoutEffect(() => {
    plan();
  }, [scheme, tintAmount, spacing, margin, space, tables, plan]);
  useEffect(() => {
    const onResize = () => requestAnimationFrame(() => plan());
    const onScrollEnd = () => scrolled();
    window.addEventListener("resize", onResize);
    window.addEventListener("scrollend", onScrollEnd, { capture: true, passive: true });
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scrollend", onScrollEnd, { capture: true });
      cancelAnimationFrame(frame.current);
      if (timeline.current) retire(timeline.current, -1);
      for (const p of warmPieces.current.values()) p.release();
      warmPieces.current.clear();
    };
  }, [plan]);

  return (
    <ContainerContext.Provider value={api}>
      <div ref={root} className={`glass-container${className ? ` ${className}` : ""}`} style={{ position: "relative", isolation: "isolate", ...style }}>
        <div ref={glassLayer} aria-hidden="true" className="glass-container__glass" style={{ position: "absolute", zIndex: -1, pointerEvents: "none", visibility: "hidden" }}>
          <div ref={defsHost} className="glass-effect__defs" />
          {["frost", "lens", "finish"].map((stage) => (
            <span key={stage} className="glass-effect__layer" style={{ inset: 0 }} />
          ))}
        </div>
        <div ref={liveHost} style={{ display: "contents" }} />
        {/* Shadows go over the glass (they lie outside its shapes): anything moving under a backdrop filter spreads damage to every filter it touches. */}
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
      style={{ position: "absolute", left: f.x, top: f.y, width: f.width, height: f.height, pointerEvents: "none", color: labelColor(scheme === "dark" ? "dark" : "light") }}
    >
      {member.children}
    </div>
  );
}

/** The `<svg>` lives in the host itself so it can't be lost: without the filter the shapes show as solid black. */
function shadowFilter(host: HTMLElement, { dy, sigma }: ReturnType<typeof shadowParams>): string {
  const id = globalId(`glass-shadow-${dy.toFixed(1)}-${sigma.toFixed(1)}`.replace(/\./g, "_"));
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

function restFrame(at: Frame, width: number, height: number): Frame {
  const dpr = window.devicePixelRatio || 1;
  return { x: Math.round((at.x + (at.width - width) / 2) * dpr) / dpr, y: Math.round((at.y + (at.height - height) / 2) * dpr) / dpr, width, height };
}

function leanAt(m: Member, now: number): Stretch {
  const l = m.lean;
  if (!l) return NO_STRETCH;
  // Past its end the spring must land exactly on its target, or the element keeps a transform and can't bake.
  if (now >= l.end) return l.to;
  const p = progress(l.curve, now - l.start);
  return { x: l.from.x + (l.to.x - l.from.x) * p, y: l.from.y + (l.to.y - l.from.y) * p, width: l.from.width + (l.to.width - l.from.width) * p, height: l.from.height + (l.to.height - l.from.height) * p };
}
const LEAN_EVERY = 40;
const LEAN_STEP = 0.1;

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** Maps must stay 1:1 on the device's pixel grid: fractions resample them, and they shimmer as they move. */
function snapFrame(f: Frame): Frame {
  const dpr = window.devicePixelRatio || 1;
  const x = Math.round(f.x * dpr) / dpr;
  const y = Math.round(f.y * dpr) / dpr;
  return { x, y, width: Math.round(f.width * dpr) / dpr, height: Math.round(f.height * dpr) / dpr };
}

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
    // Pressed glass keeps its resting size's tables, so a press doesn't change the container's look.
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
