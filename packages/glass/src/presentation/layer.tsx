"use client";

import { createContext, type ReactNode, type RefObject, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { springProgress, springSettled } from "../tabview/spring";
import { touched } from "../engine/warmup";
import { DIM, type Frame, type Idiom, type Scheme } from "./metrics";

/**
 * The presentation layer alerts, dialogs and popovers share (sheets and menus will too): a portal over the page, the dim,
 * what a touch outside does, focus kept inside and given back, Escape, and running the springs by writing styles a frame at
 * a time (no React renders while it moves). Nothing on the way up from glass may be a backdrop root: opacity goes on each
 * layer (`--glass-alpha` on glass stacks, `--pres-alpha` on inks), never a group around them.
 */
export type PresentationEnvironment = { idiom: Idiom; window: { width: number; height: number; x: number; y: number } | null; root: HTMLElement | null };

const Environment = createContext<PresentationEnvironment>({ idiom: "phone", window: null, root: null });

/** Where presentations of everything inside go: `idiom`, and the window they center in (default: the browser's, its width picking phone or iPad). */
export function PresentationRoot({ idiom, window: frame, root, children }: { idiom?: Idiom; window?: PresentationEnvironment["window"]; root?: HTMLElement | null; children: ReactNode }) {
  const parent = useContext(Environment);
  const value = useMemo(() => ({ idiom: idiom ?? parent.idiom, window: frame ?? parent.window, root: root ?? parent.root }), [idiom, parent.idiom, frame, parent.window, root, parent.root]);
  return <Environment.Provider value={value}>{children}</Environment.Provider>;
}

export function usePresentationEnvironment() {
  const env = useContext(Environment);
  const [browserSize, setBrowserSize] = useState<{ width: number; height: number; x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    if (env.window) return;
    const update = () => setBrowserSize({ width: window.innerWidth, height: window.innerHeight, x: 0, y: 0 });
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [env.window]);
  const size = env.window ?? browserSize;
  const idiom: Idiom = env.window || env.idiom !== "phone" ? env.idiom : size && size.width >= 668 ? "pad" : "phone";
  return { idiom, window: size, root: env.root };
}

/**
 * UIKit's tintAdjustmentMode: while a presentation is up, what's tinted through UIKit under it goes gray (a ProgressView's bar, the phone's and Duo's tab bar: real tab, not an iPad's top bar, nor SwiftUI's own tints).
 * `data-tint-dimmed` on the root for CSS; `useTintDimmed` for what needs to know.
 */
let dimmers = 0;
const dimListeners = new Set<() => void>();
const dimChanged = () => {
  document.documentElement.toggleAttribute("data-tint-dimmed", dimmers > 0);
  dimListeners.forEach((f) => f());
};
export function useTintDimming(active: boolean) {
  useEffect(() => {
    if (!active) return;
    dimmers += 1;
    dimChanged();
    return () => {
      dimmers -= 1;
      dimChanged();
    };
  }, [active]);
}
export const useTintDimmed = () =>
  useSyncExternalStore(
    (changed) => {
      dimListeners.add(changed);
      return () => dimListeners.delete(changed);
    },
    () => dimmers > 0,
    () => false,
  );

/** `rehearsing`: drawn unseen at idle, so a first open doesn't pay for Metal's pipelines (engine/warmup.ts). */
export type Phase = "closed" | "rehearsing" | "opening" | "open" | "closing";
type Spring = { response: number; damping: number };

/** A spring from 0 to 1 calling `frame(p)` each frame; done at rest. Returns the cancel. */
export function runSpring(spring: Spring, frame: (p: number) => void, done?: () => void) {
  const start = performance.now();
  (window as unknown as { __presSpring?: number[] }).__presSpring?.push(start);
  let handle = 0;
  const step = () => {
    const t = performance.now() - start;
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
      const items = [...box.current.querySelectorAll<HTMLElement>('button:not([disabled]), input, a[href], [tabindex="0"]')];
      if (!items.length) return event.preventDefault();
      const at = items.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey ? (at <= 0 ? items.length - 1 : at - 1) : at === items.length - 1 ? 0 : at + 1;
      event.preventDefault();
      items[next].focus({ preventScroll: true });
    };
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("keydown", key, true);
      before?.focus?.({ preventScroll: true });
    };
  }, [active, box]);
}

/** Over the page: a touch outside the presentation. `dismiss` set: on release wherever it lifted, the dismissal. Without, it's refused. */
function Scrim({ onRelease }: { onRelease: (() => void) | null }) {
  return (
    <div
      className="pres-scrim"
      onPointerDown={(event) => {
        touched();
        (event.target as Element).setPointerCapture?.(event.pointerId);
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

/** The portal, dim and scrim. `frame`: the window, in the page. */
export function PresentationLayer({ scheme, dim, phase, onOutside, children, frame, root }: LayerProps & { root: HTMLElement | null }) {
  useTintDimming(phase === "opening" || phase === "open");
  if (phase === "closed") return null;
  const host = root ?? document.body;
  return createPortal(
    <div className="pres-layer" data-phase={phase} aria-hidden={phase === "rehearsing" || undefined} style={root ? { position: "absolute", left: 0, top: 0, width: frame.width, height: frame.height } : { left: frame.x, top: frame.y, width: frame.width, height: frame.height }}>
      {dim ? <div className="pres-dim" style={{ background: `rgba(0, 0, 0, ${DIM[scheme]})` }} /> : null}
      {phase === "closing" || phase === "rehearsing" ? null : <Scrim onRelease={onOutside} />}
      {children}
    </div>,
    host,
  );
}
