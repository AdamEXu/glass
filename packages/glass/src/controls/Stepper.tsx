"use client";

import { type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useGlassSettings } from "../GlassProvider";
import { SCROLL_SLOP } from "../list/metrics";
import { REPEAT, repeatInterval, STEPPER, STEPPER_COLORS } from "./metrics";
import "./controls.css";

export type StepperProps = {
  /** SwiftUI `value:`, controlled. Leave it out and the stepper keeps its own, from `defaultValue`. */
  value?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
  /** `in:`. Its ends dim their side and it stops there; a step past an end lands on it. */
  in?: readonly [number, number];
  step?: number;
  /** SwiftUI's `onIncrement:onDecrement:` form: no value of its own, neither side ever dims. */
  onIncrement?: () => void;
  onDecrement?: () => void;
  /** SwiftUI `.disabled(_:)`. As on iOS it doesn't look any different; it only stops responding. */
  disabled?: boolean;
  /** SwiftUI `.labelsHidden()`: the label is only spoken, the row is the control's height + padding, and the fill is its stronger one. */
  labelsHidden?: boolean;
  /** The label, at the leading edge; the control at the trailing one. */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
};

type Side = "minus" | "plus";

const Glyph = ({ side }: { side: Side }) => {
  const r = STEPPER.glyph / 2 - STEPPER.stroke / 2;
  return (
    <svg className="glass-stepper__glyph" viewBox="-8 -8 16 16" aria-hidden="true" style={{ left: STEPPER[side].x - 8 - (side === "plus" ? STEPPER.split : STEPPER.capsuleX), top: STEPPER[side].y - 8 }}>
      <path d={side === "plus" ? `M${-r} 0H${r}M0 ${-r}V${r}` : `M${-r} 0H${r}`} fill="none" stroke="currentColor" strokeWidth={STEPPER.stroke} strokeLinecap="round" />
    </svg>
  );
};

/** SwiftUI's `Stepper`. A press is at once (late in a List's row, where a quick tap shows nothing) and acts on release; held, it repeats, quicker and quicker; a finger off the control only pauses it. */
export function Stepper({ value, defaultValue = 0, onChange, in: range = [-Infinity, Infinity], step = 1, onIncrement, onDecrement, disabled = false, labelsHidden = false, children, className, style, "aria-label": ariaLabel }: StepperProps) {
  const { scheme } = useGlassSettings();
  const colors = STEPPER_COLORS[scheme];
  const [own, setOwn] = useState(defaultValue);
  const current = value ?? own;
  const manual = !!(onIncrement || onDecrement);
  const atEnd = useCallback((side: Side, v: number) => !manual && (side === "minus" ? v <= range[0] : v >= range[1]), [manual, range]);
  const live = useRef({ current, onChange, onIncrement, onDecrement, step, range, atEnd });
  useLayoutEffect(() => {
    live.current = { current, onChange, onIncrement, onDecrement, step, range, atEnd };
  });
  const control = useRef<HTMLSpanElement>(null);
  const segments = useRef<{ minus: HTMLButtonElement | null; plus: HTMLButtonElement | null }>({ minus: null, plus: null });
  const session = useRef<{ end: () => void } | null>(null);
  useEffect(() => () => session.current?.end(), []);

  const apply = useCallback((side: Side) => {
    const l = live.current;
    if (l.atEnd(side, l.current)) return false;
    if (l.onIncrement || l.onDecrement) {
      (side === "plus" ? l.onIncrement : l.onDecrement)?.();
      return true;
    }
    const next = Math.min(l.range[1], Math.max(l.range[0], l.current + (side === "plus" ? l.step : -l.step)));
    l.current = next;
    setOwn(next);
    l.onChange?.(next);
    return true;
  }, []);

  const down = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (disabled || event.button !== 0) return;
    const el = control.current!;
    const box = el.getBoundingClientRect();
    // (Drawn, not hosted: nothing's hit in the 0.67 outside the capsule.)
    const within = (e: { clientX: number; clientY: number }) => {
      const x = e.clientX - box.left;
      return x >= STEPPER.capsuleX && x <= STEPPER.capsuleX + STEPPER.capsuleWidth && e.clientY >= box.top && e.clientY <= box.bottom;
    };
    if (!within(event)) return;
    session.current?.end();
    const inRow = !!el.closest(".list-row");
    const id = event.pointerId;
    const startY = event.clientY;
    const sideAt = (e: { clientX: number }): Side => (e.clientX - box.left < STEPPER.split ? "minus" : "plus");
    let finger = { clientX: event.clientX, clientY: event.clientY };
    let shown = !inRow;
    let fired = 0;
    let lit: HTMLButtonElement | null = null;
    const paint = () => {
      const side = sideAt(finger);
      const next = shown && within(finger) && !live.current.atEnd(side, live.current.current) ? segments.current[side] : null;
      if (next === lit) return;
      if (lit) delete lit.dataset.pressed;
      if (next) next.dataset.pressed = "";
      lit = next;
    };
    let timer = 0;
    let showTimer = 0;
    const tick = () => {
      if (within(finger)) apply(sideAt(finger));
      fired += 1;
      paint();
      timer = window.setTimeout(tick, repeatInterval(fired));
    };
    timer = window.setTimeout(tick, inRow ? REPEAT.firstInRow : REPEAT.first);
    if (inRow) {
      showTimer = window.setTimeout(() => {
        shown = true;
        paint();
      }, REPEAT.pressInRow);
    } else paint();
    const end = () => {
      clearTimeout(timer);
      clearTimeout(showTimer);
      if (lit) delete lit.dataset.pressed;
      lit = null;
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", end, true);
      window.removeEventListener("wheel", end, true);
      window.removeEventListener("scroll", end, true);
      window.removeEventListener("touchmove", hold, true);
      session.current = null;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      finger = e;
      // Until the press shows, the list's scroll view can still take it.
      if (inRow && !shown && Math.abs(e.clientY - startY) > SCROLL_SLOP) return end();
      paint();
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      finger = e;
      if (within(e) && !fired) apply(sideAt(e));
      end();
    };
    // Once it shows, the control has the finger: no scrolling.
    const hold = (e: TouchEvent) => {
      if (shown) e.preventDefault();
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", end, true);
    window.addEventListener("wheel", end, { capture: true, passive: true });
    window.addEventListener("scroll", end, { capture: true, passive: true });
    window.addEventListener("touchmove", hold, { capture: true, passive: false });
    session.current = { end };
  };

  const segment = (side: Side) => {
    const end = atEnd(side, current);
    return (
      <button
        ref={(el) => {
          segments.current[side] = el;
        }}
        type="button"
        className="glass-stepper__segment"
        data-side={side}
        data-end={end ? "" : undefined}
        tabIndex={disabled ? -1 : undefined}
        aria-label={side === "plus" ? "Increment" : "Decrement"}
        aria-disabled={end || disabled || undefined}
        // Only the keyboard's: a finger's handled on the control, with its own bounds.
        onClick={(e) => {
          if (e.detail === 0 && !disabled) apply(side);
        }}
      >
        <Glyph side={side} />
      </button>
    );
  };

  const vars = {
    "--stepper-fill": labelsHidden ? colors.hiddenFill : colors.fill,
    "--stepper-divider": labelsHidden ? colors.hiddenDivider : colors.divider,
    "--stepper-pressed": colors.pressed,
    "--stepper-glyph": colors.glyph,
    "--stepper-end": colors.divider,
    "--stepper-glyph-scale": STEPPER.pressedScale,
    ...style,
  } as CSSProperties;
  return (
    <div className={`glass-stepper${className ? ` ${className}` : ""}`} data-labels-hidden={labelsHidden ? "" : undefined} data-disabled={disabled ? "" : undefined} style={vars} role="group" aria-label={ariaLabel ?? (typeof children === "string" ? children : undefined)}>
      {labelsHidden ? <span className="glass-visually-hidden">{children}</span> : <span className="glass-stepper__label">{children}</span>}
      <span ref={control} className="glass-stepper__control" onPointerDown={down}>
        <span className="glass-stepper__capsule">
          {segment("minus")}
          {segment("plus")}
        </span>
        <span className="glass-stepper__divider" aria-hidden="true" />
      </span>
    </div>
  );
}
