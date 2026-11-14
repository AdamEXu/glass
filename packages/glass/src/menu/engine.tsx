"use client";

import { type CSSProperties, Fragment, type ReactNode, type Ref, type RefObject, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { createLeaner, leanOf, leanTransform } from "../engine/lean";
import { springProgress } from "../engine/spring";
import { rehearse, touched, WARM } from "../engine/warmup";
import { fallbackStyle } from "../internal/fallback";
import { useReducedMotion } from "../internal/media";
import { GlassEffect } from "../internal/primitive";
import { useGlassRender, useGlassSettings } from "../internal/settings";
import { now } from "../internal/testing";
import { glassShadow } from "../motion/motion";
import { usePresentationEnvironment } from "../presentation/layer";
import type { Frame, Idiom, Scheme } from "../presentation/metrics";
import { menuMaterial } from "./material";
import { CLOSE_END, closeFrame, FADE_END, fadeFrame, HIGHLIGHT, INK, LIFT, layoutOf, liftFrame, maxHeightOf, menuLean, type MorphFrame, morphRadii, OPEN_END, openFrame, panelWidth, type Placement, placeMenu, SUB, safeOf, stackFor, TIMING } from "./metrics";
import { hasSubmenu, type MenuNode, type MenuOrder, type MenuSubmenuNode, nodeOf, reversed, submenusOf } from "./nodes";
import { Chevron, lineOf, Rows } from "./rows";

type Phase = "closed" | "rehearsing" | "opening" | "open" | "closing";

export type SourceProps = {
  ref: (el: HTMLElement | null) => void;
  onPointerDown: (event: ReactPointerEvent) => void;
  onKeyDown: (event: ReactKeyboardEvent) => void;
  onClick: (event: ReactMouseEvent) => void;
  onContextMenu?: (event: ReactMouseEvent) => void;
  "aria-haspopup": "menu";
  "aria-expanded": boolean;
  "aria-controls"?: string;
  "data-menu-source": "";
};

/** For a menu that grows out of something larger than its source (a text-edit menu's capsule, from its chevron). */
export type EngineOptions = {
  /** What it's placed against and grows from. */
  anchor?: RefObject<HTMLElement | null>;
  /** Touch-down to set-off (ms). */
  openAfter?: number;
  /** Called as it sets off: the anchor's cue to go. */
  onMorph?: () => void;
  /** Focus stays where it is (a text field's, with its selection). */
  keepFocus?: boolean;
  /** Goes by fading where it is, not back into its source. */
  fadeOut?: boolean;
  /** A tab bar's top in the viewport: a menu low on the page opens up from its source rather than covering the bar. */
  barTop?: () => number | undefined;
};

export type EngineProps = {
  nodes: MenuNode[];
  order: MenuOrder;
  align: "center" | "trailing";
  disabled: boolean;
  ariaLabel?: string;
  open: boolean;
  controlled: boolean;
  setOpen: (open: boolean) => void;
  mode?: "morph" | "lift";
  preview?: ReactNode;
  picker?: boolean;
  children: (source: SourceProps) => ReactNode;
} & EngineOptions;

const FOCUSABLE = "button, [href], input, select, textarea, [tabindex]";

/** The element that stands for the source: a glass button's resting box when it is one. */
const rootOf = (el: HTMLElement | null) => (el?.closest<HTMLElement>(".glass-button") ?? el) as HTMLElement | null;

/**
 * A finger on the panel: white over it, k = .07 everywhere (past its edge too while the finger stays down) + .135 gauss(r / 62)
 * at the finger, the same over any colour. It follows the finger, in ~100 ms; after a lift it holds ~80 ms, then goes in ~330.
 * The ink takes .8 of it: one layer under, one over. Each is a floor and a spot that only moves.
 */
const GLOW = { floor: 0.07, peak: 0.135, sigma: 62, reach: 240 };
const glowUnder = (k: number) => 1 - (1 - k) / (1 - k * 0.8);
const glowAlpha = (r: number, layer: "under" | "over") => {
  const k = GLOW.floor + GLOW.peak * Math.exp(-(r * r) / (2 * GLOW.sigma * GLOW.sigma));
  return layer === "over" ? (k * 0.8 - GLOW.floor * 0.8) / (1 - GLOW.floor * 0.8) : (glowUnder(k) - glowUnder(GLOW.floor)) / (1 - glowUnder(GLOW.floor));
};
const glowFloor = (layer: "under" | "over") => `rgba(255, 255, 255, ${(layer === "over" ? GLOW.floor * 0.8 : glowUnder(GLOW.floor)).toFixed(4)})`;
const glowSpot = (layer: "under" | "over") => `radial-gradient(circle closest-side, ${[0, 20, 40, 60, 80, 100, 120, 150, 180, 210, 240].map((r) => `rgba(255, 255, 255, ${glowAlpha(r, layer).toFixed(4)}) ${((r / GLOW.reach) * 100).toFixed(1)}%`).join(", ")})`;

/** A rehearsal's walk through an open: half its frames in the ~200 ms the radius changes over, so no stack is skipped. */
const rehearsalTime = (u: number, end: number) => (u < 0.2 ? (u / 0.2) * 80 : u < 0.8 ? 80 + ((u - 0.2) / 0.6) * 240 : 320 + ((u - 0.8) / 0.2) * (end - 320));

const show = (el: HTMLElement, on: boolean, transform: string) => {
  if ((el.dataset.shown === "true") !== on) el.dataset.shown = String(on);
  if (on) el.style.transform = transform;
};

function useRowLookup(panel: RefObject<HTMLElement | null>) {
  return useCallback(
    (clientX: number, clientY: number) => {
      const layer = panel.current?.parentElement;
      if (!layer) return null;
      // The top menu first: one open over another takes what it covers.
      for (const level of [...layer.querySelectorAll<HTMLElement>("[data-menu-level]")].reverse()) {
        const box = level.getBoundingClientRect();
        if (clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom) continue;
        for (const row of level.querySelectorAll<HTMLElement>("[data-menu-row]")) {
          const r = row.getBoundingClientRect();
          if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) return row;
        }
        return null;
      }
      return null;
    },
    [panel],
  );
}

/** What stands in for the glass where it can't be drawn and no fallback material is: an opaque panel. */
function useSolid(scheme: Scheme): CSSProperties | null {
  const render = useGlassRender();
  const { tintAmount } = useGlassSettings();
  return render === "none" ? fallbackStyle("opaque", "regular", scheme, tintAmount, undefined, 0) : null;
}

function Shape({ shapeRef, radius, width, height, material, solid, origin }: { shapeRef: Ref<HTMLDivElement>; radius: number; width: number; height: number; material: ReturnType<typeof menuMaterial>; solid: CSSProperties | null; origin?: string }) {
  return (
    <div ref={shapeRef} className="glass-menu-shape" data-shown="false" style={{ width, height, transformOrigin: origin ?? "50% 50%" }}>
      <GlassEffect standalone shape={{ type: "rect", cornerRadius: radius }} width={width} height={height} margin={40} lensGrid={1} material={material} style={{ boxShadow: "none" }} />
      {solid ? <span aria-hidden="true" className="glass-menu-solid" style={{ ...solid, borderRadius: radius }} /> : null}
    </div>
  );
}

/**
 * The menu's motion and touches, shared by `Menu`, `ContextMenu` and `MenuPicker`. A touch on the source swells it (a Button's
 * press) and, lifted or held, opens the menu about 270 ms in: the source goes round and the panel grows out of it. A finger
 * still down can slide on to a row and lift there to choose it. Lifted, a tap on a row chooses; a tap outside, or a move
 * starting outside, closes it. `lift` is a context menu: a long press lifts the source, then the panel grows under it.
 */
export function MenuEngine({ nodes, order, align, disabled, ariaLabel, open, controlled, setOpen, mode = "morph", preview, picker = false, anchor: anchorRef, openAfter, onMorph, keepFocus = false, fadeOut = false, barTop: barTopOf, children }: EngineProps) {
  const { scheme } = useGlassSettings();
  const render = useGlassRender();
  const env = usePresentationEnvironment();
  const still = useReducedMotion();
  const stillRef = useRef(still);
  stillRef.current = still;
  const [phase, setPhaseState] = useState<Phase>("closed");
  const phaseRef = useRef<Phase>("closed");
  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);
  const [placed, setPlaced] = useState<Placement | null>(null);
  const placedRef = useRef<Placement | null>(null);
  const measure = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState(0);
  const source = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const L = layoutOf(env.idiom);
  const line = lineOf(env.idiom === "pad" ? 2 : 3, L.font);
  useLayoutEffect(() => {
    let live = true;
    const m = () => {
      const el = measure.current;
      if (!el || !live) return;
      // Unscaled: its source may be in something drawn scaled, as a text-edit menu's capsule is while it comes in.
      const box = el.getBoundingClientRect();
      const h = box.height * (box.width ? el.offsetWidth / box.width : 1);
      if (h) setNatural(Math.round(h * 100) / 100);
    };
    m();
    void document.fonts?.ready.then(m);
    return () => {
      live = false;
    };
  }, [nodes, line, !!env.window]);

  const panelW = panelWidth(L, hasSubmenu(nodes));
  const win = env.window;
  const rehearsalId = useId();
  const panelId = useId();

  const [flip, setFlip] = useState(false);
  const shown = useMemo(() => (flip && order !== "fixed" ? reversed(nodes) : nodes), [flip, nodes, order]);
  const round = useRef<HTMLDivElement>(null);
  const rest = useRef<HTMLDivElement>(null);
  const morph = useRef<(HTMLDivElement | null)[]>([]);
  const shadow = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const glow = useRef<HTMLDivElement>(null);
  const glowOver = useRef<HTMLDivElement>(null);
  const dim = useRef<HTMLDivElement>(null);
  const previewBox = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const lifted = useRef({ scale: 1, frame: 0 });
  const [levels, setLevels] = useState<{ node: MenuSubmenuNode; top: number; left: number }[]>([]);
  const levelsRef = useRef(levels);
  levelsRef.current = levels;
  const press = useRef({ down: false, mouse: false, startX: 0, startY: 0, timer: 0, moved: false, canAct: false, lit: false, highlightTimer: 0, outside: false, at: { x: 0, y: 0 } });
  const highlight = useRef({ row: null as HTMLElement | null, y: 0, target: 0, shown: false, frame: 0 });
  const rowAt = useRowLookup(panel);
  const dwell = useRef(0);

  const height = natural && win ? Math.min(natural, maxHeightOf(env.idiom, win.height)) : 0;

  const morphFrom = useRef<Frame | null>(null);
  /** Its resting box: what a press does to it isn't where it is. */
  const restFrame = useRef<Frame | null>(null);

  const sourceFrame = useCallback((): Frame => {
    const anchored = anchorRef?.current?.getBoundingClientRect();
    if (anchored) {
      const frame = { x: anchored.x - (win?.x ?? 0), y: anchored.y - (win?.y ?? 0), width: anchored.width, height: anchored.height };
      morphFrom.current = frame;
      return frame;
    }
    const box = source.current?.getBoundingClientRect();
    const glass = source.current?.querySelector(".glass-effect")?.getBoundingClientRect() ?? box;
    const capsule = source.current?.closest(".glass-effect--member")?.getBoundingClientRect();
    // In a container (a toolbar), placed by its own slot but set off from the whole capsule.
    if (capsule && win) morphFrom.current = { x: capsule.x - win.x, y: capsule.y - win.y, width: capsule.width, height: capsule.height };
    if (!glass) return { x: 0, y: 0, width: 0, height: 0 };
    return { x: glass.x - (win?.x ?? 0), y: glass.y - (win?.y ?? 0), width: glass.width, height: glass.height };
  }, [anchorRef, win]);

  const drawFrame = useCallback(
    (f: MorphFrame) => {
      const pl = placedRef.current;
      if (!pl) return;
      const sx = f.width / pl.width;
      const sy = f.height / pl.height;
      const tx = f.cx - (pl.x + pl.width / 2);
      const ty = f.cy - (pl.y + pl.height / 2);
      const transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
      const radius = f.radius ?? L.radius;
      const radii = [...morphRadii(pl.width, pl.height, L.radius), L.radius];
      const at = f.round ? -1 : stackFor(radius, sx, sy, radii);
      const stacks = morph.current;
      const side = Math.min(pl.width, pl.height);
      if (round.current) show(round.current, at === -1, `translate(${(tx + (pl.width - side) / 2).toFixed(2)}px, ${(ty + (pl.height - side) / 2).toFixed(2)}px) scale(${(f.width / side).toFixed(4)}, ${(f.height / side).toFixed(4)})`);
      for (let i = 0; i < radii.length - 1; i += 1) {
        const el = stacks[i];
        if (el) show(el, i === at, transform);
      }
      if (rest.current) show(rest.current, at === radii.length - 1, transform);
      if (f.glassAlpha !== undefined) panel.current?.style.setProperty("--glass-alpha", f.glassAlpha.toFixed(3));
      if (shadow.current) {
        shadow.current.style.transform = transform;
        shadow.current.style.opacity = (f.glassAlpha ?? Math.min(1, Math.max(0, (f.height - 50) / 40))).toFixed(3);
        shadow.current.style.borderRadius = `${at === -1 ? side / 2 : radii[at]}px`;
      }
      const c = content.current;
      if (c) {
        c.style.transform = `translate(${tx.toFixed(2)}px, ${(ty + (f.contentY ?? 0)).toFixed(2)}px) scale(${f.content.toFixed(4)})`;
        c.style.opacity = f.alpha.toFixed(3);
        c.style.filter = f.blur > 0.05 ? `blur(${f.blur.toFixed(2)}px)` : "";
        // The shape clips them, in their own scale.
        const cw = f.width / f.content;
        const ch = f.height / f.content;
        const r = Math.min(radius / f.content, Math.min(cw, ch) / 2).toFixed(1);
        const ix = ((pl.width - cw) / 2).toFixed(1);
        const iy = ((pl.height - ch) / 2 - (f.contentY ?? 0) / f.content).toFixed(1);
        const ib = ((pl.height - ch) / 2 + (f.contentY ?? 0) / f.content).toFixed(1);
        c.style.clipPath = `inset(${iy}px ${ix}px ${ib}px ${ix}px round ${r}px)`;
      }
    },
    [L.radius],
  );

  const settleRest = useCallback(() => {
    [round.current, ...morph.current].forEach((el) => {
      if (el) el.dataset.shown = "false";
    });
    if (rest.current) {
      rest.current.dataset.shown = "true";
      rest.current.style.transform = "";
    }
    if (shadow.current) {
      shadow.current.style.transform = "";
      shadow.current.style.opacity = "";
      shadow.current.style.borderRadius = `${L.radius}px`;
    }
    if (content.current) {
      content.current.style.transform = "";
      content.current.style.opacity = "";
      content.current.style.filter = "";
      content.current.style.clipPath = "";
    }
    panel.current?.style.removeProperty("--glass-alpha");
  }, [L.radius]);

  const setSourceHidden = useCallback((hidden: boolean, labelAlpha = hidden ? 0 : 1, blur = 0) => {
    const s = source.current;
    if (!s) return;
    if (s.dataset.glassMenuHidden !== String(hidden)) s.dataset.glassMenuHidden = String(hidden);
    // In a bar its whole capsule is the source, its glass in the bar's shared stacks: a hole cut there on each layer (a group around them would be a backdrop root).
    const member = s.closest<HTMLElement>(".glass-effect--member");
    const stacks = member?.closest<HTMLElement>(".glass-container");
    if (member && stacks) {
      const was = member.dataset.menuHidden === "true";
      if (hidden !== was) {
        member.dataset.menuHidden = String(hidden);
        const m = member.getBoundingClientRect();
        for (const layer of stacks.querySelectorAll<HTMLElement>(".glass-effect__layer")) {
          if (!hidden) {
            layer.style.clipPath = "";
            continue;
          }
          const b = layer.getBoundingClientRect();
          const x = m.left - b.left - 8;
          const y = m.top - b.top - 8;
          layer.style.clipPath = `path(evenodd, "M0 0H${b.width}V${b.height}H0Z M${x} ${y}H${x + m.width + 16}V${y + m.height + 16}H${x}Z")`;
        }
      }
      const ink = member.querySelector<HTMLElement>(".glass-effect__content");
      if (ink) {
        ink.style.opacity = labelAlpha >= 1 ? "" : labelAlpha.toFixed(3);
        ink.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "";
      }
      return;
    }
    // A source with no glass (a row's plain label) is its own label.
    const label = s.querySelector<HTMLElement>(".glass-effect__content") ?? (s.querySelector(".glass-effect") ? null : s);
    if (label) {
      label.style.opacity = labelAlpha >= 1 ? "" : labelAlpha.toFixed(3);
      label.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "";
    }
  }, []);

  const stop = () => cancelAnimationFrame(raf.current);

  /** A context menu's source at `scale` about its center, its hole in the dim with it. */
  const setLift = useCallback(
    (scale: number) => {
      const el = source.current;
      if (!el) return;
      lifted.current.scale = scale;
      el.style.transform = scale === 1 ? "" : `scale(${scale.toFixed(4)})`;
      const card = (el.firstElementChild ?? el) as HTMLElement;
      const k = Math.max(0, (scale - LIFT.creep) / (LIFT.full - LIFT.creep));
      card.style.boxShadow = k > 0 ? `0 8px 30px rgba(0, 0, 0, ${(0.22 * k).toFixed(3)})` : "";
      const d = dim.current;
      if (d && restFrame.current && win && !preview) {
        const f = restFrame.current;
        const w = f.width * scale;
        const h = f.height * scale;
        const x = f.x + (f.width - w) / 2;
        const y = f.y + (f.height - h) / 2;
        const r = Math.min(h / 2, (Number.parseFloat(getComputedStyle(el.firstElementChild ?? el).borderRadius) || 16) * scale);
        d.style.clipPath = `path(evenodd, "M0 0H${win.width}V${win.height}H0Z M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z")`;
      }
    },
    [win, preview],
  );
  const liftAnimate = useCallback(
    (from: number, to: number, spring: { response: number; damping: number }, duration?: number) => {
      cancelAnimationFrame(lifted.current.frame);
      if (stillRef.current) return setLift(1);
      const t0 = now();
      const step = () => {
        const t = now() - t0;
        if (duration) {
          const u = Math.min(1, t / duration);
          setLift(from + (to - from) * (u * u * (3 - 2 * u)));
          if (u < 1) lifted.current.frame = requestAnimationFrame(step);
          return;
        }
        const p = springProgress(t, spring.response, spring.damping);
        setLift(from + (to - from) * p);
        if (t < 700) lifted.current.frame = requestAnimationFrame(step);
        else setLift(to);
      };
      step();
    },
    [setLift],
  );

  const beginOpen = useCallback(() => {
    if ((phaseRef.current !== "closed" && phaseRef.current !== "rehearsing") || !win || !height || disabled) return;
    touched();
    const s = sourceFrame();
    const p = press.current;
    // Held, it's laid out against what the press has grown: nothing, for a source with no glass.
    const level = anchorRef || (p.down && source.current?.querySelector(".glass-effect")) ? 1 : 0;
    const anchor = restFrame.current ?? s;
    const bar = barTopOf?.();
    const barTop = bar !== undefined && bar - win.y > win.height / 2 ? bar - win.y : undefined;
    let pl = placeMenu(env.idiom, win, anchor, height, mode === "lift" ? 0 : level, align, panelW, barTop);
    // On an iPad a menu low on the screen opens up from where it is (a picker from the middle down).
    const low = (anchor.y + anchor.height / 2) / win.height;
    if (env.idiom === "pad" && low >= (picker ? 0.45 : 0.7) && anchor.y + anchor.height + 1.5 - height >= safeOf(env.idiom).top) pl = { ...pl, y: anchor.y + anchor.height + (picker ? 1.5 : 0) - height, dir: -1, keepOrder: !picker };
    if (mode === "lift") {
      const lifted = preview ? { width: 240, height: 160 } : { width: anchor.width * LIFT.full, height: anchor.height * LIFT.full };
      const bottom = anchor.y + anchor.height / 2 + lifted.height / 2;
      const y = bottom + LIFT.gap;
      const maxBottom = win.height - safeOf(env.idiom).bottom;
      const above = anchor.y + anchor.height / 2 - lifted.height / 2 - (env.idiom === "pad" ? 20 : LIFT.gap) - height;
      // On iPad it goes above, room permitting.
      pl = (env.idiom === "pad" && above >= safeOf(env.idiom).top) || y + height > maxBottom ? { ...pl, y: above, dir: -1 } : { ...pl, y, dir: 1 };
      restFrame.current = anchor;
    }
    setFlip(pl.dir < 0 && !pl.keepOrder && order !== "fixed");
    placedRef.current = pl;
    if (content.current) content.current.style.opacity = "0";
    if (shadow.current) shadow.current.style.opacity = "0";
    setPlaced(pl);
    if (panel.current) {
      panel.current.style.display = "";
      panel.current.style.left = `${pl.x}px`;
      panel.current.style.top = `${pl.y}px`;
    }
    setPhase("opening");
  }, [win, height, disabled, sourceFrame, env.idiom, align, setPhase, order, mode, preview, anchorRef, barTopOf, panelW, picker]);

  useLayoutEffect(() => {
    if (phase !== "opening") return;
    const pl = placedRef.current!;
    let live = true;
    let handle = 0;
    const start = () => {
      if (!live) return;
      const ready = [round.current, rest.current, ...morph.current].every((el) => el?.querySelector<HTMLElement>(".glass-effect")?.dataset.ready === "true");
      if (!ready) {
        handle = window.setTimeout(start, 8);
        return;
      }
      if (mode === "lift") {
        if (stillRef.current) {
          setLift(1);
          if (dim.current) dim.current.style.opacity = "1";
          if (previewBox.current) {
            previewBox.current.style.transform = "";
            previewBox.current.style.opacity = "1";
          }
          settleRest();
          setPhase("open");
          return;
        }
        const t0 = now();
        liftAnimate(lifted.current.scale, LIFT.full, LIFT.spring);
        const tick = () => {
          if (!live) return;
          const t = now() - t0;
          if (dim.current) dim.current.style.opacity = String(Math.min(1, springProgress(t, LIFT.spring.response, LIFT.spring.damping)));
          if (previewBox.current) {
            const k = 0.72 + 0.28 * springProgress(t, LIFT.spring.response, LIFT.spring.damping);
            previewBox.current.style.transform = `scale(${k.toFixed(4)})`;
            previewBox.current.style.opacity = String(Math.min(1, t / 80));
          }
          if (t >= OPEN_END) {
            settleRest();
            setPhase("open");
            return;
          }
          drawFrame(liftFrame(t, pl, false));
          raf.current = requestAnimationFrame(tick);
        };
        tick();
        return;
      }
      const s0 = sourceFrame();
      const s = morphFrom.current ?? s0;
      const from = { cx: s0.x + s0.width / 2, cy: s0.y + s0.height / 2, width: s.width, height: s.height };
      const t0 = now();
      onMorph?.();
      if (stillRef.current) {
        setSourceHidden(true, 0);
        settleRest();
        setPhase("open");
        return;
      }
      setSourceHidden(true, 1);
      const tick = () => {
        if (!live) return;
        const t = now() - t0;
        if (t >= OPEN_END) {
          settleRest();
          setPhase("open");
          return;
        }
        const f = openFrame(t, from, pl, L.radius);
        drawFrame(f);
        setSourceHidden(true, f.labelAlpha, f.labelBlur);
        raf.current = requestAnimationFrame(tick);
      };
      tick();
    };
    start();
    return () => {
      live = false;
      clearTimeout(handle);
      stop();
    };
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const paintRef = useRef<(row: HTMLElement | null, instant?: boolean) => void>(() => {});
  const pressPanelRef = useRef<(down: boolean, event?: { clientX: number; clientY: number }) => void>(() => {});

  // What a first open draws, drawn unseen once the page is idle: the first draw of each stack waits on its maps and the GPU's pipelines.
  useEffect(() => {
    if (!height || !win || render !== "glass") return;
    // Where it would really open, if that's known: an open's curves and what's under it depend on it.
    const real = source.current?.getBoundingClientRect();
    const bar = barTopOf?.();
    const barTop = bar !== undefined && bar - win.y > win.height / 2 ? bar - win.y : undefined;
    const pl = placeMenu(env.idiom, win, real?.width ? { x: real.x - win.x, y: Math.min(real.y - win.y, win.height - real.height - 1), width: real.width, height: real.height } : { x: win.width / 2 - 34, y: win.height / 2 - 17, width: 69, height: 35 }, height, 0, align, panelW, barTop);
    rehearse({
      // Each mount's own: the first draw of a new filter waits on its maps, whatever was drawn before.
      key: `menu-${rehearsalId}-${scheme}-${height}-${env.idiom}`,
      frames: 120,
      build: () => document.createElement("div"),
      frame: (u, opaque) => {
        if (phaseRef.current === "closed") setPhase("rehearsing");
        if (phaseRef.current !== "rehearsing") return;
        placedRef.current = pl;
        const layer = panel.current?.parentElement;
        const el = panel.current;
        if (!layer || !el) return;
        el.style.left = `${pl.x}px`;
        el.style.top = `${pl.y}px`;
        layer.style.setProperty("--glass-alpha", opaque ? "1" : WARM.alpha.toString());
        // Opaque only through one device pixel at the middle.
        const px = 1 / (window.devicePixelRatio || 1);
        const mx = pl.x + pl.width / 2;
        const my = pl.y + pl.height / 2;
        layer.style.clipPath = opaque ? `inset(${my}px ${win.width - mx - px}px ${win.height - my - px}px ${mx}px)` : "";
        const mid = { cx: win.width / 2, cy: win.height / 2, width: 69, height: 35 };
        const f = u < 0.6 ? openFrame(rehearsalTime(u / 0.6, OPEN_END), mid, pl, L.radius) : u < 0.8 ? closeFrame(((u - 0.6) / 0.2) * CLOSE_END, mid, pl, L.radius) : null;
        // Its alpha is the rehearsal's: a frame's own would bring the panel up over the page.
        if (f) drawFrame({ ...f, glassAlpha: undefined });
        else settleRest();
        if (content.current) content.current.style.opacity = opaque ? String(f?.alpha ?? 1) : WARM.alpha.toString();
        // The shadow isn't a glass layer: faint too, or it hangs over the page as a ghost of the panel.
        if (shadow.current && !opaque) shadow.current.style.opacity = WARM.alpha.toString();
        // What a press brings: the source's pressed glass; on the panel, the glow, a row's highlight and the lean.
        source.current?.querySelector(".glass-effect")?.toggleAttribute("data-rehearse-press", true);
        if (!f) {
          pressPanelRef.current(true, { clientX: pl.x + 40, clientY: pl.y + 40 });
          el.style.transform = "scale(1.01, 0.99)";
          const first = el.querySelector<HTMLElement>("[data-menu-row]");
          if (first) paintRef.current(first, true);
        }
      },
      done: () => {
        // Gone first, in this frame: clearing what kept it unseen and then waiting on React flashed the whole menu mid-page.
        if (phaseRef.current === "rehearsing") flushSync(() => setPhase("closed"));
        const layer = panel.current?.parentElement;
        if (layer) {
          layer.style.removeProperty("--glass-alpha");
          layer.style.clipPath = "";
        }
        source.current?.querySelector(".glass-effect")?.removeAttribute("data-rehearse-press");
        pressPanelRef.current(false);
        paintRef.current(null, true);
        if (panel.current) {
          panel.current.style.transition = "";
          panel.current.style.transform = "";
        }
        settleRest();
        if (rest.current) rest.current.dataset.shown = "false";
        if (shadow.current) shadow.current.style.opacity = "";
      },
    });
  }, [height, win, scheme, env.idiom, render]); // eslint-disable-line react-hooks/exhaustive-deps

  const closeDelay = useRef(0);
  const beginClose = useCallback(
    (after: number) => {
      if (phaseRef.current !== "open" && phaseRef.current !== "opening") return;
      stop();
      setPhase("closing");
      closeDelay.current = after;
    },
    [setPhase],
  );

  useLayoutEffect(() => {
    if (phase !== "closing") return;
    const pl = placedRef.current!;
    const anchor = restFrame.current ?? sourceFrame();
    let live = true;
    const finish = () => {
      if (panel.current) panel.current.style.display = "none";
      settleRest();
      if (rest.current) rest.current.dataset.shown = "false";
      restFrame.current = null;
      setPhase("closed");
    };
    const timer = window.setTimeout(() => {
      const to = { cx: anchor.x + anchor.width / 2, cy: anchor.y + anchor.height / 2, width: anchor.width, height: anchor.height };
      const t0 = now();
      setLevels([]);
      if (mode === "lift") {
        if (stillRef.current) {
          setLift(1);
          if (dim.current) dim.current.style.opacity = "0";
          if (previewBox.current) previewBox.current.style.opacity = "0";
          return finish();
        }
        liftAnimate(lifted.current.scale, 1, LIFT.back);
        const tick = () => {
          if (!live) return;
          const t = now() - t0;
          const p = springProgress(t, LIFT.back.response, LIFT.back.damping);
          if (dim.current) dim.current.style.opacity = String(Math.max(0, 1 - p));
          if (previewBox.current) {
            previewBox.current.style.transform = `scale(${(1 - 0.28 * p).toFixed(4)})`;
            previewBox.current.style.opacity = String(Math.max(0, 1 - p));
          }
          if (t >= CLOSE_END) return finish();
          drawFrame(liftFrame(t, pl, true));
          raf.current = requestAnimationFrame(tick);
        };
        tick();
        return;
      }
      if (stillRef.current) {
        setSourceHidden(false);
        return finish();
      }
      const end = fadeOut ? FADE_END : CLOSE_END;
      const tick = () => {
        if (!live) return;
        const t = now() - t0;
        const f = fadeOut ? fadeFrame(t, pl) : closeFrame(t, to, pl, L.radius);
        // The label comes back through the shape.
        setSourceHidden(true, f.labelAlpha, f.labelBlur);
        if (t >= end) {
          setSourceHidden(false);
          // Hidden in this frame: React takes the panel down in the next.
          return finish();
        }
        drawFrame(f);
        raf.current = requestAnimationFrame(tick);
      };
      tick();
    }, stillRef.current ? 0 : closeDelay.current);
    return () => {
      live = false;
      clearTimeout(timer);
      stop();
    };
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const pendingClose = useRef<number | null>(null);
  const requestOpen = useCallback(() => {
    if (disabled) return;
    if (!controlled) beginOpen();
    setOpen(true);
  }, [disabled, controlled, beginOpen, setOpen]);
  const requestClose = useCallback(
    (after: number) => {
      if (!controlled) beginClose(after);
      else pendingClose.current = after;
      setOpen(false);
    },
    [controlled, beginClose, setOpen],
  );

  useLayoutEffect(() => {
    const p = phaseRef.current;
    if (open && (p === "closed" || p === "rehearsing")) beginOpen();
    else if (!open && (p === "open" || p === "opening")) {
      beginClose(pendingClose.current ?? TIMING.closeRow);
      pendingClose.current = null;
    }
  }, [open, phase, height, win]); // eslint-disable-line react-hooks/exhaustive-deps

  const pushLevel = useCallback(
    (row: HTMLElement, node: MenuSubmenuNode) => {
      const host = row.closest<HTMLElement>("[data-menu-level]");
      const pl = placedRef.current;
      const layer = panel.current?.parentElement;
      if (!host || !pl || !layer) return;
      const r = row.getBoundingClientRect();
      const box = layer.getBoundingClientRect();
      if (env.idiom === "pad") {
        paintRef.current(row, true);
        // Beside its parent, a little over it; on the other side if there's no room.
        const right = host.getBoundingClientRect().right - box.left - SUB.padOverlap;
        setLevels((list) => [...list, { node, top: r.top - box.top + SUB.padTop, left: right + L.width <= box.width - 8 ? right : host.getBoundingClientRect().left - box.left - L.width + SUB.padOverlap }]);
        return;
      }
      setLevels((list) => [...list, { node, top: r.top - box.top + SUB.top, left: pl.x }]);
    },
    [env.idiom, L],
  );
  const popLevel = useCallback(() => {
    paintRef.current(null);
    setLevels((list) => list.slice(0, -1));
  }, []);

  const actOn = useCallback(
    (row: HTMLElement) => {
      const id = row.dataset.menuRow!;
      const level = Number(row.closest<HTMLElement>("[data-menu-level]")?.dataset.menuLevel ?? 0);
      // A row of a menu with one open over it only closes that.
      if (level < levelsRef.current.length) {
        paintRef.current(null);
        return void setLevels((list) => list.slice(0, level));
      }
      if (id === "header") return popLevel();
      const list = level === 0 ? shown : levelsRef.current[level - 1].node.items;
      const node = nodeOf(list, id);
      if (!node || node.kind === "divider" || node.kind === "section" || node.kind === "group") return;
      if (node.disabled) return;
      if (node.kind === "menu") return pushLevel(row, node);
      node.action?.();
      if (!node.keepOpen) requestClose(TIMING.closeRow);
    },
    [shown, requestClose, pushLevel, popLevel],
  );

  // The highlight: a capsule that slides between rows.
  const paintHighlight = useCallback(
    (row: HTMLElement | null, instant = false) => {
      const level = (row ?? highlight.current.row)?.closest<HTMLElement>("[data-menu-level]") ?? panel.current;
      const box = level?.querySelector<HTMLElement>("[data-highlight]");
      if (!box) return;
      const h = highlight.current;
      if (row && h.row && h.row.closest("[data-menu-level]") !== row.closest("[data-menu-level]")) {
        const old = h.row.closest<HTMLElement>("[data-menu-level]")?.querySelector<HTMLElement>("[data-highlight]");
        if (old) old.style.opacity = "0";
        h.shown = false;
      }
      const sameRow = h.row === row;
      h.row = row;
      if (!row) {
        box.style.transition = `opacity ${TIMING.highlightFade}ms`;
        box.style.opacity = "0";
        h.shown = false;
        cancelAnimationFrame(h.frame);
        return;
      }
      const rows = box.parentElement!.getBoundingClientRect();
      const k = box.parentElement!.offsetWidth / (rows.width || 1);
      const r = row.getBoundingClientRect();
      const top = (r.top - rows.top) * k;
      const height = r.height * k;
      h.target = top;
      box.style.height = `${height}px`;
      box.style.borderRadius = `${Math.min(height / 2, 21)}px`;
      box.style.background = scheme === "dark" ? "rgba(255, 255, 255, 0.18)" : "rgba(0, 0, 0, 0.12)";
      if (!h.shown || instant || stillRef.current) {
        cancelAnimationFrame(h.frame);
        h.y = top;
        box.style.transform = `translateY(${top}px)`;
        box.style.transition = `opacity ${instant ? TIMING.highlightFade : TIMING.highlightIn}ms`;
        box.style.opacity = "1";
        h.shown = true;
        return;
      }
      // Still heading for this row: a move here changes nothing. Restarting on every move froze it until the finger stopped.
      if (sameRow) return;
      cancelAnimationFrame(h.frame);
      const from = h.y;
      const t0 = now();
      const step = () => {
        const t = (now() - t0) / 1000;
        const u = 1 - (1 + HIGHLIGHT.omega * t) * Math.exp(-HIGHLIGHT.omega * t);
        h.y = from + (h.target - from) * u;
        box.style.transform = `translateY(${h.y.toFixed(2)}px)`;
        if (u < 0.999) h.frame = requestAnimationFrame(step);
      };
      step();
    },
    [scheme],
  );
  paintRef.current = paintHighlight;

  const glowAt = useCallback((x: number, y: number) => {
    const pl = placedRef.current;
    const layer = panel.current?.parentElement;
    if (!pl || !layer) return;
    const r = layer.getBoundingClientRect();
    const t = `translate(${(x - r.left - pl.x - GLOW.reach).toFixed(1)}px, ${(y - r.top - pl.y - GLOW.reach).toFixed(1)}px)`;
    for (const el of [glow.current, glowOver.current]) (el?.firstElementChild as HTMLElement | null)?.style.setProperty("transform", t);
  }, []);
  const pressPanel = useCallback(
    (down: boolean, event?: { clientX: number; clientY: number }) => {
      if (!panel.current || !glow.current || !placedRef.current) return;
      if (down && event) glowAt(event.clientX, event.clientY);
      press.current.lit = down;
      for (const el of [glow.current, glowOver.current]) {
        if (!el) continue;
        el.style.transition = down ? "opacity 100ms" : "opacity 330ms linear 80ms";
        el.style.opacity = down ? "1" : "0";
      }
    },
    [glowAt],
  );
  pressPanelRef.current = pressPanel;

  // A finger down, wherever it began: the whole panel leans after it.
  const leaner = useRef<ReturnType<typeof createLeaner> | null>(null);
  useEffect(() => () => leaner.current?.stop(), []);
  const leanAt = useCallback(
    (x: number, y: number, anchor = false) => {
      const pl = placedRef.current;
      const el = panel.current;
      const layer = el?.parentElement;
      if (!pl || !el || !layer || levelsRef.current.length || stillRef.current) return;
      leaner.current ??= createLeaner((lean) => {
        const box = panel.current;
        const at = placedRef.current;
        if (!box || !at || levelsRef.current.length) return;
        box.style.transformOrigin = "50% 50%";
        box.style.transform = lean ? leanTransform(lean, at.width, at.height) : "";
      });
      const r = layer.getBoundingClientRect();
      const from = restFrame.current;
      const off = from ? pl.x + pl.width / 2 - (from.x + from.width / 2) : 0;
      const lean = leanOf(menuLean(pl.height, env.idiom), pl.width, pl.height, x - r.left - (pl.x + pl.width / 2), y - r.top - (pl.y + pl.height / 2), Math.abs(off) < 1 ? 0 : -Math.sign(off), pl.dir < 0 ? 1 : -1);
      if (anchor) leaner.current.anchor(lean);
      leaner.current.to(lean);
    },
    [env.idiom],
  );

  // Touches, wherever they go: on the window, from down to up.
  const track = useCallback(
    (pointer: number) => {
      const move = (e: PointerEvent) => {
        if (e.pointerId !== pointer) return;
        const p = press.current;
        p.at = { x: e.clientX, y: e.clientY };
        const dist = Math.hypot(e.clientX - p.startX, e.clientY - p.startY);
        if (phaseRef.current === "closed" || phaseRef.current === "rehearsing") {
          if (mode === "lift" && dist > LIFT.moveCancel && p.timer) {
            clearTimeout(p.timer);
            p.timer = 0;
            liftAnimate(lifted.current.scale, 1, LIFT.back);
          } else if (dist > TIMING.cancelMove) {
            clearTimeout(p.timer);
            p.timer = 0;
          }
          return;
        }
        if (p.outside) {
          if (dist > 10) requestClose(0);
          return;
        }
        if (dist > 4) p.moved = true;
        if (phaseRef.current === "open" || phaseRef.current === "opening") {
          leanAt(e.clientX, e.clientY);
          // A press that began on the source lights the panel once it moves.
          if (!p.lit && p.moved) pressPanel(true, e);
          else if (p.lit) glowAt(e.clientX, e.clientY);
          const row = rowAt(e.clientX, e.clientY);
          if (row && row.getAttribute("aria-disabled") !== "true") {
            p.canAct = true;
            if (row !== highlight.current.row) {
              clearTimeout(dwell.current);
              if (row.getAttribute("aria-haspopup") === "menu") dwell.current = window.setTimeout(() => actOn(row), TIMING.dwell);
            }
            paintHighlight(row);
          } else {
            clearTimeout(dwell.current);
            // In a gap between rows (a separator, the panel's padding) it glides on; off the panel it goes.
            const box = highlight.current.row?.closest<HTMLElement>("[data-menu-level]")?.getBoundingClientRect();
            if (!box || e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) paintHighlight(null);
          }
        }
      };
      const end = (e: PointerEvent) => {
        if (e.pointerId !== pointer) return;
        window.removeEventListener("pointermove", move, true);
        window.removeEventListener("pointerup", end, true);
        window.removeEventListener("pointercancel", end, true);
        const p = press.current;
        p.down = false;
        clearTimeout(p.highlightTimer);
        clearTimeout(dwell.current);
        if (mode === "lift" && (phaseRef.current === "closed" || phaseRef.current === "rehearsing")) {
          // Lifted before it opened: it goes back, no menu.
          clearTimeout(p.timer);
          p.timer = 0;
          liftAnimate(lifted.current.scale, 1, LIFT.back);
          return;
        }
        // Closed still, its timer goes on: a tap opens it.
        if (phaseRef.current === "closed" || phaseRef.current === "rehearsing") return;
        if (p.outside) {
          p.outside = false;
          requestClose(TIMING.closeOutside);
          return;
        }
        pressPanel(false);
        leaner.current?.release();
        const row = (phaseRef.current === "open" || phaseRef.current === "opening") && e.type === "pointerup" ? rowAt(e.clientX, e.clientY) : null;
        paintHighlight(null);
        if (row && p.canAct) actOn(row);
        p.canAct = false;
      };
      window.addEventListener("pointermove", move, true);
      window.addEventListener("pointerup", end, true);
      window.addEventListener("pointercancel", end, true);
    },
    [requestClose, rowAt, paintHighlight, pressPanel, actOn, mode, liftAnimate, leanAt, glowAt],
  );

  const sourceDown = useCallback(
    (event: ReactPointerEvent) => {
      if (event.button !== 0 || disabled) return;
      touched();
      const p = press.current;
      p.down = true;
      p.mouse = event.pointerType === "mouse";
      p.startX = event.clientX;
      p.startY = event.clientY;
      p.at = { x: event.clientX, y: event.clientY };
      p.canAct = false;
      p.moved = false;
      p.outside = false;
      if (phaseRef.current !== "closed" && phaseRef.current !== "rehearsing") return;
      // Where it rests, before it swells.
      const s = sourceFrame();
      const el = source.current?.querySelector<HTMLElement>(".glass-effect");
      restFrame.current = el && el.offsetWidth ? { x: s.x + (s.width - el.offsetWidth) / 2, y: s.y + (s.height - el.offsetHeight) / 2, width: el.offsetWidth, height: el.offsetHeight } : s;
      clearTimeout(p.timer);
      if (mode === "lift") {
        liftAnimate(1, LIFT.creep, LIFT.spring, LIFT.creepMs);
        p.timer = window.setTimeout(() => {
          p.timer = 0;
          requestOpen();
        }, LIFT.creepMs);
        track(event.pointerId);
        return;
      }
      p.timer = window.setTimeout(
        () => {
          // Still down at its first chance, it waits a little longer.
          p.timer = p.down
            ? window.setTimeout(() => {
                p.timer = 0;
                requestOpen();
              }, TIMING.openHeld - TIMING.openAfter)
            : 0;
          if (!p.down) requestOpen();
        },
        openAfter ?? TIMING.openAfter - TIMING.earlier[env.idiom],
      );
      track(event.pointerId);
    },
    [disabled, sourceFrame, requestOpen, track, mode, liftAnimate, env.idiom, openAfter],
  );

  const panelDown = useCallback(
    (event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      touched();
      const p = press.current;
      p.down = true;
      p.startX = event.clientX;
      p.startY = event.clientY;
      p.moved = false;
      p.outside = false;
      p.canAct = true;
      pressPanel(true, event);
      clearTimeout(p.highlightTimer);
      const row = rowAt(event.clientX, event.clientY);
      p.highlightTimer = window.setTimeout(() => {
        if (p.down && rowAt(p.at.x || event.clientX, p.at.y || event.clientY) === row && row && row.getAttribute("aria-disabled") !== "true") paintHighlight(row);
      }, TIMING.highlightAfter);
      p.at = { x: event.clientX, y: event.clientY };
      leanAt(event.clientX, event.clientY, true);
      track(event.pointerId);
    },
    [pressPanel, rowAt, paintHighlight, track, leanAt],
  );

  const scrimDown = useCallback(
    (event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      touched();
      const p = press.current;
      p.down = true;
      p.startX = event.clientX;
      p.startY = event.clientY;
      p.outside = true;
      track(event.pointerId);
    },
    [track],
  );

  const focusSource = useCallback(() => {
    const s = source.current;
    const target = s?.matches(FOCUSABLE) ? s : s?.querySelector<HTMLElement>(FOCUSABLE);
    target?.focus({ preventScroll: true });
  }, []);

  // Keyboard: the arrows walk the rows of the top menu, a letter finds one, Return chooses, Escape and Left go back or close.
  const typed = useRef({ text: "", at: 0 });
  const onLayerKey = useCallback(
    (event: ReactKeyboardEvent) => {
      const layer = panel.current?.parentElement;
      const levels = [...(layer?.querySelectorAll<HTMLElement>("[data-menu-level]") ?? [])];
      const top = levels[levels.length - 1];
      const nested = levelsRef.current.length > 0;
      if (event.key === "Escape" || event.key === "Tab" || (event.key === "ArrowLeft" && nested)) {
        event.preventDefault();
        event.stopPropagation();
        if (nested && event.key !== "Tab") {
          popLevel();
          const parent = levels[levels.length - 2]?.querySelector<HTMLElement>("[data-menu-row]");
          parent?.focus({ preventScroll: true });
          return;
        }
        paintHighlight(null);
        requestClose(TIMING.closeRow);
        if (!keepFocus) focusSource();
        return;
      }
      const list = [...(top?.querySelectorAll<HTMLElement>("[data-menu-row]") ?? [])].filter((r) => r.getAttribute("aria-disabled") !== "true");
      if (!list.length) return;
      const at = highlight.current.row ? list.indexOf(highlight.current.row) : -1;
      const go = (i: number) => {
        const row = list[(i + list.length) % list.length];
        paintHighlight(row);
        row.scrollIntoView?.({ block: "nearest" });
        row.focus({ preventScroll: true });
      };
      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          return go(at + 1);
        case "ArrowUp":
          event.preventDefault();
          return go(at < 0 ? -1 : at - 1);
        case "Home":
          event.preventDefault();
          return go(0);
        case "End":
          event.preventDefault();
          return go(-1);
        case "ArrowRight":
          if (at >= 0 && list[at].getAttribute("aria-haspopup") === "menu") {
            event.preventDefault();
            actOn(list[at]);
          }
          return;
        case "Enter":
        case " ": {
          event.preventDefault();
          const row = at >= 0 ? list[at] : null;
          if (!row) return;
          const opensMenu = row.getAttribute("aria-haspopup") === "menu" || row.dataset.menuRow === "header";
          actOn(row);
          if (!opensMenu) {
            paintHighlight(null);
            if (!keepFocus) focusSource();
          }
          return;
        }
      }
      if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const t = typed.current;
        const time = now();
        t.text = time - t.at > 700 ? event.key.toLowerCase() : t.text + event.key.toLowerCase();
        t.at = time;
        const found = list.find((r) => (r.dataset.title ?? "").toLowerCase().startsWith(t.text));
        if (found) go(list.indexOf(found));
      }
    },
    [paintHighlight, requestClose, actOn, popLevel, focusSource, keepFocus],
  );

  const openFromKeyboard = useCallback(
    (event: ReactKeyboardEvent) => {
      if (event.repeat || (phaseRef.current !== "closed" && phaseRef.current !== "rehearsing")) return;
      const opens = mode === "lift" ? event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey) : event.key === "Enter" || event.key === " " || event.key === "ArrowDown";
      if (!opens) return;
      event.preventDefault();
      restFrame.current = sourceFrame();
      requestOpen();
    },
    [sourceFrame, requestOpen, mode],
  );

  // Clicks with no pointer before them (assistive tech, a synthetic click) open it; pointer presses go through the timer.
  const onSourceClick = useCallback(
    (event: ReactMouseEvent) => {
      if (mode === "lift") return;
      event.preventDefault();
      if (event.detail !== 0 || press.current.down) return;
      if (phaseRef.current !== "closed" && phaseRef.current !== "rehearsing") return;
      restFrame.current = sourceFrame();
      requestOpen();
    },
    [mode, sourceFrame, requestOpen],
  );

  // A mouse's secondary button opens a context menu at once; a touch's long press keeps to its own timing.
  const onContextMenu = useCallback(
    (event: ReactMouseEvent) => {
      event.preventDefault();
      if (press.current.down && !press.current.mouse) return;
      if (phaseRef.current !== "closed" && phaseRef.current !== "rehearsing") return;
      restFrame.current = sourceFrame();
      requestOpen();
    },
    [sourceFrame, requestOpen],
  );

  // A menu with another open over it: smaller, its rows dimmer.
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const n = levels.length;
    const from = Number(el.dataset.subScale ?? 1);
    const to = (env.idiom === "pad" ? SUB.padParentScale : SUB.parentScale) ** n;
    const dimmed = env.idiom !== "pad";
    el.style.transition = "";
    const t0 = now();
    let frame = 0;
    const rows = el.querySelector<HTMLElement>(".glass-menu-scroll");
    const step = () => {
      const p = stillRef.current ? 1 : springProgress(now() - t0, SUB.spring.response, SUB.spring.damping);
      const k = from + (to - from) * p;
      el.dataset.subScale = String(k);
      el.style.transformOrigin = "50% 0";
      el.style.transform = k === 1 ? "" : `scale(${k.toFixed(4)})`;
      if (rows && dimmed) rows.style.opacity = n ? String(1 - (1 - SUB.parentAlpha) * Math.min(1, p)) : String(SUB.parentAlpha + (1 - SUB.parentAlpha) * Math.min(1, p));
      if (p < 0.999) frame = requestAnimationFrame(step);
      else if (!n && rows) rows.style.opacity = "";
    };
    if (from !== to) {
      if (stillRef.current) step();
      else frame = requestAnimationFrame(step);
    }
    return () => cancelAnimationFrame(frame);
  }, [levels.length, env.idiom]);

  // Taken down, it's back where it rests. A finger still on the source when it opens is already a finger on it.
  useEffect(() => {
    if (phase === "closed") {
      leaner.current?.stop();
      if (panel.current && !levelsRef.current.length) panel.current.style.transform = "";
    }
    const p = press.current;
    if (phase === "opening" && p.down && !p.outside) leanAt(p.at.x, p.at.y);
  }, [phase, leanAt]);

  // Focus goes to the panel while it's open and back to the source when it goes, if it was in the menu.
  useEffect(() => {
    if (phase === "opening" && !keepFocus) panel.current?.focus({ preventScroll: true });
    if (phase === "closing" && !keepFocus) {
      const layer = panel.current?.parentElement;
      if (layer && layer.contains(document.activeElement)) focusSource();
    }
  }, [phase, keepFocus, focusSource]);

  const expanded = phase === "open" || phase === "opening";
  const sourceProps: SourceProps = {
    ref: (el) => {
      const root = rootOf(el);
      source.current = root;
      root?.setAttribute("data-menu-source", "");
    },
    onPointerDown: sourceDown,
    onKeyDown: openFromKeyboard,
    onClick: onSourceClick,
    onContextMenu: mode === "lift" ? onContextMenu : undefined,
    "aria-haspopup": "menu",
    "aria-expanded": expanded,
    "aria-controls": expanded ? panelId : undefined,
    "data-menu-source": "",
  };

  const material = menuMaterial(scheme);
  const solid = useSolid(scheme);
  const mounted = height > 0 && win;
  const box = placed ?? { x: 0, y: 0, width: panelW, height };
  const side = Math.min(panelW, height);
  return (
    <>
      {win
        ? createPortal(
            <div ref={measure} className="glass-menu-measure" aria-hidden="true" inert style={{ width: panelW, color: "transparent" }}>
              <Rows nodes={nodes} scheme={scheme} L={L} lineHeight={line} />
            </div>,
            document.body,
          )
        : null}
      {children(sourceProps)}
      {mounted
        ? createPortal(
            <div className="glass-menu-layer" data-phase={phase} aria-hidden={phase === "closed" || phase === "rehearsing" || undefined} onKeyDown={onLayerKey} onMouseDown={keepFocus ? (event) => event.preventDefault() : undefined} style={{ left: win.x, top: win.y, width: win.width, height: win.height }}>
              {mode === "lift" ? <div ref={dim} className="glass-menu-dim" style={{ background: `rgba(0, 0, 0, ${LIFT.dim[scheme]})`, opacity: 0 }} /> : null}
              <div className="glass-menu-scrim" onPointerDown={scrimDown} />
              {preview && restFrame.current && phase !== "closed" && phase !== "rehearsing" ? (
                <div ref={previewBox} className="glass-menu-preview" style={{ left: restFrame.current.x + restFrame.current.width / 2 - 120, top: restFrame.current.y + restFrame.current.height / 2 - 80, width: 240, height: 160 }}>
                  {preview}
                </div>
              ) : null}
              <div ref={panel} id={panelId} className="glass-menu-panel" data-menu-level="0" data-covered={levels.length > 0 || undefined} role="menu" aria-label={ariaLabel} tabIndex={-1} style={{ left: box.x, top: box.y, width: box.width, height: box.height }} onPointerDown={panelDown}>
                <div ref={shadow} className="glass-menu-shadow" style={{ borderRadius: L.radius, boxShadow: glassShadow(side, scheme) }} />
                <Shape shapeRef={round} radius={side / 2} width={side} height={side} material={material} solid={solid} />
                {morphRadii(panelW, height, L.radius).map((r, i) => (
                  <Fragment key={r}>
                    <Shape shapeRef={(el) => void (morph.current[i] = el)} radius={r} width={panelW} height={height} material={material} solid={solid} />
                  </Fragment>
                ))}
                <Shape shapeRef={rest} radius={L.radius} width={panelW} height={height} material={material} solid={solid} />
                <div ref={content} className="glass-menu-content" style={{ width: panelW, height, borderRadius: L.radius }}>
                  <div ref={glow} aria-hidden="true" className="glass-menu-glow" style={{ background: glowFloor("under") }}>
                    <div style={{ width: 2 * GLOW.reach, height: 2 * GLOW.reach, background: glowSpot("under") }} />
                  </div>
                  <div className="glass-menu-scroll" style={{ height }}>
                    <Rows nodes={shown} scheme={scheme} L={L} lineHeight={line} />
                  </div>
                  <div ref={glowOver} aria-hidden="true" className="glass-menu-glow" style={{ background: glowFloor("over") }}>
                    <div style={{ width: 2 * GLOW.reach, height: 2 * GLOW.reach, background: glowSpot("over") }} />
                  </div>
                </div>
              </div>
              {levels.map((level, i) => (
                <SubPanel key={`${i}-${level.node.text}`} level={i + 1} depth={levels.length - i - 1} node={level.node} top={level.top} left={level.left} scheme={scheme} lineHeight={line} idiom={env.idiom} winHeight={win.height} still={still} onPointerDown={panelDown} />
              ))}
              {/* What a first level would open: its glass ready, so it sets off at once. */}
              {phase !== "closed" && phase !== "rehearsing"
                ? submenusOf(shown)
                    .filter((n) => !levels.some((l) => l.node === n))
                    .map((n, i) => <SubPrepare key={`${i}-${n.text}`} node={n} scheme={scheme} lineHeight={line} idiom={env.idiom} winHeight={win.height} />)
                : null}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/** A submenu's height, and its maps built and held, ahead of a touch. */
function SubPrepare({ node, scheme, lineHeight, idiom, winHeight }: { node: MenuSubmenuNode; scheme: Scheme; lineHeight: number; idiom: Idiom; winHeight: number }) {
  const L = layoutOf(idiom);
  const measure = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const solid = useSolid(scheme);
  useLayoutEffect(() => {
    const h = measure.current?.getBoundingClientRect().height ?? 0;
    if (h) setHeight(Math.min(h + (idiom === "pad" ? 0 : SUB.headerHeight - L.pad), maxHeightOf(idiom, winHeight)));
  }, [node, idiom, winHeight, L.pad]);
  return (
    <>
      <div ref={measure} className="glass-menu-measure" aria-hidden="true" inert style={{ width: L.width, color: "transparent" }}>
        <Rows nodes={node.items} scheme={scheme} L={L} lineHeight={lineHeight} />
      </div>
      {height ? (
        <div aria-hidden="true" style={{ position: "absolute", visibility: "hidden" }}>
          <Shape shapeRef={null} radius={L.radius} width={L.width} height={height} material={menuMaterial(scheme)} solid={solid} />
        </div>
      ) : null}
    </>
  );
}

/** A submenu: glass of its own over its parent (beside it on iPad), its title's row where the parent's was, its corners unchanged as it grows down. */
function SubPanel({ level, depth, node, top, left, scheme, lineHeight, idiom, winHeight, still, onPointerDown }: { level: number; depth: number; node: MenuSubmenuNode; top: number; left: number; scheme: Scheme; lineHeight: number; idiom: Idiom; winHeight: number; still: boolean; onPointerDown: (event: ReactPointerEvent) => void }) {
  const L = layoutOf(idiom);
  const beside = idiom === "pad";
  const measure = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const glass = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const solid = useSolid(scheme);
  useLayoutEffect(() => {
    const h = measure.current?.getBoundingClientRect().height ?? 0;
    if (h) setNatural(h);
  }, [node]);
  const headerH = beside ? 0 : SUB.headerHeight;
  const height = natural ? Math.min(natural + (beside ? 0 : headerH - L.pad), maxHeightOf(idiom, winHeight)) : 0;
  // Against the safe area's bottom, as the first panel is.
  const y = Math.max(safeOf(idiom).top, Math.min(top, winHeight - safeOf(idiom).bottom - height));
  useEffect(() => {
    if (!height) return;
    let frame = 0;
    let timer = 0;
    let live = true;
    const start = () => {
      if (!live) return;
      if (glass.current?.querySelector<HTMLElement>(".glass-effect")?.dataset.ready !== "true") {
        timer = window.setTimeout(start, 8);
        return;
      }
      const t0 = now();
      const step = () => {
        if (!live) return;
        const p = still ? 1 : springProgress(now() - t0, SUB.spring.response, SUB.spring.damping);
        const h = 62 + (height - 62) * p;
        // Beside its parent it fades in; on its layers, since opacity on the box would be a backdrop root over its glass.
        const alpha = beside ? Math.min(1, p * 1.4) : 1;
        if (box.current && beside) box.current.style.setProperty("--glass-alpha", alpha >= 1 ? "1" : alpha.toFixed(3));
        if (glass.current) {
          glass.current.dataset.shown = "true";
          glass.current.style.transform = p >= 0.999 ? "" : `scale(1, ${(h / height).toFixed(4)})`;
        }
        if (shadow.current) {
          shadow.current.style.transform = p >= 0.999 ? "" : `scale(1, ${(h / height).toFixed(4)})`;
          shadow.current.style.opacity = String(alpha);
        }
        if (content.current) {
          content.current.style.opacity = String(alpha);
          content.current.style.clipPath = p >= 0.999 ? "" : `inset(0 0 ${(height - h).toFixed(1)}px 0 round ${L.radius}px)`;
        }
        if (p < 0.999) frame = requestAnimationFrame(step);
      };
      step();
    };
    timer = window.setTimeout(start, SUB.after);
    return () => {
      live = false;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [height]); // eslint-disable-line react-hooks/exhaustive-deps
  const scale = (beside ? SUB.padParentScale : SUB.parentScale) ** depth;
  return (
    <>
      <div ref={measure} className="glass-menu-measure" aria-hidden="true" inert style={{ width: L.width, color: "transparent" }}>
        <Rows nodes={node.items} scheme={scheme} L={L} lineHeight={lineHeight} />
      </div>
      {height ? (
        <div ref={box} className="glass-menu-panel" data-menu-level={level} role="menu" aria-label={node.text || undefined} style={{ left, top: y, width: L.width, height, transform: scale === 1 ? undefined : `scale(${scale})`, transformOrigin: "50% 0" }} onPointerDown={onPointerDown}>
          <div ref={shadow} className="glass-menu-shadow" style={{ borderRadius: L.radius, boxShadow: glassShadow(Math.min(L.width, height), scheme), opacity: 0, transformOrigin: "50% 0" }} />
          <Shape shapeRef={glass} radius={L.radius} width={L.width} height={height} material={menuMaterial(scheme)} solid={solid} origin="50% 0" />
          <div ref={content} className="glass-menu-content" style={{ width: L.width, height, opacity: 0 }}>
            {beside ? null : (
              <button type="button" role="menuitem" aria-expanded="true" className="glass-menu-row glass-menu-sub-title" data-menu-row="header" data-title={node.text} tabIndex={-1} style={{ color: INK[scheme].primary, marginTop: L.pad, padding: `${L.rowTextTop}px ${L.trailing}px ${L.rowTextTop}px ${node.icon != null ? L.iconLabelX : L.textX}px`, fontWeight: 600, lineHeight: `${lineHeight}px` }}>
                {node.icon != null ? (
                  <span className="glass-menu-row__icon" aria-hidden="true" style={{ left: L.iconX - 2, width: 24, height: 24, top: "50%", marginTop: -12 }}>
                    {node.icon}
                  </span>
                ) : null}
                {node.title}
                <span className="glass-menu-row__chevron" style={{ right: L.chevronRight - 1.67, top: "50%", marginTop: -6.33, transform: "rotate(90deg)" }}>
                  <Chevron />
                </span>
              </button>
            )}
            {beside ? null : <div className="glass-menu-separator" role="separator" style={{ background: INK[scheme].separator, margin: "9.5px 24px 0" }} />}
            <div className="glass-menu-scroll" style={{ height: height - headerH }}>
              <Rows nodes={node.items} scheme={scheme} L={L} lineHeight={lineHeight} />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
