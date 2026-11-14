"use client";

import { type AriaAttributes, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { labelColor } from "../internal/primitive";
import { useGlassSettings } from "../internal/settings";
import { SCROLL_SLOP } from "../list/metrics";
import { REPEAT, repeatInterval, STEPPER, STEPPER_COLORS } from "./metrics";
import { useListRow } from "../list/row-context";

export type StepperProps = AriaAttributes & {
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  /** An end dims its side and stops there; a step past an end lands on it. */
  min?: number;
  max?: number;
  step?: number;
  /** The manual form: no value of its own, and neither side ever dims. */
  onIncrement?: () => void;
  onDecrement?: () => void;
  /** Stops responding without looking any different, as on iOS. */
  disabled?: boolean;
  label?: ReactNode;
  labelHidden?: boolean;
  incrementLabel?: string;
  decrementLabel?: string;
  name?: string;
  id?: string;
  className?: string;
  style?: CSSProperties;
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

const KEY_SIDES: Record<string, Side> = { ArrowUp: "plus", ArrowRight: "plus", ArrowDown: "minus", ArrowLeft: "minus" };

/**
 * iOS's stepper: flat, its press shows at once and acts on release; held, it repeats quicker and quicker, and a finger
 * off the control only pauses it. With a value it is a `role="spinbutton"`; the manual form is two buttons.
 */
export function Stepper({
  value,
  defaultValue = 0,
  onValueChange,
  min = -Infinity,
  max = Infinity,
  step = 1,
  onIncrement,
  onDecrement,
  disabled = false,
  label,
  labelHidden = false,
  incrementLabel = "Increment",
  decrementLabel = "Decrement",
  name,
  id,
  className,
  style,
  ...aria
}: StepperProps) {
  const { scheme } = useGlassSettings();
  const inRow = useListRow() !== null;
  const colors = STEPPER_COLORS[scheme];
  const labelId = useId();
  const [own, setOwn] = useState(defaultValue);
  const current = value ?? own;
  const manual = !!(onIncrement || onDecrement);
  const atEnd = useCallback((side: Side, v: number) => !manual && (side === "minus" ? v <= min : v >= max), [manual, min, max]);
  const live = useRef({ current, onValueChange, onIncrement, onDecrement, step, min, max, atEnd, inRow });
  useLayoutEffect(() => {
    live.current = { current, onValueChange, onIncrement, onDecrement, step, min, max, atEnd, inRow };
  });
  const control = useRef<HTMLSpanElement>(null);
  const segments = useRef<{ minus: HTMLElement | null; plus: HTMLElement | null }>({ minus: null, plus: null });
  const session = useRef<{ end: () => void } | null>(null);
  useEffect(() => () => session.current?.end(), []);

  const setTo = useCallback((next: number) => {
    const l = live.current;
    const clamped = Math.min(l.max, Math.max(l.min, next));
    if (clamped === l.current) return;
    l.current = clamped;
    setOwn(clamped);
    l.onValueChange?.(clamped);
  }, []);

  const apply = useCallback(
    (side: Side) => {
      const l = live.current;
      if (l.atEnd(side, l.current)) return false;
      if (l.onIncrement || l.onDecrement) {
        (side === "plus" ? l.onIncrement : l.onDecrement)?.();
        return true;
      }
      setTo(l.current + (side === "plus" ? l.step : -l.step));
      return true;
    },
    [setTo],
  );

  const down = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (disabled || event.button !== 0) return;
    const el = control.current!;
    const box = el.getBoundingClientRect();
    // The drawn capsule, not the frame: the 0.67 px outside it takes no touch.
    const within = (e: { clientX: number; clientY: number }) => {
      const x = e.clientX - box.left;
      return x >= STEPPER.capsuleX && x <= STEPPER.capsuleX + STEPPER.capsuleWidth && e.clientY >= box.top && e.clientY <= box.bottom;
    };
    if (!within(event)) return;
    session.current?.end();
    const row = live.current.inRow;
    const pointerId = event.pointerId;
    const startY = event.clientY;
    const sideAt = (e: { clientX: number }): Side => (e.clientX - box.left < STEPPER.split ? "minus" : "plus");
    let finger = { clientX: event.clientX, clientY: event.clientY };
    let shown = !row;
    let fired = 0;
    let lit: HTMLElement | null = null;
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
    timer = window.setTimeout(tick, row ? REPEAT.firstInRow : REPEAT.first);
    if (row) {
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
      if (e.pointerId !== pointerId) return;
      finger = e;
      if (row && !shown && Math.abs(e.clientY - startY) > SCROLL_SLOP) return end();
      paint();
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      finger = e;
      if (within(e) && !fired) apply(sideAt(e));
      end();
    };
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

  const keyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (disabled || event.altKey || event.ctrlKey || event.metaKey) return;
    const side = KEY_SIDES[event.key];
    if (side) apply(side);
    else if (!manual && event.key === "Home" && Number.isFinite(min)) setTo(min);
    else if (!manual && event.key === "End" && Number.isFinite(max)) setTo(max);
    else return;
    event.preventDefault();
  };

  const segment = (side: Side) => {
    const end = atEnd(side, current);
    const shared = {
      ref: (el: HTMLElement | null) => {
        segments.current[side] = el;
      },
      className: "glass-stepper__segment",
      "data-side": side,
      "data-end": end ? "" : undefined,
      children: <Glyph side={side} />,
    };
    if (!manual) return <span {...shared} />;
    return (
      <button
        {...shared}
        type="button"
        tabIndex={disabled ? -1 : undefined}
        aria-label={side === "plus" ? incrementLabel : decrementLabel}
        aria-disabled={disabled || undefined}
        // Only the keyboard's click: a finger is handled on the control, with its own bounds and timing.
        onClick={(e) => {
          if (e.detail === 0 && !disabled) apply(side);
        }}
      />
    );
  };

  const hasLabel = label != null && label !== false;
  const labelledBy = aria["aria-label"] == null && hasLabel ? labelId : undefined;
  const vars = {
    color: labelColor(scheme),
    "--glass-stepper-fill": labelHidden ? colors.hiddenFill : colors.fill,
    "--glass-stepper-divider": labelHidden ? colors.hiddenDivider : colors.divider,
    "--glass-stepper-pressed": colors.pressed,
    "--glass-stepper-glyph": colors.glyph,
    "--glass-stepper-end": colors.divider,
    "--glass-stepper-glyph-scale": STEPPER.pressedScale,
    ...style,
  } as CSSProperties;
  const finite = (v: number) => (Number.isFinite(v) ? v : undefined);
  return (
    <div
      className={`glass-stepper${className ? ` ${className}` : ""}`}
      data-scheme={scheme}
      data-labels-hidden={labelHidden ? "" : undefined}
      data-disabled={disabled ? "" : undefined}
      style={vars}
      {...(manual ? { ...aria, id, role: "group", "aria-labelledby": aria["aria-labelledby"] ?? labelledBy, "aria-disabled": disabled || undefined } : {})}
    >
      <span id={hasLabel ? labelId : undefined} className={labelHidden ? "glass-visually-hidden" : "glass-stepper__label"}>
        {label}
      </span>
      <span
        ref={control}
        className="glass-stepper__control"
        onPointerDown={down}
        onKeyDown={keyDown}
        {...(manual
          ? {}
          : {
              ...aria,
              id,
              role: "spinbutton",
              tabIndex: disabled ? -1 : 0,
              "aria-valuenow": current,
              "aria-valuemin": finite(min),
              "aria-valuemax": finite(max),
              "aria-labelledby": aria["aria-labelledby"] ?? labelledBy,
              "aria-disabled": disabled || undefined,
            })}
      >
        <span className="glass-stepper__capsule">
          {segment("minus")}
          {segment("plus")}
        </span>
        <span className="glass-stepper__divider" aria-hidden="true" />
      </span>
      {name !== undefined && !manual && !disabled ? <input type="hidden" name={name} value={String(current)} /> : null}
    </div>
  );
}
