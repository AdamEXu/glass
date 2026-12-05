"use client";

import { type CSSProperties, type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { glassShadow } from "../container/motion";
import { GlassEffect } from "../GlassEffect";
import { useGlassSettings } from "../GlassProvider";
import { presentationMaterial } from "../presentation/material";
import { type Phase, PresentationLayer, usePresentationEnvironment, useModalFocus, runSpring } from "../presentation/layer";
import { setAlpha, usePreparedMaps, usePresentation, useSource } from "../presentation/Presentation";
import { touched } from "../engine/warmup";
import { Calendar } from "./Calendar";
import { dayNumber, daysIn, fromDayNumber, pillDateText, pillTimeText, uses12Hours } from "./date";
import { POPUP, ROW, WHEEL } from "./metrics";
import { dateColumns, dateTimeColumns, timeColumns } from "./wheels";
import { Wheel } from "./Wheel";
import "./pickers.css";

export type DatePickerComponents = "date" | "hourAndMinute" | "dateAndTime";
export type DatePickerStyle = "automatic" | "compact" | "graphical" | "wheel";

const GLASS_MARGIN = 40;

/** Time's wheel, in the 12 or 24 hour clock of the locale: a row for each. */
function timeOf(date: Date, locale: string) {
  const h = date.getHours();
  const h12 = uses12Hours(locale);
  return { hour: h12 ? h % 12 : h, minute: date.getMinutes(), period: h >= 12 ? 1 : 0 };
}

function withTime(date: Date, locale: string, id: string, index: number, from = index) {
  const out = new Date(date);
  const h12 = uses12Hours(locale);
  const pm = date.getHours() >= 12;
  if (id === "hour") {
    const n = h12 ? 12 : 24;
    const v = ((index % n) + n) % n;
    // Past 11 forward it's AM, past 12 back it's PM, whichever it was: iOS's wheel, measured, not a clock's roll.
    const crossed = Math.floor(index / 12) !== Math.floor(from / 12);
    const period = crossed ? index > from : !pm;
    out.setHours(h12 ? v + (period ? 0 : 12) : v);
  } else if (id === "minute") out.setMinutes(((index % 60) + 60) % 60);
  else if (id === "period") out.setHours((date.getHours() % 12) + (index ? 12 : 0));
  return out;
}

export function TimeWheel({ value, onChange, locale, width, height, center, disabled }: { value: Date; onChange: (d: Date) => void; locale: string; width: number; height?: number; center?: number; disabled?: boolean }) {
  const columns = useMemo(() => timeColumns(locale, width), [locale, width]);
  return <Wheel aria-label="Time" width={width} height={height} center={center} disabled={disabled} columns={columns} values={timeOf(value, locale)} onChange={(id, index, from) => onChange(withTime(value, locale, id, index, from))} />;
}

function DateWheel({ value, onChange, locale, width, min, max, disabled }: { value: Date; onChange: (d: Date) => void; locale: string; width: number; min?: Date; max?: Date; disabled?: boolean }) {
  const days = daysIn(value.getFullYear(), value.getMonth());
  const columns = useMemo(() => dateColumns(locale, width, days), [locale, width, days]);
  const values = useMemo(() => ({ month: value.getMonth(), day: value.getDate() - 1, year: value.getFullYear() }), [value]);
  return (
    <Wheel
      aria-label="Date"
      width={width}
      disabled={disabled}
      columns={columns}
      values={values}
      onChange={(id, index) => {
        let y = value.getFullYear();
        let m = value.getMonth();
        let d = value.getDate();
        if (id === "month") m = ((index % 12) + 12) % 12;
        if (id === "day") d = ((index % 31) + 31) % 31 + 1;
        if (id === "year") y = index;
        // A day this month hasn't: the wheel rolls back to its last, gray on the way, as iOS's does.
        d = Math.min(d, daysIn(y, m));
        let next = new Date(y, m, d, value.getHours(), value.getMinutes(), value.getSeconds());
        if (min && next < min) next = new Date(min);
        if (max && next > max) next = new Date(max);
        onChange(next);
      }}
    />
  );
}

function DateTimeWheel({ value, onChange, locale, width, today, min, max, disabled }: { value: Date; onChange: (d: Date) => void; locale: string; width: number; today: Date; min?: Date; max?: Date; disabled?: boolean }) {
  const columns = useMemo(() => dateTimeColumns(locale, width, today, min, max), [locale, width, today, min, max]);
  const values = { day: dayNumber(value), ...timeOf(value, locale) };
  return (
    <Wheel
      aria-label="Date and time"
      width={width}
      disabled={disabled}
      columns={columns}
      values={values}
      onChange={(id, index, from) => {
        if (id === "day") {
          const d = fromDayNumber(index);
          onChange(new Date(d.getFullYear(), d.getMonth(), d.getDate(), value.getHours(), value.getMinutes(), value.getSeconds()));
        } else onChange(withTime(value, locale, id, index, from));
      }}
    />
  );
}

const never = () => () => {};
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Where the pop-up goes: its top center under the pill; if that's past the margin, its trailing edge with the pill's; no room below: over it. */
function placePopup(win: { width: number; height: number }, source: { x: number; y: number; width: number; height: number }, size: { width: number; height: number }) {
  const centered = source.x + source.width / 2 - size.width / 2;
  const left = Math.max(POPUP.margin, centered + size.width <= win.width - POPUP.overhang ? centered : source.x + source.width + 0.67 - size.width);
  // (Not by room: a pill below the window's middle opens it upward even where it would fit under it.)
  const under = source.y + source.height / 2 <= win.height / 2;
  return { x: left, y: under ? source.y + source.height + POPUP.gap : source.y - POPUP.gap - size.height, width: size.width, height: size.height, fromTop: under };
}

function popupFrame(panel: HTMLElement, placed: { width: number; height: number; fromTop: boolean }, p: number) {
  // The glass and its content: scale s from the top (or bottom) center; the shape's height goes from 50 to its own on the same curve.
  const s = POPUP.from + (1 - POPUP.from) * p;
  window.__popTrace?.push([performance.now(), s, p]);
  const h = (POPUP.fromHeight + (placed.height - POPUP.fromHeight) * p) * s;
  panel.style.transformOrigin = placed.fromTop ? "50% 0" : "50% 100%";
  panel.style.transform = `scale(${s.toFixed(5)}, ${(h / placed.height).toFixed(5)})`;
  const content = panel.querySelector<HTMLElement>(".date-popup-content");
  // The content keeps its proportions: it's squeezed back from the panel's scale.
  if (content) content.style.transform = `scaleY(${(s / (h / placed.height)).toFixed(5)})`;
  setAlpha(panel, Math.min(1, Math.max(0, p)));
}

function Popup({ open, source, kind, value, onChange, onDismiss, locale, today, min, max }: { open: boolean; source: RefObject<HTMLElement | null>; kind: "date" | "time"; value: Date; onChange: (d: Date) => void; onDismiss: () => void; locale: string; today: Date; min?: Date; max?: Date }) {
  const { scheme } = useGlassSettings();
  const { window: win, root } = usePresentationEnvironment();
  const frame = useSource(source, win, true);
  const size = POPUP[kind];
  const placed = win && frame ? placePopup(win, frame, size) : null;
  const placedRef = useRef(placed);
  useLayoutEffect(() => {
    placedRef.current = placed;
  });
  const panel = useRef<HTMLDivElement>(null);
  const phase: Phase = usePresentation(
    panel,
    open,
    (entering, p) => {
      const el = panel.current;
      const pl = placedRef.current;
      if (el && pl) popupFrame(el, pl, entering ? p : 1 - p);
    },
    POPUP.in,
    POPUP.out,
    POPUP.in.after,
    () => POPUP.out.after,
    placed ? `date-${scheme}-${kind}` : null,
    source,
  );
  useModalFocus(panel, phase === "opening" || phase === "open", onDismiss);
  // Both pop-ups' maps ready ahead: opening doesn't wait on a worker.
  usePreparedMaps(scheme, POPUP.date, undefined, false, POPUP.radius);
  usePreparedMaps(scheme, POPUP.time, undefined, false, POPUP.radius);
  // Rest: no transform on the content either.
  useLayoutEffect(() => {
    if (phase === "open") panel.current?.querySelector<HTMLElement>(".date-popup-content")?.style.removeProperty("transform");
  }, [phase]);
  // The other pill while this is open: the frame goes there without scale.
  const from = useRef<typeof placed>(null);
  const morph = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const el = panel.current;
    const last = from.current;
    from.current = placed;
    if (!el || !placed || !last || phase !== "open" || (last.width === placed.width && last.x === placed.x)) return;
    morph.current?.();
    morph.current = runSpring(POPUP.morph, (p) => {
      el.style.transformOrigin = "0 0";
      const q = 1 - p;
      el.style.transform = `translate(${(last.x - placed.x) * q}px, ${(last.y - placed.y) * q}px) scale(${(last.width + (placed.width - last.width) * p) / placed.width}, ${(last.height + (placed.height - last.height) * p) / placed.height})`;
    }, () => {
      el.style.transform = "";
    });
    return () => morph.current?.();
  }, [placed?.x, placed?.width, phase]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!win || !placed) return null;
  return (
    <PresentationLayer scheme={scheme} dim={false} phase={phase} onOutside={onDismiss} frame={win} root={root}>
      <div ref={panel} className="pres-panel" data-kind="date" role="dialog" aria-modal="true" aria-label={kind === "date" ? "Choose a date" : "Choose a time"} tabIndex={-1} data-pick-scheme={scheme} style={{ left: placed.x, top: placed.y, width: placed.width, height: placed.height, outline: "none" }}>
        <div className="pres-shadow" style={{ borderRadius: POPUP.radius, boxShadow: glassShadow(Math.min(placed.width, placed.height), scheme) }} />
        <GlassEffect shape={{ type: "rect", cornerRadius: POPUP.radius }} width={placed.width} height={placed.height} margin={GLASS_MARGIN} lensGrid={1} material={presentationMaterial(scheme)} style={{ boxShadow: "none" }} className="pres-glass">
          <div className="date-popup-clip" style={{ width: placed.width, height: placed.height }}>
            <div className="date-popup-content" style={{ width: placed.width, height: placed.height }}>
              {kind === "date" ? (
                <Calendar layout="popup" selection={value} onChange={onChange} today={today} locale={locale} min={min} max={max} wheelBox={{ x: 16, y: 77, width: 288 }} />
              ) : (
                <div className="date-popup-time">
                  <TimeWheel value={value} onChange={onChange} locale={locale} width={218} height={172} center={86} />
                </div>
              )}
            </div>
          </div>
        </GlassEffect>
      </div>
    </PresentationLayer>
  );
}

/**
 * SwiftUI's `DatePicker(_:selection:in:displayedComponents:)`, with `.datePickerStyle`. `compact` (and `automatic`) is a label and
 * pills that pop up a calendar or a time wheel; `graphical` the calendar in place; `wheel` the columns in place. Names, order and
 * clock come from `locale` through Intl. In a List or Form, give it directly as a row.
 */
export function DatePicker({ children, label, selection, defaultSelection, onChange, displayedComponents = "dateAndTime", datePickerStyle = "automatic", in: range, disabled = false, labelsHidden = false, locale: localeProp, now, tint, firstLayout = false, style, className }: {
  children?: ReactNode;
  /** The row's label, if not `children`. */
  label?: ReactNode;
  selection?: Date;
  defaultSelection?: Date;
  onChange?: (d: Date) => void;
  displayedComponents?: DatePickerComponents;
  datePickerStyle?: DatePickerStyle;
  in?: { min?: Date; max?: Date };
  disabled?: boolean;
  labelsHidden?: boolean;
  /** BCP 47; default the browser's. */
  locale?: string;
  /** "Today", for the calendar's highlighted day. */
  now?: Date;
  tint?: string;
  /** The graphical row as a Form first lays it out on iOS in a fixture: 22 pt shorter at each end. Only for comparing with such a shot. */
  firstLayout?: boolean;
  style?: CSSProperties;
  className?: string;
}) {
  const [own, setOwn] = useState(defaultSelection ?? selection ?? new Date());
  const value = selection ?? own;
  const change = useCallback(
    (d: Date) => {
      setOwn(d);
      onChange?.(d);
    },
    [onChange],
  );
  const { scheme } = useGlassSettings();
  const { idiom, window: win } = usePresentationEnvironment();
  // iPad's and the Duo's inner panel: a calendar centered in its row, a wheel beside its label. (An iPad window of compact width has a phone's: real tab.)
  const regular = (idiom === "pad" && (win?.width ?? 1032) >= 668) || idiom === "duoInner";
  const browserLocale = useSyncExternalStore(never, () => navigator.language, () => "en-US");
  const locale = localeProp ?? browserLocale;
  const browserDay = useSyncExternalStore(never, todayKey, () => "");
  const today = useMemo(() => now ?? (browserDay ? new Date(`${browserDay}T12:00:00`) : value), [now, browserDay, value]);
  // The row of a calendar alone has 22 pt more at each end until a day is first picked, when it jumps shorter (real tab, filmed: not an animation).
  const [picked, setPicked] = useState(false);
  // So it does once its row has been away (another tab, scrolled off) and comes back: the cell's laid out again.
  const graphicalRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = graphicalRow.current;
    if (!el || picked) return;
    let seen = false;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) seen = true;
      else if (seen) setPicked(true);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [picked]);
  const min = range?.min;
  const max = range?.max;
  const title = label ?? children;
  const vars = tint ? ({ "--pick-accent": tint } as CSSProperties) : undefined;
  if (datePickerStyle === "graphical" && displayedComponents !== "hourAndMinute") {
    const tight = firstLayout || picked || regular || displayedComponents === "dateAndTime";
    return (
      <div ref={graphicalRow} className={className} data-pick-scheme={scheme} style={{ ...style, ...vars, paddingTop: tight ? 0 : idiom === "duoOuter" ? ROW.duoExtra : ROW.graphicalTop, paddingBottom: tight ? 0 : idiom === "duoOuter" ? ROW.duoExtra : ROW.graphicalBottom, width: "100%", display: "flex", flexDirection: "column", alignItems: regular ? "center" : undefined, opacity: disabled ? 0.5 : 1, pointerEvents: disabled ? "none" : undefined }}>
        <Calendar layout={regular ? "regular" : idiom === "duoOuter" ? "duo" : "inline"} selection={value} onChange={(d) => {
          setPicked(true);
          change(d);
        }} today={today} locale={locale} min={min} max={max} tint={tint} />
        {displayedComponents === "dateAndTime" ? <GraphicalTime value={value} onChange={change} locale={locale} today={today} /> : null}
      </div>
    );
  }
  if (datePickerStyle === "wheel") {
    const width = 320;
    return (
      <div className={className} data-pick-scheme={scheme} style={{ ...style, ...vars, width: "100%", ...(regular ? { display: "flex", alignItems: "center", justifyContent: "space-between" } : null) }}>
        {labelsHidden || !title ? null : <div className="list-text">{title}</div>}
        <div style={{ marginTop: labelsHidden || regular ? 0 : ROW.wheelLabelGap, opacity: disabled ? 0.5 : 1 }}>
          {displayedComponents === "dateAndTime" ? <DateTimeWheel value={value} onChange={change} locale={locale} width={width} today={today} min={min} max={max} disabled={disabled} /> : displayedComponents === "date" ? <DateWheel value={value} onChange={change} locale={locale} width={width} min={min} max={max} disabled={disabled} /> : <TimeWheel value={value} onChange={change} locale={locale} width={width} disabled={disabled} />}
        </div>
      </div>
    );
  }
  return <CompactRow title={labelsHidden ? null : title} value={value} onChange={change} components={displayedComponents} locale={locale} today={today} min={min} max={max} disabled={disabled} scheme={scheme} tint={tint} style={style} className={className} />;
}

function Pills({ value, onChange, components, locale, today, min, max, disabled, tint }: { value: Date; onChange: (d: Date) => void; components: DatePickerComponents; locale: string; today: Date; min?: Date; max?: Date; disabled?: boolean; tint?: string }) {
  const [open, setOpen] = useState<"date" | "time" | null>(null);
  const [kept, setKept] = useState<"date" | "time">("date");
  const [dateEl, setDateEl] = useState<HTMLButtonElement | null>(null);
  const [timeEl, setTimeEl] = useState<HTMLButtonElement | null>(null);
  // (A new object when it opens, so its frame's read again: fonts and rows above may have moved it.)
  const source = useMemo(() => ({ current: kept === "date" ? dateEl : timeEl, open }), [kept, dateEl, timeEl, open]);
  const toggle = (kind: "date" | "time") => {
    setKept(kind);
    setOpen((o) => (o === kind ? null : kind));
  };
  const pill = (kind: "date" | "time", el: (node: HTMLButtonElement | null) => void, text: string) => (
    <button
      ref={el}
      type="button"
      className="date-pill"
      disabled={disabled}
      data-open={open === kind || undefined}
      aria-haspopup="dialog"
      aria-expanded={open === kind}
      style={open === kind && tint ? { color: tint } : undefined}
      onPointerDown={(e) => {
        touched();
        e.currentTarget.setAttribute("data-pressed", "");
      }}
      onPointerUp={(e) => e.currentTarget.removeAttribute("data-pressed")}
      onPointerCancel={(e) => e.currentTarget.removeAttribute("data-pressed")}
      onPointerLeave={(e) => e.currentTarget.removeAttribute("data-pressed")}
      onClick={() => toggle(kind)}
    >
      <span>{text}</span>
    </button>
  );
  return (
    <div className="date-pills" style={{ position: "relative", zIndex: open ? 1001 : undefined }}>
      {components !== "hourAndMinute" ? pill("date", setDateEl, pillDateText(locale, value)) : null}
      {components !== "date" ? pill("time", setTimeEl, pillTimeText(locale, value)) : null}
      <Popup open={open !== null} source={source} kind={kept} value={value} onChange={onChange} onDismiss={() => setOpen(null)} locale={locale} today={today} min={min} max={max} />
    </div>
  );
}

function CompactRow({ title, value, onChange, components, locale, today, min, max, disabled, scheme, tint, style, className }: { title: ReactNode; value: Date; onChange: (d: Date) => void; components: DatePickerComponents; locale: string; today: Date; min?: Date; max?: Date; disabled?: boolean; scheme: string; tint?: string; style?: CSSProperties; className?: string }) {
  return (
    <div className={`date-row${className ? ` ${className}` : ""}`} data-pick-scheme={scheme} style={{ ...style, ...(tint ? ({ "--pick-accent": tint } as CSSProperties) : null) }}>
      {title ? <span className="list-text">{title}</span> : null}
      <Pills value={value} onChange={onChange} components={components} locale={locale} today={today} min={min} max={max} disabled={disabled} tint={tint} />
    </div>
  );
}

/** The calendar's time row: `Time` in SemiBold and a pill. */
function GraphicalTime({ value, onChange, locale, today }: { value: Date; onChange: (d: Date) => void; locale: string; today: Date }) {
  return (
    <div className="date-row" style={{ height: ROW.timeRow, paddingLeft: 8, paddingRight: 8, boxSizing: "border-box" }}>
      <span style={{ fontWeight: 600 }}>Time</span>
      <Pills value={value} onChange={onChange} components="hourAndMinute" locale={locale} today={today} />
    </div>
  );
}

export { WHEEL };
