"use client";

import { useGlassSettings } from "@adamexu/glass";
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { DeviceScreen } from "./Device";

const OUTER = { width: 466, height: 678, hinge: 8, edge: 59 };
const INNER = { width: 951, height: 669, radius: 55 };
const HALF = INNER.width / 2;
const PERSPECTIVE = 2800;
const SPRING = { response: 0.72, damping: 0.9 };
const FROST = { stops: [[0, 0], [0.2, 0.04], [0.45, 0.3], [0.7, 0.75], [1, 1]] as const, full: 0.6 };
const SHADE = { stops: [[0, 0.15], [0.6, 0.5], [1, 1]] as const, edge: 0.75, still: 0.5 };
const REACH = 1000;

type Point = [number, number];
type Screen = "outer" | "inner";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (edge: number, x: number) => {
  const t = Math.min(1, Math.max(0, x / edge));
  return t * t * (3 - 2 * t);
};

function arc(points: Point[], cx: number, cy: number, radius: number, from: number) {
  if (radius <= 0) return void points.push([cx, cy]);
  for (let i = 0; i <= 12; i++) {
    const t = from + (i / 12) * (Math.PI / 2);
    points.push([cx + radius * Math.cos(t), cy + radius * Math.sin(t)]);
  }
}

/** Points in (distance from the hinge, height), from the hinge top around to the hinge bottom: the inner clip joins two faces at the hinge. */
function face(length: number, height: number, hinge: number, edge: number): Point[] {
  const top = -height / 2;
  const bottom = height / 2;
  const points: Point[] = [];
  arc(points, hinge, top + hinge, hinge, Math.PI);
  arc(points, length - edge, top + edge, edge, 1.5 * Math.PI);
  arc(points, length - edge, bottom - edge, edge, 0);
  arc(points, hinge, bottom - hinge, hinge, 0.5 * Math.PI);
  return points;
}

const FRONT = face(HALF, INNER.height, 0, INNER.radius);
const BACK = face(OUTER.width, OUTER.height, OUTER.hinge, OUTER.edge);

/** `project` (for the screens' clip paths) and `matrix` (the panel's transform) must stay the same map, or the screens slip off the panel. */
function hinge(angle: number, origin: Point) {
  const [ox, oy] = origin;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const project = (r: number, y: number): Point => {
    const z = r * sin;
    const s = PERSPECTIVE / (PERSPECTIVE - z);
    return [ox + (-r * cos - ox) * s, oy + (y - oy) * s];
  };
  const matrix = (length: number, height: number) => {
    const k = sin / PERSPECTIVE;
    return `matrix3d(${[cos + ox * k, oy * k, -sin, k, 0, 1, 0, 0, 0, 0, 1, 0, -length * cos - ox * length * k, -height / 2 - oy * length * k, length * sin, 1 - length * k].join(",")})`;
  };
  return { project, matrix };
}

const polygon = (points: Point[], dx: number, dy: number) => `polygon(${points.map(([x, y]) => `${(x + dx).toFixed(2)}px ${(y + dy).toFixed(2)}px`).join(",")})`;

function ramp(from: number, to: number, stops: readonly (readonly [number, number])[]) {
  const marks = stops.map(([f, alpha]) => [from + (to - from) * f, alpha] as const).sort((a, b) => a[0] - b[0]);
  return `linear-gradient(90deg, ${marks.map(([x, alpha]) => `rgba(0,0,0,${alpha.toFixed(3)}) ${x.toFixed(1)}px`).join(", ")})`;
}

const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

const PARTS = ["stage", "rig", "body", "still", "panel", "inner", "outer", "panelShade", "stillShade", "veil", "innerFrost", "outerFrost"] as const;
type Part = (typeof PARTS)[number];
type Parts = Record<Part, HTMLDivElement | null>;

function setVisible(element: HTMLElement | null, visible: boolean) {
  if (element) element.style.visibility = visible ? "" : "hidden";
}

function setInert(element: HTMLElement | null, inert: boolean, focusFallback: string | undefined) {
  if (!element || element.inert === inert) return;
  if (inert && focusFallback && element.contains(document.activeElement)) document.getElementById(focusFallback)?.focus();
  element.inert = inert;
}

/**
 * As iOS folds: the hardware swings through content that stays put, frosting and darkening toward the free edge. Both screens
 * stay live and flat, as glass breaks under a 3D transform; only the bare panel is 3D and the screens are clipped to its projection.
 */
export function DuoDevice({ open, focusFallback, time, children }: { open: boolean; focusFallback?: string; time?: string; children: (screen: Screen) => ReactNode }) {
  const { scheme } = useGlassSettings();
  const parts = useRef(Object.fromEntries(PARTS.map((key) => [key, null])) as Parts);
  const ref = useMemo(
    () =>
      Object.fromEntries(
        PARTS.map((key) => [
          key,
          (element: HTMLDivElement | null) => {
            parts.current[key] = element;
          },
        ]),
      ) as Record<Part, (element: HTMLDivElement | null) => void>,
    [],
  );
  const motion = useRef({ angle: open ? 0 : Math.PI, velocity: 0, target: open ? 0 : Math.PI, frame: 0, last: 0 });
  const stageSize = useRef({ width: 0, height: 0 });

  const apply = useCallback(() => {
    const p = parts.current;
    const { width, height } = stageSize.current;
    if (!p.rig || !width) return;
    const angle = motion.current.angle;
    const progress = 1 - angle / Math.PI;
    const cx = width / 2;
    const cy = height / 2;
    const closed = { x: Math.round(cx - OUTER.width / 2), y: Math.round(cy) };
    const opened = { x: Math.round(cx - HALF) + HALF, y: Math.round(cy - INNER.height / 2) + INNER.height / 2 };
    const hx = lerp(closed.x, opened.x, progress);
    const hy = lerp(closed.y, opened.y, progress);
    p.rig.style.transform = `translate(${hx}px, ${hy}px)`;

    const atRest = angle === 0 || angle === Math.PI;
    const state = angle === 0 ? "inner" : angle === Math.PI ? "outer" : "folding";
    if (p.stage && p.stage.dataset.duo !== state) {
      p.stage.dataset.duo = state;
      setInert(p.inner, state === "outer", focusFallback);
      setInert(p.outer, state === "inner", focusFallback);
    }
    const showInner = angle < Math.PI;
    const showOuter = angle > Math.PI / 2;
    setVisible(p.inner, showInner);
    setVisible(p.outer, showOuter);
    setVisible(p.body, atRest);
    setVisible(p.still, !atRest);
    setVisible(p.panel, !atRest);
    for (const veil of [p.panelShade, p.stillShade]) setVisible(veil, !atRest);
    const front = angle < Math.PI / 2;
    setVisible(p.innerFrost, !atRest && front);
    setVisible(p.outerFrost, !atRest && !front);

    if (p.body && atRest) {
      const inner = angle === 0;
      Object.assign(p.body.style, {
        left: `${inner ? -HALF : 0}px`,
        top: `${inner ? -INNER.height / 2 : -OUTER.height / 2}px`,
        width: `${inner ? INNER.width : OUTER.width}px`,
        height: `${inner ? INNER.height : OUTER.height}px`,
        borderRadius: inner ? `${INNER.radius}px` : `${OUTER.hinge}px ${OUTER.edge}px ${OUTER.edge}px ${OUTER.hinge}px`,
      });
    }
    if (atRest) {
      if (p.inner) p.inner.style.clipPath = showInner ? `inset(0 round ${INNER.radius}px)` : "inset(50%)";
      if (p.outer) p.outer.style.clipPath = showOuter ? `inset(0 round ${OUTER.hinge}px ${OUTER.edge}px ${OUTER.edge}px ${OUTER.hinge}px)` : "inset(50%)";
      return;
    }

    const length = lerp(OUTER.width, HALF, progress);
    const tall = lerp(OUTER.height, INNER.height, progress);
    const { project, matrix } = hinge(angle, [cx - hx, cy - hy]);

    const stillEdge = lerp(OUTER.edge, INNER.radius, progress);
    const stillNear = lerp(OUTER.hinge, 0, progress);
    const stillBox = { left: "0px", top: `${-tall / 2}px`, width: `${length}px`, height: `${tall}px`, borderRadius: `${stillNear}px ${stillEdge}px ${stillEdge}px ${stillNear}px` };
    if (p.still) Object.assign(p.still.style, stillBox);
    if (p.stillShade) Object.assign(p.stillShade.style, stillBox, { opacity: `${SHADE.still * Math.pow(1 - progress, 1.5)}` });
    const panelEdge = front ? INNER.radius : OUTER.edge;
    const panelNear = front ? 0 : OUTER.hinge;
    const panelWidth = front ? HALF : OUTER.width;
    const panelHeight = front ? INNER.height : OUTER.height;
    if (p.panel) {
      Object.assign(p.panel.style, {
        width: `${panelWidth}px`,
        height: `${panelHeight}px`,
        transform: matrix(panelWidth, panelHeight),
        borderRadius: `${panelEdge}px ${panelNear}px ${panelNear}px ${panelEdge}px`,
        zIndex: front ? "1" : "4",
      });
    }

    const innerOffset: Point = [HALF, INNER.height / 2];
    if (p.inner) {
      const swung = front ? [...FRONT].reverse().map(([r, y]) => project(r, y)) : [];
      p.inner.style.clipPath = polygon([...FRONT, ...swung], innerOffset[0], innerOffset[1]);
    }
    const edgeX = project(panelWidth, 0)[0];
    const swing = front ? angle : Math.PI - angle;
    const frost = smoothstep(FROST.full, swing);
    if (p.panelShade) {
      const outline = (front ? FRONT : BACK).map(([r, y]) => project(r, y));
      Object.assign(p.panelShade.style, { clipPath: polygon(outline, REACH, REACH), maskImage: ramp(REACH, edgeX + REACH, SHADE.stops), opacity: `${SHADE.edge * Math.sin(swing)}` });
    }
    const frosted = front ? p.innerFrost : p.outerFrost;
    const hingeX = front ? innerOffset[0] : 0;
    if (frosted) Object.assign(frosted.style, { maskImage: ramp(hingeX, edgeX + hingeX, FROST.stops), opacity: `${frost}` });
    if (!front && p.outer) p.outer.style.clipPath = polygon(BACK.map(([r, y]) => project(r, y)), 0, OUTER.height / 2);
  }, [focusFallback]);

  useLayoutEffect(() => {
    const stage = parts.current.stage;
    if (!stage) return;
    const measure = () => {
      stageSize.current = { width: stage.clientWidth, height: stage.clientHeight };
      apply();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [apply]);

  useEffect(() => {
    const m = motion.current;
    const target = open ? 0 : Math.PI;
    if (m.target === target && !m.frame) return;
    m.target = target;
    if (reducedMotion()) {
      cancelAnimationFrame(m.frame);
      m.frame = 0;
      m.angle = target;
      m.velocity = 0;
      apply();
      const veil = parts.current.veil;
      if (veil) {
        veil.style.transition = "none";
        veil.style.opacity = "1";
        void veil.offsetWidth;
        veil.style.transition = "";
        veil.style.opacity = "0";
      }
      return;
    }
    const w0 = (2 * Math.PI) / SPRING.response;
    const step = (now: number) => {
      m.frame = requestAnimationFrame(step);
      const dt = Math.min(1 / 30, m.last ? (now - m.last) / 1000 : 1 / 120);
      m.last = now;
      for (let t = 0; t < dt; t += 1 / 480) {
        const h = Math.min(1 / 480, dt - t);
        m.velocity += (-w0 * w0 * (m.angle - m.target) - 2 * SPRING.damping * w0 * m.velocity) * h;
        const next = m.angle + m.velocity * h;
        m.angle = Math.min(Math.PI, Math.max(0, next));
        if (m.angle !== next) m.velocity = 0;
      }
      if (Math.abs(m.angle - m.target) < 0.002 && Math.abs(m.velocity) < 0.02) {
        m.angle = m.target;
        m.velocity = 0;
        cancelAnimationFrame(m.frame);
        m.frame = 0;
        m.last = 0;
        apply();
        return;
      }
      apply();
    };
    if (!m.frame) {
      m.last = 0;
      m.frame = requestAnimationFrame(step);
    }
  }, [open, apply]);

  useEffect(() => () => cancelAnimationFrame(motion.current.frame), []);

  const innerScreen = useMemo(
    () => (
      <DeviceScreen idiom="duo-inner" width={INNER.width} time={time}>
        {children("inner")}
      </DeviceScreen>
    ),
    [children, time],
  );
  const outerScreen = useMemo(
    () => (
      <DeviceScreen idiom="duo-outer" width={OUTER.width} time={time}>
        {children("outer")}
      </DeviceScreen>
    ),
    [children, time],
  );

  return (
    <div ref={ref.stage} data-snap className="duo" data-scheme={scheme} style={{ colorScheme: scheme }}>
      <div ref={ref.rig} className="duo__rig">
        <div ref={ref.body} className="duo__body" />
        <div ref={ref.still} className="duo__body" />
        <div ref={ref.panel} className="duo__body duo__panel" />
        <div ref={ref.inner} className="duo__screen duo__screen--inner">
          {innerScreen}
          <div className="duo__crease" />
          <div ref={ref.innerFrost} className="duo__frost" />
        </div>
        <div ref={ref.stillShade} className="duo__shade duo__shade--still" />
        <div ref={ref.outer} className="duo__screen duo__screen--outer">
          {outerScreen}
          <div ref={ref.outerFrost} className="duo__frost" />
        </div>
        <div ref={ref.panelShade} className="duo__shade duo__shade--panel" />
        <div ref={ref.veil} className="duo__veil" />
      </div>
    </div>
  );
}
