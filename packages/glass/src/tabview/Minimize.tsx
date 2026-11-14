"use client";

import { type CSSProperties, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { GlassEffect } from "../internal/primitive";
import type { BarLayout } from "./layout";
import { INK, MINIMIZED } from "./metrics";

/** The selected tab's icon in its circle: the bar's ink over that small glass (sampled on iOS, light and dark). */
const CIRCLE_INK = { light: "rgb(0, 134, 252)", dark: "rgb(35, 180, 255)" };
import { springProgress, springSettled } from "../engine/spring";
import { now as clock } from "../internal/testing";
import { useReducedMotion } from "../internal/media";
import type { TabBarMinimizeBehavior } from "./TabView";
import type { Rect } from "./tapAnimation";

type Spring = { response: number; damping: number; delay: number };

/**
 * Whether the bar is minimized, from the scrolling of the content under it
 * (`.tabBarMinimizeBehavior`): onScrollDown minimizes once the content has
 * scrolled MINIMIZED.minimizeTravel pt down and expands only at the top (see
 * below); onScrollUp minimizes after MINIMIZED.scrollThreshold pt up and
 * expands as far back down. `automatic` and `never` don't.
 */
export function useScrollMinimize(content: RefObject<HTMLElement | null>, behavior: TabBarMinimizeBehavior) {
  const [minimized, setMinimized] = useState(false);
  const enabled = behavior === "onScrollDown" || behavior === "onScrollUp";
  useEffect(() => {
    const element = content.current;
    if (!element || !enabled) return;
    const last = new WeakMap<EventTarget, number>();
    let travel = 0;
    let expandTimer = 0;
    const down = behavior === "onScrollDown";
    // iOS 27.2 (.onScrollDown) minimizes after ~31 pt of scrolling down, and expands only when the content
    // overscrolls its top: at the bounce's turn, ~90 ms after it reaches the top moving up. Scrolling back up
    // anywhere short of the top leaves the bar minimized, however far or fast (GlassDemo -trace with the
    // scroll offset, frames/audit/gestures/expand-rule{,2,3}). A browser scroller doesn't overscroll: reaching
    // the top moving up, or a further pull at the top, stands for it.
    const expandSoon = () => {
      window.clearTimeout(expandTimer);
      expandTimer = window.setTimeout(() => setMinimized(false), MINIMIZED.expandAtTop);
    };
    const onScroll = (event: Event) => {
      const target = event.target as HTMLElement;
      const top = target.scrollTop;
      const before = last.get(target) ?? top;
      last.set(target, top);
      const delta = top - before;
      // Accumulate travel in one direction; a reversal starts over.
      travel = Math.sign(delta) === Math.sign(travel) ? travel + delta : delta;
      if (!down) {
        if (top <= 0) setMinimized(true);
        else if (travel > MINIMIZED.scrollThreshold) setMinimized(false);
        else if (travel < -MINIMIZED.scrollThreshold) setMinimized(true);
        return;
      }
      if (top <= 0 && delta < 0) expandSoon();
      else if (top > 0 && travel > MINIMIZED.minimizeTravel) {
        window.clearTimeout(expandTimer);
        setMinimized(true);
      }
    };
    // A pull past the top (a wheel or a touch moving content down while it is already there).
    const atTop = (event: Event) => {
      let node = event.target as HTMLElement | null;
      while (node && node !== element && !(node.scrollHeight > node.clientHeight && getComputedStyle(node).overflowY !== "visible")) node = node.parentElement;
      return !node || node === element || node.scrollTop <= 0;
    };
    const onWheel = (event: WheelEvent) => {
      if (down && event.deltaY < 0 && atTop(event)) expandSoon();
    };
    let touchY: number | null = null;
    const onTouchStart = (event: TouchEvent) => (touchY = event.touches[0]?.clientY ?? null);
    const onTouchMove = (event: TouchEvent) => {
      const y = event.touches[0]?.clientY;
      if (down && touchY !== null && y !== undefined && y - touchY > MINIMIZED.pullAtTop && atTop(event)) expandSoon();
    };
    element.addEventListener("wheel", onWheel, { capture: true, passive: true });
    element.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
    element.addEventListener("touchmove", onTouchMove, { capture: true, passive: true });
    // Scroll events don't bubble: listen in the capture phase for any scroller in the content.
    element.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      window.clearTimeout(expandTimer);
      element.removeEventListener("scroll", onScroll, { capture: true });
      element.removeEventListener("wheel", onWheel, { capture: true });
      element.removeEventListener("touchstart", onTouchStart, { capture: true });
      element.removeEventListener("touchmove", onTouchMove, { capture: true });
    };
  }, [content, behavior, enabled]);
  return [enabled && minimized, setMinimized] as const;
}

/** Minimize progress (0 expanded, 1 minimized) of the bar and of the accessory's x/width and y. */
export type MinimizeProgress = { bar: number; x: number; y: number };

type Channel = { from: number; to: number; start: number; spring: Spring };

/** Springs each channel toward `minimized`, from wherever it is when the target changes. */
export function useMinimizeProgress(minimized: boolean): MinimizeProgress {
  const target = minimized ? 1 : 0;
  const channels = useRef<Record<keyof MinimizeProgress, Channel> | null>(null);
  const [progress, setProgress] = useState<MinimizeProgress>({ bar: target, x: target, y: target });
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion) {
      channels.current = null;
      setProgress({ bar: target, x: target, y: target });
      return;
    }
    const value = (channel: Channel, time: number) =>
      channel.from + (channel.to - channel.from) * springProgress(time - channel.start, channel.spring.response, channel.spring.damping);
    const time = clock();
    if (!channels.current) {
      const rest = (spring: Spring): Channel => ({ from: target, to: target, start: -Infinity, spring });
      channels.current = { bar: rest(MINIMIZED.bar), x: rest(MINIMIZED.minimize.x), y: rest(MINIMIZED.minimize.y) };
      return;
    }
    const springs = minimized ? MINIMIZED.minimize : MINIMIZED.expand;
    const next = { bar: MINIMIZED.bar, x: springs.x, y: springs.y };
    const current = channels.current;
    for (const key of ["bar", "x", "y"] as const) {
      const at = current[key].from === current[key].to ? current[key].to : value(current[key], time);
      current[key] = { from: at, to: target, start: time + next[key].delay * 1000, spring: next[key] };
    }
    let frame = 0;
    const tick = (t: number) => {
      const at = (key: keyof MinimizeProgress) => value(current[key], t);
      flushSync(() => setProgress({ bar: at("bar"), x: at("x"), y: at("y") }));
      const settled = Object.values(current).every((c) => springSettled(t - c.start, c.spring.response, c.spring.damping));
      if (settled) {
        for (const key of ["bar", "x", "y"] as const) current[key].from = target;
        setProgress({ bar: target, x: target, y: target });
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Only a new target restarts the springs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minimized, reducedMotion]);

  return progress;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpRect = (a: Rect, b: Rect, t: number): Rect => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  width: lerp(a.width, b.width, t),
  height: lerp(a.height, b.height, t),
});

/** Where the minimized pieces sit in a screen of this size. */
export function minimizedFrames(screen: { width: number; height: number }, search: boolean) {
  const { circle, inset, gap, accessoryHeight } = MINIMIZED;
  const y = screen.height - inset - circle;
  const selected = { x: inset, y, width: circle, height: circle };
  const searchCircle = { x: screen.width - inset - circle, y, width: circle, height: circle };
  const left = inset + circle + gap;
  const right = search ? searchCircle.x - gap : screen.width - inset;
  const accessory = { x: left, y: y + (circle - accessoryHeight) / 2, width: right - left, height: accessoryHeight };
  return { selected, search: searchCircle, accessory };
}

/** The bar's glass on its way into the selected tab's circle, and how much of it and of its ink shows. */
export function barMinimizeState(bar: BarLayout, screen: { width: number; height: number }, m: number) {
  const circle = minimizedFrames(screen, false).selected;
  return {
    rect: lerpRect(bar.platter, circle, clamp01(m)),
    // The titles and icons go first; the glass hands over to the circle's own as it arrives.
    inkAlpha: clamp01(1 - m / 0.35),
    glassAlpha: clamp01(1 - (m - 0.55) / 0.35),
  };
}

/** Scale and translate a fixed-size piece of glass (`base`, laid out at `origin`) onto `rect`. */
function placed(origin: Rect, rect: Rect): CSSProperties {
  const sx = rect.width / origin.width;
  const sy = rect.height / origin.height;
  return {
    position: "absolute",
    left: origin.x,
    top: origin.y,
    transform:
      Math.abs(sx - 1) > 1e-4 || Math.abs(sy - 1) > 1e-4 || Math.abs(rect.x - origin.x) > 1e-3 || Math.abs(rect.y - origin.y) > 1e-3
        ? `translate(${rect.x + rect.width / 2 - (origin.x + origin.width / 2)}px, ${rect.y + rect.height / 2 - (origin.y + origin.height / 2)}px) scale(${sx}, ${sy})`
        : undefined,
  };
}

const fade = (alpha: number): CSSProperties => ({ "--pad-glass-alpha": alpha, visibility: alpha > 0 ? "visible" : "hidden" }) as CSSProperties;

/**
 * Everything of the minimized bar that the bar itself doesn't draw: the
 * selected tab's circle, the search tab's circle, and the bottom accessory
 * (above the bar expanded, between the circles minimized).
 */
export function MinimizedChrome({
  bar,
  screen,
  progress,
  selectedIcon,
  searchIcon,
  searchSelected,
  accessory,
  scheme,
  onExpand,
  onSearch,
}: {
  bar: BarLayout;
  screen: { width: number; height: number };
  progress: MinimizeProgress;
  selectedIcon: ReactNode;
  /** The search tab's icon, if there is one. */
  searchIcon?: ReactNode;
  searchSelected: boolean;
  accessory?: ReactNode;
  scheme: "light" | "dark";
  onExpand: () => void;
  onSearch: () => void;
}) {
  const frames = minimizedFrames(screen, Boolean(searchIcon));
  const { accessoryGap, accessoryHeight } = MINIMIZED;
  const circleAlpha = clamp01((progress.bar - 0.55) / 0.35);
  const ink = INK[scheme];
  const expandedAccessory = { x: bar.platter.x, y: bar.platter.y - accessoryGap - accessoryHeight, width: bar.platter.width, height: accessoryHeight };
  const accessoryRect = {
    x: lerp(expandedAccessory.x, frames.accessory.x, progress.x),
    width: lerp(expandedAccessory.width, frames.accessory.width, progress.x),
    y: lerp(expandedAccessory.y, frames.accessory.y, progress.y),
    height: accessoryHeight,
  };
  // The accessory's glass: one piece per resting size, scaled to the moving frame; the wide one for the first
  // half of the way, the narrow one for the rest (each at most ~0.9x / 1.1x its own size). Cross-fading the two
  // drew both the whole way, two more glasses: the minimize ran at ~80-100 fps in Chrome.
  const wide = progress.x < 0.5 ? 1 : 0;
  const circleShown = circleAlpha > 0;
  const searchScale = 0.6 + 0.4 * circleAlpha;
  return (
    <>
      {accessory ? (
        <>
          <GlassEffect width={expandedAccessory.width} height={accessoryHeight} margin={12} className="pad-fade tab-bar__accessory-glass" style={{ ...placed(expandedAccessory, accessoryRect), ...fade(wide) }} />
          <GlassEffect width={frames.accessory.width} height={accessoryHeight} margin={12} className="pad-fade tab-bar__accessory-glass" style={{ ...placed(frames.accessory, accessoryRect), ...fade(1 - wide) }} />
          <div
            className="tab-bar__accessory"
            style={{ left: accessoryRect.x, top: accessoryRect.y, width: accessoryRect.width, height: accessoryRect.height, color: scheme === "dark" ? "#fff" : "#000" }}
          >
            {accessory}
          </div>
        </>
      ) : null}
      <GlassEffect width={frames.selected.width} height={frames.selected.height} shape={{ type: "circle" }} margin={12} className="pad-fade tab-bar__circle-glass" style={{ ...placed(frames.selected, frames.selected), ...fade(circleAlpha) }} />
      {circleShown ? (
        <button
          type="button"
          className="tab-bar__circle"
          aria-label="Show Tab Bar"
          style={{ left: frames.selected.x, top: frames.selected.y, width: frames.selected.width, height: frames.selected.height, color: CIRCLE_INK[scheme], opacity: circleAlpha }}
          onClick={onExpand}
        >
          {selectedIcon}
        </button>
      ) : null}
      {searchIcon ? (
        <>
          <GlassEffect
            width={frames.search.width}
            height={frames.search.height}
            shape={{ type: "circle" }}
            margin={12}
            className="pad-fade"
            style={{ ...placed(frames.search, { ...frames.search, x: frames.search.x + (frames.search.width * (1 - searchScale)) / 2, y: frames.search.y + (frames.search.height * (1 - searchScale)) / 2, width: frames.search.width * searchScale, height: frames.search.height * searchScale }), ...fade(circleAlpha) }}
          />
          {circleShown ? (
            <button
              type="button"
              className="tab-bar__circle"
              aria-label="Search"
              style={{ left: frames.search.x, top: frames.search.y, width: frames.search.width, height: frames.search.height, color: searchSelected ? CIRCLE_INK[scheme] : ink.unselected, opacity: circleAlpha }}
              onClick={onSearch}
            >
              {searchIcon}
            </button>
          ) : null}
        </>
      ) : null}
    </>
  );
}
