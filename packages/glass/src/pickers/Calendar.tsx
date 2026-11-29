"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { addMonths, dayNumber, daysIn, firstWeekday, fromDayNumber, numeral, spokenDay, titleOf, weekdayNames } from "./date";
import { CALENDAR, easeInOut } from "./metrics";
import { monthYearColumns } from "./wheels";
import { Wheel } from "./Wheel";
import "./pickers.css";

type Month = readonly [number, number];
const key = ([y, m]: Month) => y * 12 + m;

export type CalendarLayout = "inline" | "popup" | "regular" | "duo";
type Grid = (typeof CALENDAR.grid)["inline"];

const MonthPage = memo(function MonthPage({ year: y, month: m, grid, locale, todayDay, selectedDay, enabled, focusDay, onPick, offset }: { year: number; month: number; grid: Grid; locale: string; todayDay: number; selectedDay: number | null; enabled: (d: Date) => boolean; focusDay: number | null; onPick: (d: Date) => void; offset: number }) {
  const first = (new Date(y, m, 1).getDay() - firstWeekday(locale) + 7) % 7;
  const count = daysIn(y, m);
  const rows = Math.ceil((first + count) / 7);
  const rowPitch = rows === 6 ? grid.sixRow : grid.row;
  return (
    <div className="cal-page" style={{ transform: `translate3d(${offset}px,0,0)`, width: grid.width }} role={offset === 0 ? "grid" : undefined} aria-hidden={offset !== 0 || undefined}>
      {Array.from({ length: count }, (_, i) => {
        const d = new Date(y, m, i + 1);
        const slot = first + i;
        const on = enabled(d);
        const n = dayNumber(d);
        const sel = n === selectedDay;
        const now = n === todayDay;
        return (
          <button
            key={i}
            type="button"
            className="cal-day"
            role="gridcell"
            data-today={now || undefined}
            data-selected={sel || undefined}
            data-off={!on || undefined}
            disabled={!on}
            tabIndex={offset === 0 && (focusDay ?? -1) === n ? 0 : -1}
            aria-label={spokenDay(locale, d)}
            aria-selected={sel}
            aria-current={now ? "date" : undefined}
            data-day={n}
            style={{ left: grid.left + (slot % 7) * grid.column, top: grid.circleTop + Math.floor(slot / 7) * rowPitch - (grid.column - grid.circle) / 2, width: grid.column, height: grid.column, "--cal-circle": `${grid.circle}px`, "--cal-inset": `${(grid.column - grid.circle) / 2}px` } as CSSProperties}
            onClick={() => onPick(d)}
          >
            <span>{numeral(locale, i + 1)}</span>
          </button>
        );
      })}
    </div>
  );
});

/** `.datePickerStyle(.graphical)`: the month, swiped or stepped by its arrows; its title opens the month and year wheels. */
export function Calendar({ selection, onChange, today, locale, layout: which = "inline", min, max, tint, wheelBox, footer, style }: {
  selection: Date;
  onChange: (d: Date) => void;
  today: Date;
  locale: string;
  layout?: CalendarLayout;
  min?: Date;
  max?: Date;
  tint?: string;
  /** Where the month and year wheels sit. */
  wheelBox?: { x: number; y: number; width: number };
  footer?: React.ReactNode;
  style?: CSSProperties;
}) {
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
    window.__calTrace?.push([performance.now(), x]);
    if (track.current) track.current.style.transform = `translate3d(${-x}px,0,0)`;
  };
  useLayoutEffect(() => {
    write(0);
    if (track.current) track.current.style.transform = "translate3d(0,0,0)";
  }, [month]);
  const land = (dir: number) => {
    setGoing(0);
    window.__calTrace?.push([performance.now(), dir ? dir * width : 0]);
    if (dir) setMonth((m) => addMonths(m[0], m[1], dir));
    else write(0);
  };
  /** An arrow: UIScrollView's animated offset. */
  const step = (dir: number) => {
    if (!canGo(dir > 0 ? next : prev)) return;
    cancelAnimationFrame(raf.current);
    setGoing(dir);
    const from = offset.current;
    const start = performance.now() + CALENDAR.page.arrow.after;
    const tick = () => {
      const u = (performance.now() - start) / CALENDAR.page.arrow.duration;
      if (u >= 1) return land(dir);
      write(from + (dir * width - from) * easeInOut(u));
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  /** After a swipe: critically damped from where it was, moving as it was. */
  const settle = (dir: number, v: number) => {
    cancelAnimationFrame(raf.current);
    setGoing(dir);
    const to = dir * width;
    const from = offset.current;
    const w = CALENDAR.page.omega;
    const a = from - to;
    // Going on past the page by no more than `past`; already past it and going on, the drag's limit held it: no speed to keep.
    const room = w * Math.abs(a) + CALENDAR.page.past * Math.E * w;
    v = v * a < 0 ? Math.sign(v) * Math.min(Math.abs(v), room) : a && dir ? 0 : v;
    const b = v + w * a;
    const start = performance.now() + CALENDAR.page.after;
    const tick = () => {
      const t = (performance.now() - start) / 1000;
      if (t < 0) {
        write(from + (v * (t + CALENDAR.page.after / 1000)));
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
  const down = (event: React.PointerEvent) => {
    if (morph) return;
    const x0 = event.clientX;
    const y0 = event.clientY;
    const from = offset.current;
    const id = event.pointerId;
    let state: "idle" | "drag" | "no" = "idle";
    const samples: [number, number][] = [[event.timeStamp, x0]];
    const box = track.current!.parentElement!.getBoundingClientRect();
    const scale = box.width / track.current!.parentElement!.offsetWidth || 1;
    let origin = x0;
    const limit = (x: number) => {
      // No month that way: the page rubber-bands.
      const edge = x > 0 ? canGo(next) : canGo(prev);
      // A mouse can go on where a finger runs out of screen; there's no page past the next.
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
          // A swipe never also taps a day.
          track.current?.setAttribute("data-swiping", "");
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
      requestAnimationFrame(() => track.current?.removeAttribute("data-swiping"));
      const now = m.timeStamp;
      const recent = samples.filter((s) => now - s[0] < 100);
      let v = 0;
      if (recent.length > 2 && now - recent[recent.length - 1][0] < 60) {
        // The slope through them: two events can arrive close together.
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
  // Where arrow keys are: the selected day, until they move (and again when the selection changes).
  const selectedDay = dayNumber(selection);
  const [roving, setRoving] = useState<{ from: number; day: number } | null>(null);
  const focusDay = roving?.from === selectedDay ? roving.day : selectedDay;
  const grid = useRef<HTMLDivElement>(null);
  const keyDown = (event: KeyboardEvent) => {
    const by: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const here = fromDayNumber(focusDay);
    let to: Date | null = null;
    if (event.key in by) to = fromDayNumber(focusDay + by[event.key]);
    else if (event.key === "PageUp" || event.key === "PageDown") {
      const [y, m] = addMonths(here.getFullYear(), here.getMonth(), event.key === "PageUp" ? -1 : 1);
      to = new Date(y, m, Math.min(here.getDate(), daysIn(y, m)));
    } else if (event.key === "Home" || event.key === "End") to = fromDayNumber(focusDay + (event.key === "Home" ? -((here.getDay() - firstDay + 7) % 7) : 6 - ((here.getDay() - firstDay + 7) % 7)));
    if (!to) return;
    event.preventDefault();
    if (!enabled(to)) return;
    const n = dayNumber(to);
    setRoving({ from: selectedDay, day: n });
    const target = [to.getFullYear(), to.getMonth()] as const;
    if (key(target) > key(month)) step(1);
    else if (key(target) < key(month)) step(-1);
    requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-day="${n}"]`)?.focus({ preventScroll: true }));
  };
  const pickLatest = useRef<(d: Date) => void>(() => {});
  useLayoutEffect(() => {
    pickLatest.current = (d: Date) => {
      if (track.current?.hasAttribute("data-swiping")) return;
      onChange(new Date(d.getFullYear(), d.getMonth(), d.getDate(), selection.getHours(), selection.getMinutes(), selection.getSeconds()));
    };
  });
  const pick = useCallback((d: Date) => pickLatest.current(d), []);
  const box = wheelBox ?? { x: 8, y: 80.5, width: width - 16 };
  const wheelColumns = useMemo(() => monthYearColumns(locale, box.width), [locale, box.width]);
  const wheelValues = useMemo(() => ({ month: month[0] * 12 + month[1], year: month[0] }), [month]);
  const order = useMemo(() => (selection ? [prev, month, next] : []), [selection, prev, month, next]);
  const todayDay = dayNumber(today);
  return (
    <div className="cal" style={{ width, height: layout.height, ...style }} data-morph={morph || undefined} data-tinted={tint ? "" : undefined}>
      <div className="cal-header" style={{ top: CALENDAR.headerTop, height: CALENDAR.headerHeight }}>
        <button type="button" className="cal-title" style={{ left: layout.title }} aria-expanded={morph} aria-label={`${titleOf(locale, shown[0], shown[1])}, ${morph ? "hide" : "show"} month and year`} onClick={() => setMorph((v) => !v)}>
          <span className="cal-title__text" aria-live="polite">{titleOf(locale, shown[0], shown[1])}</span>
          <ChevronRight className="cal-title__chevron" size={20} strokeWidth={2.4} aria-hidden="true" />
        </button>
        <button type="button" className="cal-arrow" style={{ right: layout.prev }} aria-label="Previous month" disabled={!canGo(prev) || morph} onClick={() => step(-1)}>
          <ChevronLeft size={31} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button type="button" className="cal-arrow" style={{ right: layout.next }} aria-label="Next month" disabled={!canGo(next) || morph} onClick={() => step(1)}>
          <ChevronRight size={31} strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>
      <div className="cal-body" aria-hidden={morph || undefined}>
        <div className="cal-weekdays" style={{ top: CALENDAR.weekdayTop, height: CALENDAR.weekdayHeight }}>
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} style={{ width: layout.column, left: layout.left + i * layout.column }}>
              {names[(firstDay + i) % 7]}
            </span>
          ))}
        </div>
        <div ref={grid} className="cal-grid" style={{ top: CALENDAR.gridTop, height: layout.height - CALENDAR.gridTop - 8, width }} onPointerDown={down} onKeyDown={keyDown}>
          <div ref={track} className="cal-track">
            {order.map((m, i) => (
              <MonthPage key={key(m)} year={m[0]} month={m[1]} grid={layout} locale={locale} todayDay={todayDay} selectedDay={m[0] === selection.getFullYear() && m[1] === selection.getMonth() ? selectedDay : null} enabled={enabled} focusDay={i === 1 ? focusDay : null} onPick={pick} offset={(i - 1) * width} />
            ))}
          </div>
        </div>
        {footer}
      </div>
      <div className="cal-wheels" aria-hidden={!morph || undefined} style={{ left: box.x, top: box.y, width: box.width }}>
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
