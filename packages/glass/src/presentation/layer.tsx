"use client";

import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { springProgress, springSettled } from "../engine/spring";
import { touched } from "../engine/warmup";
import { useIdiom } from "../internal/settings";
import { now } from "../internal/testing";
import { useTintDimming } from "../internal/tint-dim";
import { DIM, type Frame, type Idiom, type Scheme } from "./metrics";

/**
 * The layer alerts, dialogs, popovers, sheets and menus share: a portal over the page, the dim, what a touch outside does,
 * focus kept inside and given back, Escape, and the springs run by writing styles a frame at a time (no React renders while
 * it moves). Nothing on the way up from glass may be a backdrop root: opacity goes on each layer (`--glass-alpha` on glass
 * stacks, `--pres-alpha` on inks), never on a group around them.
 */
export type PresentationWindow = { width: number; height: number; x: number; y: number };

export function usePresentationEnvironment(): { idiom: Idiom; window: PresentationWindow | null } {
  const idiom = useIdiom();
  const [size, setSize] = useState<PresentationWindow | null>(null);
  useLayoutEffect(() => {
    const update = () => setSize((last) => (last && last.width === window.innerWidth && last.height === window.innerHeight ? last : { width: window.innerWidth, height: window.innerHeight, x: 0, y: 0 }));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return { idiom, window: size };
}

/** `rehearsing`: drawn unseen at idle, so a first open doesn't pay for the GPU's first draw of its filters (engine/warmup.ts). */
export type Phase = "closed" | "rehearsing" | "opening" | "open" | "closing";
export type Spring = { response: number; damping: number };

/** A spring from 0 to 1 calling `frame(p)` each frame; done at rest. `still`: at rest at once. Returns the cancel. */
export function runSpring(spring: Spring, frame: (p: number) => void, done?: () => void, still = false) {
  if (still) {
    frame(1);
    done?.();
    return () => {};
  }
  const start = now();
  let handle = 0;
  const step = () => {
    const t = now() - start;
    if (springSettled(t, spring.response, spring.damping, 0.001)) {
      frame(1);
      done?.();
      return;
    }
    frame(springProgress(t, spring.response, spring.damping));
    handle = requestAnimationFrame(step);
  };
  frame(0);
  handle = requestAnimationFrame(step);
  return () => cancelAnimationFrame(handle);
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/** Focus kept in `box` while it's shown: taken on presenting, Tab goes round, Escape asks, and it's given back after. */
export function useModalFocus(box: RefObject<HTMLElement | null>, active: boolean, onEscape: () => void) {
  const escape = useRef(onEscape);
  useLayoutEffect(() => {
    escape.current = onEscape;
  });
  useEffect(() => {
    if (!active) return;
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        escape.current();
        return;
      }
      if (event.key !== "Tab" || !box.current) return;
      const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (!items.length) return event.preventDefault();
      const at = items.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey ? (at <= 0 ? items.length - 1 : at - 1) : at === items.length - 1 ? 0 : at + 1;
      event.preventDefault();
      items[next].focus({ preventScroll: true });
    };
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("keydown", key, true);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [active, box]);
}

/** Over the page: a touch outside the presentation. With `onRelease`, it's dismissed when the touch lifts, wherever; without, refused. */
function Scrim({ onRelease }: { onRelease: (() => void) | null }) {
  return (
    <div
      className="glass-pres-scrim"
      onPointerDown={(event) => {
        touched();
        try {
          (event.target as Element).setPointerCapture(event.pointerId);
        } catch {
          // Synthetic pointers have nothing to capture.
        }
      }}
      onPointerUp={() => onRelease?.()}
    />
  );
}

export type LayerProps = {
  scheme: Scheme;
  /** A black dim under it, its strength the scheme's, its opacity driven by `--pres-alpha`. */
  dim: boolean;
  phase: Phase;
  onOutside: (() => void) | null;
  children: ReactNode;
  frame: Frame;
};

export function PresentationLayer({ scheme, dim, phase, onOutside, children, frame }: LayerProps) {
  useTintDimming(phase === "opening" || phase === "open");
  if (phase === "closed") return null;
  return createPortal(
    <div className="glass-pres-layer" data-phase={phase} aria-hidden={phase === "rehearsing" || undefined} style={{ left: frame.x, top: frame.y, width: frame.width, height: frame.height }}>
      {dim ? <div className="glass-pres-dim" style={{ background: `rgba(0, 0, 0, ${DIM[scheme]})` }} /> : null}
      {phase === "closing" || phase === "rehearsing" ? null : <Scrim onRelease={onOutside} />}
      {children}
    </div>,
    document.body,
  );
}
