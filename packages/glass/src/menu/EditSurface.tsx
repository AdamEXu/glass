"use client";

import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { glassShadow } from "../container/motion";
import { createLeaner, leanOf, leanTransform } from "../engine/lean";
import { rehearse, touched, WARM } from "../engine/warmup";
import { GlassEffect } from "../GlassEffect";
import { useGlassSettings } from "../GlassProvider";
import { springProgress } from "../tabview/spring";
import { menuMaterial } from "./material";
import { menuLean } from "./metrics";

/**
 * The text-edit menu's glass: the menu's material in a capsule. Measured from iOS's edit menu per frame (tools/menu/edit_film.py): scale .2 -> 1 and alpha 0 -> 1 on one spring (.26, .86), about the
 * selection's middle on the side facing the text, set off as the selection is made (a tap on the caret, 305 ms after the lift, which leaves room for a double tap), full by ~200 ms; going, the same back, ~125 ms after the lift.
 * Mounted ahead (its stacks undrawn, rehearsed at idle) so the first one doesn't wait on maps or Metal.
 */
export const EDIT_SPRING = { response: 0.26, damping: 0.86, from: 0.2, caretAfter: 305, closeAfter: 125 };

const SIZE = { height: 44, radius: 22 };

export function EditSurface({ open, gone = false, width, origin, after = 0, className, style, onClosed, children }: { open: boolean; /** Closed by turning into something else: no animation. */ gone?: boolean; width: number; /** What it grows from, in its own box. */ origin: { x: number; y: number }; after?: number; className?: string; style?: CSSProperties; onClosed?: () => void; children: ReactNode }) {
  const { scheme } = useGlassSettings();
  const scaler = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const ink = useRef<HTMLDivElement>(null);
  const lit = useRef<HTMLDivElement>(null);
  const [key] = useState(() => `edit-menu-${Math.random().toString(36).slice(2)}`);
  const progress = useRef(0);
  const frame = useRef(0);
  const closedRef = useRef(onClosed);
  const openRef = useRef(open);
  useLayoutEffect(() => {
    closedRef.current = onClosed;
    openRef.current = open;
  });
  const draw = (p: number) => {
    const el = scaler.current;
    if (!el) return;
    progress.current = p;
    const s = EDIT_SPRING.from + (1 - EDIT_SPRING.from) * p;
    const a = Math.min(1, Math.max(0, p));
    el.dataset.shown = "true";
    el.style.setProperty("--glass-alpha", a.toFixed(3));
    el.style.transform = `scale(${s.toFixed(4)})`;
    if (ink.current) ink.current.style.opacity = a.toFixed(3);
    if (shadow.current) shadow.current.style.opacity = a.toFixed(3);
  };
  const rest = (shown: boolean) => {
    const el = scaler.current;
    if (!el) return;
    el.dataset.shown = String(shown);
    el.style.removeProperty("--glass-alpha");
    // At rest, no transform: a transformed layer isn't snapped to pixels.
    el.style.transform = "";
    if (ink.current) ink.current.style.opacity = shown ? "" : "0";
    if (shadow.current) shadow.current.style.opacity = shown ? "" : "0";
  };
  useLayoutEffect(() => {
    cancelAnimationFrame(frame.current);
    const wasOpen = progress.current > 0;
    if (!open && !wasOpen) return;
    if (!open && gone) {
      progress.current = 0;
      rest(false);
      closedRef.current?.();
      return;
    }
    touched();
    let timer = 0;
    let live = true;
    const from = progress.current;
    const start = () => {
      if (!live) return;
      const t0 = performance.now();
      scaler.current?.toggleAttribute("data-live", open);
      const step = () => {
        if (!live) return;
        const t = performance.now() - t0;
        const q = springProgress(t, EDIT_SPRING.response, EDIT_SPRING.damping);
        if (t > 450) {
          progress.current = open ? 1 : 0;
          rest(open);
          if (!open) closedRef.current?.();
          return;
        }
        draw(open ? from + (1 - from) * q : from * (1 - q));
        frame.current = requestAnimationFrame(step);
      };
      step();
    };
    const wait = open ? after : EDIT_SPRING.closeAfter;
    if (wait) timer = window.setTimeout(start, wait);
    else start();
    return () => {
      live = false;
      clearTimeout(timer);
      cancelAnimationFrame(frame.current);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // A finger down on it, wherever it goes: it leans after it as a menu does, about its center (filmed, tools/popstretch: 354 wide 345 for a finger 200 pt below).
  const leaner = useRef<ReturnType<typeof createLeaner> | null>(null);
  useEffect(() => () => leaner.current?.stop(), []);
  const fingerDown = (event: PointerEvent) => {
    const el = scaler.current;
    if (!el || progress.current !== 1 || event.button !== 0) return;
    leaner.current ??= createLeaner((lean) => {
      const box = scaler.current;
      if (!box || progress.current !== 1) return;
      box.style.transformOrigin = lean ? "50% 50%" : `${origin.x}px ${origin.y}px`;
      box.style.transform = lean ? leanTransform(lean, box.offsetWidth, box.offsetHeight) : "";
    });
    const r = el.parentElement!.getBoundingClientRect();
    const follow = (e: { clientX: number; clientY: number }) => leaner.current?.to(leanOf(menuLean(el.offsetHeight), el.offsetWidth, el.offsetHeight, e.clientX - r.left - el.offsetLeft - el.offsetWidth / 2, e.clientY - r.top - el.offsetTop - el.offsetHeight / 2, 0, 0));
    const up = () => {
      window.removeEventListener("pointermove", follow, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      leaner.current?.release();
      if (lit.current) {
        lit.current.style.transition = "opacity 330ms linear 80ms";
        lit.current.style.opacity = "0";
      }
    };
    follow(event);
    if (lit.current) {
      lit.current.style.transition = "opacity 100ms";
      lit.current.style.opacity = "1";
    }
    window.addEventListener("pointermove", follow, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
  };
  // Drawn unseen once the page is idle: a stack's first draw waits on its maps and on Metal's pipelines.
  useEffect(() => {
    return rehearse({
      key,
      build: () => document.createElement("div"),
      frame: (u, opaque) => {
        const el = scaler.current;
        if (!el || progress.current > 0 || openRef.current) return;
        draw(Math.min(1, u));
        progress.current = 0;
        el.style.setProperty("--glass-alpha", opaque ? "1" : WARM.alpha.toString());
        if (ink.current) ink.current.style.opacity = opaque ? "0" : WARM.alpha.toString();
        if (shadow.current) shadow.current.style.opacity = "0";
        // Opaque only through one device pixel at its middle.
        const px = 1 / (window.devicePixelRatio || 1);
        for (const layer of el.querySelectorAll<HTMLElement>(".glass-effect__layer")) layer.style.clipPath = opaque ? `inset(50% calc(50% - ${px}px) calc(50% - ${px}px) 50%)` : "";
      },
      done: () => {
        const el = scaler.current;
        if (!el) return;
        for (const layer of el.querySelectorAll<HTMLElement>(".glass-effect__layer")) layer.style.clipPath = "";
        if (progress.current === 0 && !openRef.current) rest(false);
      },
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={className} style={style} data-open={open || undefined}>
      <div ref={scaler} className="menu-edit" data-shown="false" style={{ width, height: SIZE.height, transformOrigin: `${origin.x}px ${origin.y}px` }} onPointerDownCapture={(event) => fingerDown(event.nativeEvent)}>
        <div ref={shadow} className="menu-shadow" style={{ borderRadius: SIZE.radius, boxShadow: glassShadow(60, scheme), opacity: 0 }} />
        <GlassEffect standalone shape={{ type: "capsule" }} width={width} height={SIZE.height} margin={40} lensGrid={1} material={menuMaterial(scheme)} style={{ boxShadow: "none" }} />
        {/* Under a finger, white over it all (film over dark: 57 -> 70, blank bit 100 pt off). */}
        <div ref={lit} aria-hidden="true" style={{ position: "absolute", inset: 0, borderRadius: SIZE.radius, background: "rgba(255, 255, 255, 0.066)", opacity: 0, pointerEvents: "none" }} />
        <div ref={ink} className="menu-edit__ink" style={{ opacity: 0 }}>
          {children}
        </div>
      </div>
    </div>
  );
}
