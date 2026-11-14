"use client";

import { type AriaAttributes, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useReducedMotion } from "../internal/media";
import { useGlassSettings, useIdiom } from "../internal/settings";
import { now } from "../internal/testing";
import { easeInOut, WHEEL } from "./metrics";

export type WheelColumn = {
  id: string;
  /** Left of the column's rows in the picker and their width: [above and below the band, in it]. */
  x: [number, number];
  width: [number, number];
  /** Text right-aligned up to 5 pt before the box (a date row's weekday). */
  before?: (index: number) => string;
  /** This row's `before` ends here instead, and is all it shows ("Today"). */
  lone?: { index: number; end: number };
  /** Rows run from `min` to `max`; without them the column has no end. */
  min?: number;
  max?: number;
  text: (index: number) => string;
  /** A looping column's period: a new value comes the shortest way round. */
  loop?: number;
  /** Rows outside what can be picked read gray. */
  enabled?: (index: number) => boolean;
  align: "left" | "right" | "center";
  label: string;
  valueText: (index: number) => string;
};

type Run =
  | { kind: "idle" }
  | { kind: "decay"; start: number; from: number; to: number; amp: number }
  | { kind: "ease"; start: number; from: number; to: number }
  | { kind: "spring"; start: number; from: number; to: number; v: number };

const SLOTS = { side: 6, band: 2 };
const { angleRadius: ANGLE, radius: R } = WHEEL;
const HALF_PI = Math.PI / 2;

const noSubscription = () => () => {};
/** False on the server and while hydrating: columns laid out by measured text wait for the client. */
export const useClient = () => useSyncExternalStore(noSubscription, () => true, () => false);

const subscribeFonts = (changed: () => void) => {
  const fonts = typeof document !== "undefined" ? document.fonts : undefined;
  fonts?.addEventListener?.("loadingdone", changed);
  return () => fonts?.removeEventListener?.("loadingdone", changed);
};
const fontsVersion = () => (typeof document !== "undefined" && document.fonts ? document.fonts.status + [...document.fonts].filter((f) => f.status === "loaded").length : "");
/** Changes when a web font finishes loading, so text measured before it is measured again. */
export const useFontsVersion = () => useSyncExternalStore(subscribeFonts, fontsVersion, () => "");

/** A column's rows are written by hand each frame: nothing costs a React render while it moves. */
class ColumnEngine {
  y = 0;
  run: Run = { kind: "idle" };
  raf = 0;
  rested: number | null = null;
  slots: { el: HTMLElement; side: boolean; shown: number; d: number }[] = [];
  constructor(
    public ROW: number,
    public col: () => WheelColumn | undefined,
    public onSettle: (index: number) => void,
    public still: () => boolean,
  ) {}
  bounds() {
    const c = this.col();
    return [c?.min === undefined ? -Infinity : c.min * this.ROW, c?.max === undefined ? Infinity : c.max * this.ROW] as const;
  }
  draw() {
    const col = this.col();
    if (!col) return;
    const center = Math.round(this.y / this.ROW);
    const sideRows: number[] = [];
    for (let i = center - SLOTS.side; i <= center + SLOTS.side; i++) sideRows.push(i);
    const sides = this.slots.filter((s) => s.side);
    const bands = this.slots.filter((s) => !s.side);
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
    sides.forEach((s, k) => put(s, sideRows[k % sideRows.length]));
    let band = 0;
    for (let i = center - 1; i <= center + 1; i++) if (bands[band]) put(bands[band++], i);
  }
  set(y: number) {
    this.y = y;
    this.draw();
  }
  private settle() {
    this.run = { kind: "idle" };
    this.onSettle(Math.round(this.y / this.ROW));
  }
  private tick = () => {
    const t = now();
    const run = this.run;
    if (run.kind === "idle") return;
    let done = false;
    if (run.kind === "decay") {
      const left = run.amp * Math.exp(-WHEEL.decay.rate * (t - run.start)) - WHEEL.decay.stop;
      if (left <= 0.04) {
        this.y = run.to;
        done = true;
      } else this.y = run.to - Math.sign(run.to - run.from) * left;
    } else if (run.kind === "ease") {
      const u = (t - run.start) / WHEEL.tap.duration;
      if (u >= 1) {
        this.y = run.to;
        done = true;
      } else this.y = run.from + (run.to - run.from) * easeInOut(u);
    } else {
      const s = (t - run.start) / 1000;
      if (s < 0) {
        this.raf = requestAnimationFrame(this.tick);
        return;
      }
      const w = WHEEL.bounce;
      const a = run.from - run.to;
      const b = run.v + w * a;
      const x = (a + b * s) * Math.exp(-w * s);
      if (Math.abs(x) < 0.05 && s > 0.05) {
        this.y = run.to;
        done = true;
      } else this.y = run.to + x;
    }
    this.draw();
    if (done) return this.settle();
    this.raf = requestAnimationFrame(this.tick);
  };
  start(run: Exclude<Run, { kind: "idle" }>) {
    cancelAnimationFrame(this.raf);
    if (this.still()) {
      this.y = run.to;
      this.draw();
      return this.settle();
    }
    this.run = run;
    this.raf = requestAnimationFrame(this.tick);
  }
  stop() {
    cancelAnimationFrame(this.raf);
    this.run = { kind: "idle" };
  }
  /** A lift at `v` pt/s (down the column positive). */
  release(v: number) {
    const [lo, hi] = this.bounds();
    if (this.y < lo || this.y > hi) {
      this.start({ kind: "spring", start: now(), from: this.y, to: this.y < lo ? lo : hi, v: 0 });
      return;
    }
    if (this.still()) v = 0;
    const projected = this.y + v / 1000 / WHEEL.decay.rate;
    if (projected < lo || projected > hi) {
      this.start({ kind: "spring", start: now(), from: this.y, to: projected < lo ? lo : hi, v: Math.max(-WHEEL.bounceSpeed, Math.min(WHEEL.bounceSpeed, v)) });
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
    this.start({ kind: "decay", start: now(), from: this.y, to, amp: dist + WHEEL.decay.stop });
  }
  go(index: number, delay: number = WHEEL.tap.after) {
    this.start({ kind: "ease", start: now() + delay, from: this.y, to: index * this.ROW });
  }
  rubbered(y: number) {
    const [lo, hi] = this.bounds();
    const past = y < lo ? lo - y : y > hi ? y - hi : 0;
    if (!past) return y;
    const pulled = WHEEL.rubberRange * (1 - 1 / (1 + (past * WHEEL.rubber) / WHEEL.rubberRange));
    return y < lo ? lo - pulled : hi + pulled;
  }
}

const nearestRow = (c: WheelColumn, value: number, at: number) => (c.loop ? value + Math.round((at - value) / c.loop) * c.loop : value);

function columnAt(columns: WheelColumn[], x: number) {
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

export type WheelProps = {
  columns: WheelColumn[];
  values: Record<string, number>;
  /** A column came to rest on a row (and the row it left: which way it went round matters to the hour). */
  onChange: (id: string, index: number, from: number) => void;
  width: number;
  height?: number;
  center?: number;
  /** Row pitch: 32 in a date picker's, 30 in a Picker's. */
  row?: number;
  bandInset?: number;
  /** One size above, in and below the band (a Picker's 17); default 21 and 23.5. */
  fontSize?: number;
  disabled?: boolean;
  style?: CSSProperties;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  id?: string;
};

/** The columns of a wheel: a finger or mouse 1:1 past a gate, a fling, a tap on a row, a scroll wheel, arrow keys. */
export function Wheel({ columns, values, onChange, width, height = WHEEL.height, center = WHEEL.center, row: ROW = WHEEL.row, bandInset = WHEEL.bandInset, fontSize, disabled, style, className, id, "aria-label": ariaLabel, "aria-labelledby": labelledBy }: WheelProps) {
  const still = useReducedMotion();
  const engines = useRef(new Map<string, ColumnEngine>());
  const latest = useRef({ columns, values, onChange, still });
  useLayoutEffect(() => {
    latest.current = { columns, values, onChange, still };
  });
  const root = useRef<HTMLDivElement>(null);
  const spinners = useRef(new Map<string, HTMLDivElement>());
  const engineOf = useCallback(
    (key: string) => {
      let e = engines.current.get(key);
      if (!e) {
        const engine = new ColumnEngine(
          ROW,
          () => latest.current.columns.find((c) => c.id === key),
          (index) => {
            const c = latest.current.columns.find((x) => x.id === key);
            const el = spinners.current.get(key);
            if (el && c) {
              el.setAttribute("aria-valuetext", c.valueText(index));
              el.setAttribute("aria-valuenow", String(index));
            }
            const from = engine.rested ?? index;
            engine.rested = index;
            latest.current.onChange(key, index, from);
          },
          () => latest.current.still,
        );
        engines.current.set(key, engine);
        e = engine;
      }
      return e;
    },
    [ROW],
  );
  useLayoutEffect(() => {
    for (const c of columns) {
      const e = engineOf(c.id);
      const host = root.current;
      if (host) e.slots = [...host.querySelectorAll<HTMLElement>(`[data-col-rows="${c.id}"] [data-slot]`)].map((node) => ({ el: node, side: node.dataset.slot === "side", shown: NaN, d: NaN }));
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
  }, [columns, engineOf]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    for (const c of columns) {
      const e = engineOf(c.id);
      const to = nearestRow(c, values[c.id], e.y / ROW) * ROW;
      if (e.run.kind === "idle" && Math.abs(e.y - to) > 0.01) {
        e.rested = to / ROW;
        e.start({ kind: "ease", start: now(), from: e.y, to });
      }
    }
  }, [values, columns, engineOf, ROW]);

  const down = (event: ReactPointerEvent) => {
    if (disabled || event.button > 0) return;
    const host = root.current!;
    const bounds = host.getBoundingClientRect();
    const scale = bounds.width / host.offsetWidth || 1;
    const col = columnAt(columns, (event.clientX - bounds.left) / scale);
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
        if (wasMoving || m.type === "pointercancel") return e.release(0);
        const dy = (startY - bounds.top) / scale - center;
        if (Math.abs(dy) <= (ROW + 2) / 2) return;
        const along = ANGLE * Math.asin(Math.max(-1, Math.min(1, dy / R)));
        const index = Math.round((e.y + along) / ROW);
        const [lo, hi] = e.bounds();
        e.go(Math.max(lo / ROW, Math.min(hi / ROW, index)));
        return;
      }
      const at = m.timeStamp;
      const recent = samples.filter((s) => at - s[0] < 150);
      let v = 0;
      if (recent.length > 1) {
        const [t0, y0] = recent[0];
        const [t1, y1] = recent[recent.length - 1];
        if (at - t1 < 60 && t1 > t0) v = (-(y1 - y0) / (t1 - t0)) * 1000 * WHEEL.liftScale;
      }
      e.release(v / scale);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  // A notched mouse wheel moves a row per notch, as an arrow key; a trackpad's small steps follow 1:1 and rest after they stop.
  const wheelTimer = useRef(0);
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
        if (to !== e.y) e.start({ kind: "ease", start: now(), from: e.y, to });
        return;
      }
      e.stop();
      e.set(e.rubbered(e.y + event.deltaY));
      clearTimeout(wheelTimer.current);
      wheelTimer.current = window.setTimeout(() => e.release(0), WHEEL.trackpadRest);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", wheel);
      clearTimeout(wheelTimer.current);
    };
  }, [disabled, engineOf, ROW]);

  const key = (c: WheelColumn) => (event: KeyboardEvent) => {
    if (disabled) return;
    const steps: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 };
    const e = engineOf(c.id);
    const at = e.run.kind === "ease" ? e.run.to / ROW : Math.round(e.y / ROW);
    let to: number | null = null;
    if (event.key in steps) to = at + steps[event.key];
    if (event.key === "Home" && c.min !== undefined) to = c.min;
    if (event.key === "End" && c.max !== undefined) to = c.max;
    if (to === null) return;
    event.preventDefault();
    const [lo, hi] = e.bounds();
    e.go(Math.max(lo / ROW, Math.min(hi / ROW, to)), 0);
  };

  const windowOf = (top: number, h: number, inBand: boolean) => (
    <div className="glass-wheel-clip" data-band={inBand || undefined} style={{ top, height: h, perspectiveOrigin: `${width / 2}px ${center - top}px` }}>
      {columns.map((c) => (
        <div key={c.id} className="glass-wheel-col" data-col-rows={c.id} style={{ left: 0, width, top: center - top - ROW / 2, height: ROW }}>
          {Array.from({ length: inBand ? SLOTS.band + 1 : SLOTS.side * 2 + 1 }, (_, i) => {
            const k = inBand ? 1 : 0;
            return (
              <div key={i} className="glass-wheel-row" data-slot={inBand ? "band" : "side"} style={{ visibility: "hidden", lineHeight: `${ROW}px`, fontSize }}>
                {c.before ? <span className="glass-wheel-before" data-right={`${width - c.x[k] + 5}px`} style={{ right: width - c.x[k] + 5 }} /> : null}
                <span className="glass-wheel-text" style={{ left: c.x[k], width: c.width[k], textAlign: c.align }} />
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
    <div ref={root} id={id} className={className ? `glass-wheel ${className}` : "glass-wheel"} data-disabled={disabled || undefined} style={{ width, height, ...style }} role="group" aria-label={ariaLabel} aria-labelledby={labelledBy} aria-disabled={disabled || undefined} onPointerDown={down}>
      <div className="glass-wheel-band" style={{ left: bandInset, right: bandInset, top: clipTop, height: band, borderRadius: band / 2 }} />
      <div className="glass-wheel-fade">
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
          className="glass-wheel-spin"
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

export type WheelPickerOption<T extends string = string> = { value: T; label: string };

export type WheelPickerProps<T extends string = string> = AriaAttributes & {
  options: WheelPickerOption<T>[];
  value?: T;
  defaultValue?: T;
  /** Once the wheel comes to rest on another option. */
  onValueChange?: (value: T) => void;
  /** Default: a phone's row (330), an iPad's 320. */
  width?: number;
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
  style?: CSSProperties;
};

/** SwiftUI's `Picker` with `.pickerStyle(.wheel)`: one column of options on a cylinder. */
export function WheelPicker<T extends string = string>({ options, value, defaultValue, onValueChange, width, disabled = false, name, id, className, style, ...aria }: WheelPickerProps<T>) {
  const { scheme } = useGlassSettings();
  const idiom = useIdiom();
  const w = width ?? (idiom === "phone" ? 330 : 320);
  const [own, setOwn] = useState<T | undefined>(defaultValue ?? options[0]?.value);
  const current = value ?? own;
  const index = Math.max(0, options.findIndex((o) => o.value === current));
  const label = aria["aria-label"] ?? "";
  const columns = useMemo<WheelColumn[]>(() => [{ id: "option", x: [9, 9], width: [w - 18, w - 18], align: "center", min: 0, max: options.length - 1, label, text: (i) => options[i]?.label ?? "", valueText: (i) => options[i]?.label ?? "" }], [options, label, w]);
  const values = useMemo(() => ({ option: index }), [index]);
  return (
    <div className="glass-picker" data-scheme={scheme} style={{ width: w }}>
      <Wheel
        id={id}
        className={className}
        style={style}
        aria-label={aria["aria-label"]}
        aria-labelledby={aria["aria-labelledby"]}
        width={w}
        row={30}
        fontSize={17}
        columns={columns}
        values={values}
        disabled={disabled}
        onChange={(_, i) => {
          const next = options[i];
          if (!next || next.value === current) return;
          setOwn(next.value);
          onValueChange?.(next.value);
        }}
      />
      {name ? <input type="hidden" name={name} value={current ?? ""} disabled={disabled} /> : null}
    </div>
  );
}
