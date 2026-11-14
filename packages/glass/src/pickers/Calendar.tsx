"use client";

import { type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "../internal/media";
import { now } from "../internal/testing";
import { addMonths, dayNumber, daysIn, firstWeekday, fromDayNumber, numeral, sameDay, spokenDay, titleOf, weekdayNames } from "./date";
import { Icon } from "./icons";
import { CALENDAR, easeInOut } from "./metrics";
import { Wheel } from "./Wheel";
import { monthYearColumns } from "./wheels";

type Month = readonly [number, number];
const key = ([y, m]: Month) => y * 12 + m;

export type CalendarLayout = keyof typeof CALENDAR.grid;
type Grid = (typeof CALENDAR.grid)["inline"];

function MonthPage({ month, grid, locale, today, selected, enabled, focusDay, onPick, offset }: { month: Month; grid: Grid; locale: string; today: Date; selected: Date; enabled: (d: Date) => boolean; focusDay: number; onPick: (d: Date) => void; offset: number }) {
  const [y, m] = month;
  const first = (new Date(y, m, 1).getDay() - firstWeekday(locale) + 7) % 7;
  const count = daysIn(y, m);
  const rows = Math.ceil((first + count) / 7);
  const rowPitch = rows === 6 ? grid.sixRow : grid.row;
  const current = offset === 0;
  const day = (i: number) => {
    const d = new Date(y, m, i + 1);
    const slot = first + i;
    const on = enabled(d);
    const sel = sameDay(d, selected);
    const isToday = sameDay(d, today);
    const n = dayNumber(d);
    return (
      <button
        key={i}
        type="button"
        className="glass-cal-day"
        role="gridcell"
        data-today={isToday || undefined}
        data-selected={sel || undefined}
        data-off={!on || undefined}
        disabled={!on}
        tabIndex={current && focusDay === n ? 0 : -1}
        aria-label={spokenDay(locale, d)}
        aria-selected={sel}
        aria-current={isToday ? "date" : undefined}
        data-day={n}
        style={{ left: grid.left + (slot % 7) * grid.column, top: grid.circleTop + Math.floor(slot / 7) * rowPitch - (grid.column - grid.circle) / 2, width: grid.column, height: grid.column, "--glass-cal-circle": `${grid.circle}px`, "--glass-cal-inset": `${(grid.column - grid.circle) / 2}px` } as CSSProperties}
        onClick={() => onPick(d)}
      >
        <span>{numeral(locale, i + 1)}</span>
      </button>
    );
  };
  return (
    <div className="glass-cal-page" style={{ transform: `translate3d(${offset}px,0,0)`, width: grid.width }} aria-hidden={!current || undefined} inert={!current || undefined}>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} role="row" className="glass-cal-week">
          {Array.from({ length: 7 }, (_, k) => r * 7 + k - first)
            .filter((i) => i >= 0 && i < count)
            .map(day)}
        </div>
      ))}
    </div>
  );
}

/** The month, swiped or stepped by its arrows; its title opens month and year wheels. */
export function Calendar({ selection, onChange, today, locale, layout: which = "inline", min, max, tinted, wheelBox, labelledBy, style }: {
  selection: Date;
  onChange: (d: Date) => void;
  today: Date;
  locale: string;
  layout?: CalendarLayout;
  min?: Date;
  max?: Date;
  tinted?: boolean;
  wheelBox?: { x: number; y: number; width: number };
  labelledBy?: string;
  style?: CSSProperties;
}) {
  const still = useReducedMotion();
  const [month, setMonth] = useState<Month>([selection.getFullYear(), selection.getMonth()]);
  const [morph, setMorph] = useState(false);
  // The title has the month it's going to as soon as it sets off.
  const [going, setGoing] = useState(0);
  const shown = addMonths(month[0], month[1], going);
  const layout = CALENDAR.grid[which];
  const { width } = layout;
  const track = useRef<HTMLDivElement>(null);
  const firstDay = firstWeekday(locale);
  const names = weekdayNames(locale);
  const enabled = useCallback(
    (d: Date) => {
      const n = dayNumber(d);
      return !(min && n < dayNumber(min)) && !(max && n > dayNumber(max));
    },
    [min, max],
  );
  const canGo = (to: Month) => {
    const last = new Date(to[0], to[1] + 1, 0);
    const start = new Date(to[0], to[1], 1);
    return !(min && dayNumber(last) < dayNumber(min)) && !(max && dayNumber(start) > dayNumber(max));
  };
  const prev = addMonths(month[0], month[1], -1);
  const next = addMonths(month[0], month[1], 1);
  const offset = useRef(0);
  const raf = useRef(0);
  const write = (x: number) => {
    offset.current = x;
    if (track.current) track.current.style.transform = `translate3d(${-x}px,0,0)`;
  };
  useLayoutEffect(() => {
    write(0);
  }, [month]);
  const land = (dir: number) => {
    setGoing(0);
    if (dir) setMonth((m) => addMonths(m[0], m[1], dir));
    else write(0);
  };
  /** An arrow: an animated offset. */
  const step = (dir: number) => {
    if (!canGo(dir > 0 ? next : prev)) return;
    cancelAnimationFrame(raf.current);
    if (still) return land(dir);
    setGoing(dir);
    const from = offset.current;
    const start = now() + CALENDAR.page.arrow.after;
    const tick = () => {
      const u = (now() - start) / CALENDAR.page.arrow.duration;
      if (u >= 1) return land(dir);
      write(from + (dir * width - from) * easeInOut(u));
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  /** After a swipe: critically damped from where it was, moving as it was. */
  const settle = (dir: number, v: number) => {
    cancelAnimationFrame(raf.current);
    if (still) return land(dir);
    setGoing(dir);
    const to = dir * width;
    const from = offset.current;
    const w = CALENDAR.page.omega;
    const a = from - to;
    // On past the page by no more than `past`; already past it and going on, the drag's limit held it: no speed to keep.
    const room = w * Math.abs(a) + CALENDAR.page.past * Math.E * w;
    v = v * a < 0 ? Math.sign(v) * Math.min(Math.abs(v), room) : a && dir ? 0 : v;
    const b = v + w * a;
    const start = now() + CALENDAR.page.after;
    const tick = () => {
      const t = (now() - start) / 1000;
      if (t < 0) {
        write(from + v * (t + CALENDAR.page.after / 1000));
        raf.current = requestAnimationFrame(tick);
        return;
      }
      const x = (a + b * t) * Math.exp(-w * t);
      if (Math.abs(x) < 0.1 && t > 0.05) return land(dir);
      write(to + x);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const swiping = useRef(false);
  const down = (event: ReactPointerEvent) => {
    if (morph || event.button > 0) return;
    const x0 = event.clientX;
    const y0 = event.clientY;
    const from = offset.current;
    const id = event.pointerId;
    let state: "idle" | "drag" | "no" = "idle";
    const samples: [number, number][] = [[event.timeStamp, x0]];
    const host = track.current!.parentElement!;
    const scale = host.getBoundingClientRect().width / host.offsetWidth || 1;
    let origin = x0;
    const limit = (x: number) => {
      const edge = x > 0 ? canGo(next) : canGo(prev);
      return edge ? Math.max(-width - CALENDAR.page.past, Math.min(width + CALENDAR.page.past, x)) : x / 3;
    };
    const move = (m: PointerEvent) => {
      if (m.pointerId !== id) return;
      samples.push([m.timeStamp, m.clientX]);
      if (samples.length > 12) samples.shift();
      if (state === "idle") {
        const dx = m.clientX - x0;
        const dy = m.clientY - y0;
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) state = "no";
        else if (Math.abs(dx) >= CALENDAR.gate) {
          state = "drag";
          origin = x0 + Math.sign(dx) * CALENDAR.gate;
          cancelAnimationFrame(raf.current);
          swiping.current = true;
        }
      }
      if (state === "drag") write(limit(from - (m.clientX - origin) / scale));
    };
    const up = (m: PointerEvent) => {
      if (m.pointerId !== id) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (state !== "drag") return;
      // A swipe never also taps a day: the click comes after this.
      requestAnimationFrame(() => {
        swiping.current = false;
      });
      const at = m.timeStamp;
      const recent = samples.filter((s) => at - s[0] < 100);
      let v = 0;
      if (recent.length > 2 && at - recent[recent.length - 1][0] < 60) {
        const mt = recent.reduce((a, s) => a + s[0], 0) / recent.length;
        const mx = recent.reduce((a, s) => a + s[1], 0) / recent.length;
        const den = recent.reduce((a, s) => a + (s[0] - mt) ** 2, 0) || 1;
        v = (-recent.reduce((a, s) => a + (s[0] - mt) * (s[1] - mx), 0) / den) * 1000;
      }
      v /= scale;
      const x = offset.current;
      let dir = Math.abs(v) > CALENDAR.page.flick ? Math.sign(v) : Math.abs(x) > width / 2 ? Math.sign(x) : 0;
      if (dir > 0 && !canGo(next)) dir = 0;
      if (dir < 0 && !canGo(prev)) dir = 0;
      settle(dir, v);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  // Arrow keys start at the selected day, until they move (and again when the selection changes).
  const selectedDay = dayNumber(selection);
  const [roving, setRoving] = useState<{ from: number; day: number } | null>(null);
  const focusDay = roving?.from === selectedDay ? roving.day : selectedDay;
  const focusInMonth = (() => {
    const d = fromDayNumber(focusDay);
    return d.getFullYear() === month[0] && d.getMonth() === month[1] ? focusDay : dayNumber(new Date(month[0], month[1], 1));
  })();
  const grid = useRef<HTMLDivElement>(null);
  const keyDown = (event: KeyboardEvent) => {
    const by: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const here = fromDayNumber(focusInMonth);
    let to: Date | null = null;
    if (event.key in by) to = fromDayNumber(focusInMonth + by[event.key]);
    else if (event.key === "PageUp" || event.key === "PageDown") {
      const [y, m] = addMonths(here.getFullYear(), here.getMonth(), event.key === "PageUp" ? -1 : 1);
      to = new Date(y, m, Math.min(here.getDate(), daysIn(y, m)));
    } else if (event.key === "Home" || event.key === "End") {
      const k = (here.getDay() - firstDay + 7) % 7;
      to = fromDayNumber(focusInMonth + (event.key === "Home" ? -k : 6 - k));
    }
    if (!to) return;
    event.preventDefault();
    if (!enabled(to)) return;
    const n = dayNumber(to);
    setRoving({ from: selectedDay, day: n });
    const target = [to.getFullYear(), to.getMonth()] as const;
    if (key(target) > key(month)) step(1);
    else if (key(target) < key(month)) step(-1);
    const focus = () => grid.current?.querySelector<HTMLElement>(`[data-day="${n}"]`)?.focus({ preventScroll: true });
    requestAnimationFrame(focus);
    if (key(target) !== key(month)) window.setTimeout(focus, still ? 0 : CALENDAR.page.arrow.after + CALENDAR.page.arrow.duration + 40);
  };
  const pick = (d: Date) => {
    if (swiping.current) return;
    onChange(new Date(d.getFullYear(), d.getMonth(), d.getDate(), selection.getHours(), selection.getMinutes(), selection.getSeconds()));
  };
  const box = wheelBox ?? { x: 8, y: 80.5, width: width - 16 };
  const wheelColumns = useMemo(() => monthYearColumns(locale, box.width), [locale, box.width]);
  const wheelValues = useMemo(() => ({ month: month[0] * 12 + month[1], year: month[0] }), [month]);
  const title = titleOf(locale, shown[0], shown[1]);
  return (
    <div className="glass-cal" style={{ width, height: layout.height, ...style }} data-morph={morph || undefined} data-tinted={tinted || undefined}>
      <div className="glass-cal-header" style={{ top: CALENDAR.headerTop, height: CALENDAR.headerHeight }}>
        <button type="button" className="glass-cal-title" style={{ left: layout.title }} aria-expanded={morph} aria-label={`${title}, ${morph ? "hide" : "show"} month and year`} onClick={() => setMorph((v) => !v)}>
          <span className="glass-cal-title__text" aria-live="polite">
            {title}
          </span>
          <Icon name="chevronRight" className="glass-cal-title__chevron" size={20} strokeWidth={2.4} />
        </button>
        <button type="button" className="glass-cal-arrow" style={{ right: layout.prev }} aria-label="Previous month" disabled={!canGo(prev) || morph} onClick={() => step(-1)}>
          <Icon name="chevronLeft" size={31} strokeWidth={1.9} />
        </button>
        <button type="button" className="glass-cal-arrow" style={{ right: layout.next }} aria-label="Next month" disabled={!canGo(next) || morph} onClick={() => step(1)}>
          <Icon name="chevronRight" size={31} strokeWidth={1.9} />
        </button>
      </div>
      <div className="glass-cal-body" aria-hidden={morph || undefined}>
        <div className="glass-cal-weekdays" style={{ top: CALENDAR.weekdayTop, height: CALENDAR.weekdayHeight }} aria-hidden="true">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} style={{ width: layout.column, left: layout.left + i * layout.column }}>
              {names[(firstDay + i) % 7]}
            </span>
          ))}
        </div>
        <div ref={grid} className="glass-cal-grid" role="grid" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : title} style={{ top: CALENDAR.gridTop, height: layout.height - CALENDAR.gridTop - 8, width }} onPointerDown={down} onKeyDown={keyDown}>
          <div ref={track} className="glass-cal-track">
            {[prev, month, next].map((m, i) => (
              <MonthPage key={key(m)} month={m} grid={layout} locale={locale} today={today} selected={selection} enabled={enabled} focusDay={focusInMonth} onPick={pick} offset={(i - 1) * width} />
            ))}
          </div>
        </div>
      </div>
      <div className="glass-cal-wheels" aria-hidden={!morph || undefined} inert={!morph || undefined} style={{ left: box.x, top: box.y, width: box.width }}>
        <Wheel
          aria-label="Month and year"
          width={box.width}
          bandInset={0}
          columns={wheelColumns}
          values={wheelValues}
          disabled={!morph}
          onChange={(id, index) => {
            if (id === "month") setMonth((m) => (m[0] * 12 + m[1] === index ? m : [Math.floor(index / 12), ((index % 12) + 12) % 12]));
            else setMonth((m) => (m[0] === index ? m : [index, m[1]]));
          }}
        />
      </div>
    </div>
  );
}
