"use client";

import { type CSSProperties, type KeyboardEvent, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { easeInOut, WHEEL } from "./metrics";
import "./pickers.css";

declare global {
  interface Window {
    /** Checks: every drawn position, as the sim's trace has it. */
    __wheelTrace?: [number, string, number][];
    __calTrace?: [number, number][];
    __popTrace?: [number, number, number][];
  }
}

export type WheelColumn = {
  id: string;
  /** Left of the column's rows in the picker, and their width: [above and below the band, in it] (rows there are bigger, boxes follow). */
  x: [number, number];
  width: [number, number];
  /** The rest of the text, right-aligned up to 5 pt before the box (a date row's weekday). */
  before?: (index: number) => string;
  /** This row's `before` ends here instead, and is all it shows ("Today"). */
  lone?: { index: number; end: number };
  /** Rows: `index` runs from `min` to `max` (absent: without end, for looping and date columns). */
  min?: number;
  max?: number;
  /** Text of a row; a column loops by answering any integer. */
  text: (index: number) => string;
  /** A looping column's period: a new value comes by the shortest way round, to whichever row shows it. */
  loop?: number;
  /** Rows outside what can be picked read gray. */
  enabled?: (index: number) => boolean;
  align: "left" | "right" | "center";
  /** A row's own right edge inside the column, for numbers lined up across rows. */
  label: string;
  /** Spoken value. */
  valueText: (index: number) => string;
};

type Run =
  | { kind: "idle" }
  | { kind: "decay"; start: number; from: number; to: number; amp: number }
  | { kind: "ease"; start: number; from: number; to: number }
  | { kind: "spring"; start: number; from: number; to: number; v: number };

const SLOTS = { side: 6, band: 2 };
const { row: DATE_ROW, angleRadius: ANGLE, radius: R } = WHEEL;
const HALF_PI = Math.PI / 2;

/** A wheel's rows are written by hand each frame, so nothing about it costs a React render while it moves. */
class ColumnEngine {
  y = 0; // pt along the column: row i's center is at i * this.ROW.
  run: Run = { kind: "idle" };
  raf = 0;
  /** The row it last rested on. */
  rested: number | null = null;
  slots: { el: HTMLElement; side: boolean; shown: number; d: number }[] = [];
  sideSlots: ColumnEngine["slots"] = [];
  bandSlots: ColumnEngine["slots"] = [];
  constructor(
    public ROW: number,
    public col: () => WheelColumn,
    public onSettle: (index: number) => void,
    public onMove: () => void,
  ) {}
  bounds() {
    const { min, max } = this.col();
    return [min === undefined ? -Infinity : min * this.ROW, max === undefined ? Infinity : max * this.ROW] as const;
  }
  draw() {
    const col = this.col();
    window.__wheelTrace?.push([performance.now(), col.id, this.y]);
    const center = Math.round(this.y / this.ROW);
    // The band's rows around the middle; each side's outward from there.
    let side = 0;
    // (The rows above and those below are two clips of the same cylinder.)
    const count = SLOTS.side * 2 + 1;
    let band = 0;
    const sides = this.sideSlots;
    const bands = this.bandSlots;
    const put = (s: ColumnEngine["slots"][number], i: number) => {
      const ok = (col.min === undefined || i >= col.min) && (col.max === undefined || i <= col.max);
      const d = i * this.ROW - this.y;
      const t = d / ANGLE;
      if (!ok || Math.abs(t) >= HALF_PI) {
        if (s.d !== 1e9) {
          s.el.style.visibility = "hidden";
          s.d = 1e9;
        }
        return;
      }
      if (s.shown !== i) {
        const texts = s.el.children;
        texts[texts.length - 1].textContent = col.text(i);
        if (col.before) {
          const first = texts[0] as HTMLElement;
          first.textContent = col.before(i);
          if (col.lone) first.style.right = i === col.lone.index ? `${first.parentElement!.offsetWidth - col.lone.end}px` : first.dataset.right!;
        }
        s.el.toggleAttribute("data-off", col.enabled ? !col.enabled(i) : false);
        s.shown = i;
      }
      if (s.d !== d) {
        const sin = Math.sin(t);
        const cos = Math.cos(t);
        s.el.style.transform = `translate3d(0, ${(R * sin).toFixed(3)}px, ${(R * (cos - 1)).toFixed(3)}px) rotateX(${(-t).toFixed(5)}rad)`;
        if (s.d === 1e9 || Number.isNaN(s.d)) s.el.style.visibility = "visible";
        s.d = d;
      }
    };
    while (side < sides.length) {
      put(sides[side], center - SLOTS.side + (side % count));
      side++;
    }
    for (let i = center - 1; i <= center + 1; i++) if (bands[band]) put(bands[band++], i);
    this.onMove();
  }
  set(y: number) {
    this.y = y;
    this.draw();
  }
  private tick = () => {
    const now = performance.now();
    const run = this.run;
    if (run.kind === "idle") return;
    let done = false;
    if (run.kind === "decay") {
      const left = run.amp * Math.exp(-WHEEL.decay.rate * (now - run.start)) - WHEEL.decay.stop;
      if (left <= 0.04) {
        this.y = run.to;
        done = true;
      } else this.y = run.to - Math.sign(run.to - run.from) * left;
    } else if (run.kind === "ease") {
      const u = (now - run.start) / WHEEL.tap.duration;
      if (u >= 1) {
        this.y = run.to;
        done = true;
      } else this.y = run.from + (run.to - run.from) * easeInOut(u);
    } else {
      // Past an end, UIScrollView's bounce: critically damped.
      const t = (now - run.start) / 1000;
      if (t < 0) {
        this.raf = requestAnimationFrame(this.tick);
        return;
      }
      const w = WHEEL.bounce;
      const a = run.from - run.to;
      const b = run.v + w * a;
      const x = (a + b * t) * Math.exp(-w * t);
      if (Math.abs(x) < 0.05 && t > 0.05) {
        this.y = run.to;
        done = true;
      } else this.y = run.to + x;
    }
    this.draw();
    if (done) {
      this.run = { kind: "idle" };
      this.onSettle(Math.round(this.y / this.ROW));
      return;
    }
    this.raf = requestAnimationFrame(this.tick);
  };
  start(run: Run) {
    cancelAnimationFrame(this.raf);
    this.run = run;
    this.raf = requestAnimationFrame(this.tick);
  }
  stop() {
    cancelAnimationFrame(this.raf);
    this.run = { kind: "idle" };
  }
  /** A lift at `v` pt/s (down the column positive): the row it comes to rest on, and how. */
  release(v: number) {
    const [lo, hi] = this.bounds();
    if (this.y < lo || this.y > hi) {
      const to = this.y < lo ? lo : hi;
      this.start({ kind: "spring", start: performance.now(), from: this.y, to, v: 0 });
      return;
    }
    const speed = v / 1000;
    const projected = this.y + speed / WHEEL.decay.rate;
    // Thrown past an end: it runs on over the end and comes back.
    if (projected < lo || projected > hi) {
      this.start({ kind: "spring", start: performance.now(), from: this.y, to: projected < lo ? lo : hi, v: Math.max(-WHEEL.bounceSpeed, Math.min(WHEEL.bounceSpeed, v)) });
      return;
    }
    const to = Math.round(projected / this.ROW) * this.ROW;
    const dist = Math.abs(to - this.y);
    if (dist < 0.02) {
      this.y = to;
      this.draw();
      this.onSettle(Math.round(to / this.ROW));
      return;
    }
    this.start({ kind: "decay", start: performance.now(), from: this.y, to, amp: dist + WHEEL.decay.stop });
  }
  /** To a row, as UIScrollView's animated offset. */
  go(index: number, delay = WHEEL.tap.after) {
    this.start({ kind: "ease", start: performance.now() + delay, from: this.y, to: index * this.ROW });
  }
  rubbered(y: number) {
    const [lo, hi] = this.bounds();
    const past = y < lo ? lo - y : y > hi ? y - hi : 0;
    if (!past) return y;
    // A share of the finger's travel at first, less and less further on (a mouse has no end of screen): 190 pt past at 660 pt of finger.
    const pulled = WHEEL.rubberRange * (1 - 1 / (1 + (past * WHEEL.rubber) / WHEEL.rubberRange));
    return y < lo ? lo - pulled : hi + pulled;
  }
}

/** The wheel: `.datePickerStyle(.wheel)`'s columns and `.pickerStyle(.wheel)`'s. Follows a finger or a mouse on every frame; a scroll wheel moves it too (see `wheel` below). */
export function Wheel({ columns, values, onChange, onCommit, width, height = WHEEL.height, center = WHEEL.center, row: ROW = DATE_ROW, bandInset = WHEEL.bandInset, fontSize, disabled, style, "aria-label": ariaLabel }: {
  columns: WheelColumn[];
  /** Each column's row. */
  values: Record<string, number>;
  /** A column came to rest on a row (and the row it left: which way it went round matters to the hour). */
  onChange: (id: string, index: number, from: number) => void;
  /** While moving, what's under the band changed (hour rolling AM/PM, for one). */
  onCommit?: () => void;
  width: number;
  height?: number;
  center?: number;
  /** Row pitch: 32 in a date picker's, 30 in a Picker's. */
  row?: number;
  /** The band's inset from the picker's sides: none under a calendar's title. */
  bandInset?: number;
  /** One size above, in and below the band: a Picker's rows are hosted text, a date picker's (default) 21 and 23.5. */
  fontSize?: number;
  disabled?: boolean;
  style?: CSSProperties;
  "aria-label"?: string;
}) {
  const engines = useRef(new Map<string, ColumnEngine>());
  const latest = useRef({ columns, values, onChange, onCommit });
  useLayoutEffect(() => {
    latest.current = { columns, values, onChange, onCommit };
  });
  const root = useRef<HTMLDivElement>(null);
  const spinners = useRef(new Map<string, HTMLDivElement>());
  const engineOf = useCallback((id: string) => {
    let e = engines.current.get(id);
    if (!e) {
      e = new ColumnEngine(
        ROW,
        () => latest.current.columns.find((c) => c.id === id)!,
        (index) => {
          const c = latest.current.columns.find((x) => x.id === id)!;
          const el = spinners.current.get(id);
          if (el) {
            el.setAttribute("aria-valuetext", c.valueText(index));
            el.setAttribute("aria-valuenow", String(index));
          }
          const from = e!.rested ?? index;
          e!.rested = index;
          latest.current.onChange(id, index, from);
        },
        () => {},
      );
      engines.current.set(id, e);
    }
    return e;
  }, [ROW]);
  useLayoutEffect(() => {
    for (const c of columns) {
      const e = engineOf(c.id);
      const el = root.current?.querySelector<HTMLElement>(`[data-col="${c.id}"]`);
      if (el) {
        const sides = [...root.current!.querySelectorAll<HTMLElement>(`[data-col-rows="${c.id}"]`)];
        e.slots = sides.flatMap((s) => [...s.querySelectorAll<HTMLElement>("[data-slot]")].map((node) => ({ el: node, side: node.dataset.slot === "side", shown: NaN, d: NaN })));
        e.sideSlots = e.slots.filter((slot) => slot.side);
        e.bandSlots = e.slots.filter((slot) => !slot.side);
      }
      if (e.run.kind === "idle" && e.rested === null) {
        e.y = values[c.id] * ROW;
        e.rested = values[c.id];
      }
      e.draw();
    }
    const live = engines.current;
    return () => {
      for (const e of live.values()) e.stop();
    };
    // Rows redraw whenever text or range changes.
  }, [columns, engineOf]); // eslint-disable-line react-hooks/exhaustive-deps
  // A new value from outside: to that row, as an animated change would (a value this wheel just reported already lies there).
  useEffect(() => {
    for (const c of columns) {
      const e = engineOf(c.id);
      const to = nearestRow(c, values[c.id], e.y / ROW) * ROW;
      if (e.run.kind === "idle" && Math.abs(e.y - to) > 0.01) {
        e.rested = to / ROW;
        e.start({ kind: "ease", start: performance.now(), from: e.y, to });
      }
    }
  }, [values, columns, engineOf, ROW]);

  const down = (event: React.PointerEvent) => {
    if (disabled) return;
    const bounds = root.current!.getBoundingClientRect();
    const scale = bounds.width / root.current!.offsetWidth || 1;
    const px = (event.clientX - bounds.left) / scale;
    const col = columnAt(columns, px);
    if (!col) return;
    const e = engineOf(col.id);
    const wasMoving = e.run.kind !== "idle";
    e.stop();
    const startY = event.clientY;
    const fromY = e.y;
    // Event times, not when the handler ran: a busy main thread would read as speed.
    const samples: [number, number][] = [[event.timeStamp, startY]];
    let moving = false;
    let origin = startY;
    const pointerId = event.pointerId;
    const move = (m: PointerEvent) => {
      if (m.pointerId !== pointerId) return;
      const finger = m.clientY;
      samples.push([m.timeStamp, finger]);
      if (samples.length > 24) samples.shift();
      if (!moving) {
        if (Math.abs(finger - startY) < WHEEL.gate) return;
        moving = true;
        origin = startY + Math.sign(finger - startY) * WHEEL.gate;
      }
      e.set(e.rubbered(fromY - (finger - origin) / scale));
    };
    const up = (m: PointerEvent) => {
      if (m.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (!moving) {
        // A tap: the row it landed on comes to the band (a touch on a moving wheel only stops it).
        if (wasMoving) return e.release(0);
        if (m.type === "pointercancel") return e.release(0);
        const dy = (startY - bounds.top) / scale - center;
        const bandHalf = (ROW + 2) / 2;
        if (Math.abs(dy) <= bandHalf) return;
        const along = ANGLE * Math.asin(Math.max(-1, Math.min(1, dy / R)));
        const index = Math.round((e.y + along) / ROW);
        const [lo, hi] = e.bounds();
        e.go(Math.max(lo / ROW, Math.min(hi / ROW, index)));
        return;
      }
      const now = m.timeStamp;
      const recent = samples.filter((s) => now - s[0] < 150);
      let v = 0;
      if (recent.length > 1) {
        const [t0, y0] = recent[0];
        const [t1, y1] = recent[recent.length - 1];
        // Nothing for a while before the lift: no fling.
        if (now - t1 < 60 && t1 > t0) v = (-(y1 - y0) / (t1 - t0)) * 1000 * WHEEL.liftScale;
      }
      e.release(v / scale);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  // A trackpad's or mouse wheel's scroll: a notch (a whole-line or big step) is one row, as a press of an arrow key; a trackpad's small steps follow 1:1, and rest on the nearest row 120 ms after they stop.
  const wheelState = useRef<{ timer: number; id: string } | null>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const wheel = (event: WheelEvent) => {
      if (disabled) return;
      event.preventDefault();
      const bounds = el.getBoundingClientRect();
      const col = columnAt(latest.current.columns, (event.clientX - bounds.left) / (bounds.width / el.offsetWidth || 1));
      if (!col) return;
      const e = engineOf(col.id);
      const notch = event.deltaMode !== 0 || (Math.abs(event.deltaY) >= 100 && Number.isInteger(event.deltaY));
      if (notch) {
        const target = e.run.kind === "ease" ? e.run.to : Math.round(e.y / ROW) * ROW;
        const [lo, hi] = e.bounds();
        const to = Math.max(lo, Math.min(hi, target + Math.sign(event.deltaY) * ROW));
        if (to !== e.y) e.start({ kind: "ease", start: performance.now(), from: e.y, to });
        return;
      }
      e.stop();
      e.set(e.rubbered(e.y + event.deltaY));
      if (wheelState.current) clearTimeout(wheelState.current.timer);
      wheelState.current = { id: col.id, timer: window.setTimeout(() => e.release(0), 120) };
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [disabled, engineOf, ROW]);

  const key = (c: WheelColumn) => (event: KeyboardEvent) => {
    if (disabled) return;
    const steps: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 };
    const e = engineOf(c.id);
    const now = e.run.kind === "ease" ? e.run.to / ROW : Math.round(e.y / ROW);
    let to: number | null = null;
    if (event.key in steps) to = now + steps[event.key];
    if (event.key === "Home" && c.min !== undefined) to = c.min;
    if (event.key === "End" && c.max !== undefined) to = c.max;
    if (to === null) return;
    event.preventDefault();
    const [lo, hi] = e.bounds();
    e.go(Math.max(lo / ROW, Math.min(hi / ROW, to)), 0);
  };

  const windowOf = (top: number, h: number, inBand: boolean) => (
    <div className="wheel-clip" data-band={inBand || undefined} style={{ top, height: h, perspectiveOrigin: `${width / 2}px ${center - top}px` }}>
      {columns.map((c) => (
        <div key={c.id} className="wheel-col" data-col-rows={c.id} style={{ left: 0, width, top: center - top - ROW / 2, height: ROW }}>
          {Array.from({ length: inBand ? 3 : SLOTS.side * 2 + 1 }, (_, i) => {
            const k = inBand ? 1 : 0;
            return (
              <div key={i} className="wheel-row" data-slot={inBand ? "band" : "side"} style={{ visibility: "hidden", lineHeight: `${ROW}px`, fontSize }}>
                {c.before ? <span className="wheel-before" data-right={`${width - c.x[k] + 5}px`} style={{ right: width - c.x[k] + 5 }} /> : null}
                <span className="wheel-text" style={{ left: c.x[k], width: c.width[k], textAlign: c.align }} />
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
  const band = ROW + 2;
  const clipTop = center - band / 2 + 0.167;
  return (
    <div ref={root} className="wheel" data-disabled={disabled || undefined} style={{ width, height, ...style }} role="group" aria-label={ariaLabel} onPointerDown={down}>
      <div className="wheel-band" style={{ left: bandInset, right: bandInset, top: clipTop, height: band, borderRadius: band / 2 }} />
      <div className="wheel-fade" data-edge="ends">
        {windowOf(0, clipTop, false)}
        {windowOf(clipTop + band, height - clipTop - band, false)}
      </div>
      {windowOf(clipTop, band, true)}
      {columns.map((c) => (
        <div
          key={c.id}
          ref={(el) => {
            if (el) spinners.current.set(c.id, el);
            else spinners.current.delete(c.id);
          }}
          data-col={c.id}
          className="wheel-spin"
          role="spinbutton"
          tabIndex={disabled ? -1 : 0}
          aria-label={c.label}
          aria-disabled={disabled || undefined}
          aria-valuemin={c.min}
          aria-valuemax={c.max}
          aria-valuenow={values[c.id]}
          aria-valuetext={c.valueText(values[c.id])}
          style={{ left: c.x[1], width: c.width[1], top: clipTop, height: band }}
          onKeyDown={key(c)}
        />
      ))}
    </div>
  );
}

const nearestRow = (c: WheelColumn, value: number, at: number) => (c.loop ? value + Math.round((at - value) / c.loop) * c.loop : value);

function columnAt(columns: WheelColumn[], x: number) {
  // The nearest column: rows take touches between columns too.
  let best: WheelColumn | undefined;
  let far = Infinity;
  for (const c of columns) {
    const d = x < c.x[1] ? c.x[1] - x : x > c.x[1] + c.width[1] ? x - c.x[1] - c.width[1] : 0;
    if (d < far) {
      far = d;
      best = c;
    }
  }
  return best;
}
