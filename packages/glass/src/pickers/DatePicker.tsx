"use client";

import { type AriaAttributes, type CSSProperties, type ReactNode, type RefObject, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { touched } from "../engine/warmup";
import { useReducedMotion } from "../internal/media";
import { GlassEffect } from "../internal/primitive";
import { useGlassRender, useGlassSettings, useIdiom } from "../internal/settings";
import { glassShadow } from "../motion/motion";
import { type Phase, PresentationLayer, runSpring, useModalFocus, usePresentationEnvironment } from "../presentation/layer";
import { presentationMaterial } from "../presentation/material";
import { PLAIN_PANEL, setAlpha, usePreparedMaps, usePresentation, useSource } from "../presentation/Presentation";
import { Calendar } from "./Calendar";
import { dayNumber, daysIn, fromDayNumber, isoValue, pillDateText, pillTimeText, uses12Hours } from "./date";
import { POPUP, ROW } from "./metrics";
import { useClient, useFontsVersion, Wheel } from "./Wheel";
import { dateColumns, dateTimeColumns, timeColumns } from "./wheels";

export type DatePickerComponents = "date" | "hourAndMinute" | "dateAndTime";
export type DatePickerVariant = "compact" | "graphical" | "wheel";

const GLASS_MARGIN = 40;

function timeOf(date: Date, locale: string) {
  const h = date.getHours();
  return { hour: uses12Hours(locale) ? h % 12 : h, minute: date.getMinutes(), period: h >= 12 ? 1 : 0 };
}

function withTime(date: Date, locale: string, id: string, index: number, from = index) {
  const out = new Date(date);
  const h12 = uses12Hours(locale);
  const pm = date.getHours() >= 12;
  if (id === "hour") {
    const n = h12 ? 12 : 24;
    const v = ((index % n) + n) % n;
    // Past 11 forward it lands on AM, past 12 back on PM, whatever it was: iOS's wheel as measured, not a clock's roll.
    const crossed = Math.floor(index / 12) !== Math.floor(from / 12);
    const period = crossed ? index > from : !pm;
    out.setHours(h12 ? v + (period ? 0 : 12) : v);
  } else if (id === "minute") out.setMinutes(((index % 60) + 60) % 60);
  else if (id === "period") out.setHours((date.getHours() % 12) + (index ? 12 : 0));
  return out;
}

/** A tint is the accent, and today's circle is the accent at 12% (dark 20%). */
export const tintVars = (tint: string | undefined, scheme: "light" | "dark"): CSSProperties | null => (tint ? ({ "--glass-pick-accent": tint, "--glass-pick-today": `color-mix(in srgb, ${tint} ${scheme === "dark" ? 20 : 12}%, transparent)` } as CSSProperties) : null);

const clampTo = (d: Date, min?: Date, max?: Date) => (min && d < min ? new Date(min) : max && d > max ? new Date(max) : d);

function TimeWheel({ value, onChange, locale, width, height, center, min, max, disabled }: { value: Date; onChange: (d: Date) => void; locale: string; width: number; height?: number; center?: number; min?: Date; max?: Date; disabled?: boolean }) {
  const ready = useClient();
  const columns = useMemo(() => (ready ? timeColumns(locale, width) : []), [ready, locale, width]);
  const values = useMemo(() => timeOf(value, locale), [value, locale]);
  return <Wheel aria-label="Time" width={width} height={height} center={center} disabled={disabled} columns={columns} values={values} onChange={(id, index, from) => onChange(clampTo(withTime(value, locale, id, index, from), min, max))} />;
}

function DateWheel({ value, onChange, locale, width, min, max, disabled }: { value: Date; onChange: (d: Date) => void; locale: string; width: number; min?: Date; max?: Date; disabled?: boolean }) {
  const ready = useClient();
  const fonts = useFontsVersion();
  const days = daysIn(value.getFullYear(), value.getMonth());
  const columns = useMemo(() => (ready ? dateColumns(locale, width, days) : []), [ready, locale, width, days, fonts]); // eslint-disable-line react-hooks/exhaustive-deps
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
        if (id === "day") d = (((index % 31) + 31) % 31) + 1;
        if (id === "year") y = index;
        // A day this month hasn't: the wheel rolls back to its last, gray on the way, as iOS's does.
        d = Math.min(d, daysIn(y, m));
        onChange(clampTo(new Date(y, m, d, value.getHours(), value.getMinutes(), value.getSeconds()), min, max));
      }}
    />
  );
}

function DateTimeWheel({ value, onChange, locale, width, today, min, max, disabled }: { value: Date; onChange: (d: Date) => void; locale: string; width: number; today: Date; min?: Date; max?: Date; disabled?: boolean }) {
  const ready = useClient();
  const fonts = useFontsVersion();
  const columns = useMemo(() => (ready ? dateTimeColumns(locale, width, today, min, max) : []), [ready, locale, width, today, min, max, fonts]); // eslint-disable-line react-hooks/exhaustive-deps
  const values = useMemo(() => ({ day: dayNumber(value), ...timeOf(value, locale) }), [value, locale]);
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
          onChange(clampTo(new Date(d.getFullYear(), d.getMonth(), d.getDate(), value.getHours(), value.getMinutes(), value.getSeconds()), min, max));
        } else onChange(clampTo(withTime(value, locale, id, index, from), min, max));
      }}
    />
  );
}

const never = () => () => {};
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

type Frame = { x: number; y: number; width: number; height: number };

/** Its top center under the pill; past the margin, its trailing edge with the pill's; a pill below the window's middle opens it upward even where it would fit under it. */
function placePopup(win: { width: number; height: number }, source: Frame, size: { width: number; height: number }) {
  const centered = source.x + source.width / 2 - size.width / 2;
  const left = Math.max(POPUP.margin, centered + size.width <= win.width - POPUP.overhang ? centered : source.x + source.width + 0.67 - size.width);
  const under = source.y + source.height / 2 <= win.height / 2;
  return { x: left, y: under ? source.y + source.height + POPUP.gap : source.y - POPUP.gap - size.height, width: size.width, height: size.height, fromTop: under };
}

type Placed = ReturnType<typeof placePopup>;

/** Scale s from the top (or bottom) center; the shape's height goes from 50 to its own on the same curve, the content squeezed back to its proportions. */
function popupFrame(panel: HTMLElement, content: HTMLElement | null, placed: Placed, p: number) {
  const s = POPUP.from + (1 - POPUP.from) * p;
  const h = (POPUP.fromHeight + (placed.height - POPUP.fromHeight) * p) * s;
  panel.style.transformOrigin = placed.fromTop ? "50% 0" : "50% 100%";
  panel.style.transform = `scale(${s.toFixed(5)}, ${(h / placed.height).toFixed(5)})`;
  if (content) content.style.transform = `scaleY(${(s / (h / placed.height)).toFixed(5)})`;
  setAlpha(panel, Math.min(1, Math.max(0, p)));
}

function Popup({ id, open, source, kind, value, onChange, onDismiss, locale, today, min, max, tint }: { tint?: string; id: string; open: boolean; source: RefObject<HTMLElement | null>; kind: "date" | "time"; value: Date; onChange: (d: Date) => void; onDismiss: () => void; locale: string; today: Date; min?: Date; max?: Date }) {
  const { scheme } = useGlassSettings();
  const render = useGlassRender();
  const live = render === "glass";
  const still = useReducedMotion();
  const { window: win } = usePresentationEnvironment();
  const frame = useSource(source, source, true);
  const size = POPUP[kind];
  const placed = win && frame ? placePopup(win, frame, size) : null;
  const placedRef = useRef(placed);
  useLayoutEffect(() => {
    placedRef.current = placed;
  });
  const panel = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const phase: Phase = usePresentation(
    panel,
    open,
    (entering, p) => {
      const el = panel.current;
      const pl = placedRef.current;
      if (el && pl) popupFrame(el, content.current, pl, entering ? p : 1 - p);
    },
    POPUP.in,
    POPUP.out,
    POPUP.in.after,
    () => POPUP.out.after,
    live && placed ? `date-${scheme}-${kind}` : null,
  );
  useModalFocus(panel, phase === "opening" || phase === "open", onDismiss);
  usePreparedMaps(scheme, POPUP.date, live, undefined, false, POPUP.radius);
  usePreparedMaps(scheme, POPUP.time, live, undefined, false, POPUP.radius);
  useLayoutEffect(() => {
    if (phase === "open") content.current?.style.removeProperty("transform");
  }, [phase]);
  // The other pill while this is open: the frame goes there, without scale.
  const from = useRef<Placed | null>(null);
  const morph = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const el = panel.current;
    const last = from.current;
    from.current = placed;
    if (!el || !placed || !last || phase !== "open" || (last.width === placed.width && last.x === placed.x)) return;
    morph.current?.();
    morph.current = runSpring(
      POPUP.morph,
      (p) => {
        el.style.transformOrigin = "0 0";
        const q = 1 - p;
        el.style.transform = `translate(${(last.x - placed.x) * q}px, ${(last.y - placed.y) * q}px) scale(${(last.width + (placed.width - last.width) * p) / placed.width}, ${(last.height + (placed.height - last.height) * p) / placed.height})`;
      },
      () => {
        el.style.transform = "";
      },
      still,
    );
    return () => morph.current?.();
  }, [placed?.x, placed?.width, phase]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!win || !placed) return null;
  return (
    <PresentationLayer scheme={scheme} dim={false} phase={phase} onOutside={onDismiss} frame={win}>
      <div ref={panel} id={id} className="glass-pres-panel glass-date-popup" role="dialog" aria-modal="true" aria-label={kind === "date" ? "Choose a date" : "Choose a time"} tabIndex={-1} data-scheme={scheme} style={{ ...tintVars(tint, scheme), left: placed.x, top: placed.y, width: placed.width, height: placed.height }}>
        <div className="glass-pres-shadow" style={{ borderRadius: POPUP.radius, boxShadow: glassShadow(Math.min(placed.width, placed.height), scheme) }} />
        {render === "none" ? <div className="glass-pres-plain" aria-hidden="true" style={{ borderRadius: POPUP.radius, background: PLAIN_PANEL[scheme] }} /> : null}
        <GlassEffect shape={{ type: "rect", cornerRadius: POPUP.radius }} width={placed.width} height={placed.height} margin={GLASS_MARGIN} lensGrid={1} material={presentationMaterial(scheme)} style={{ boxShadow: "none" }} className="glass-pres-glass">
          <div className="glass-date-popup__clip" style={{ width: placed.width, height: placed.height }}>
            <div ref={content} className="glass-date-popup__content" style={{ width: placed.width, height: placed.height }}>
              {kind === "date" ? (
                <Calendar layout="popup" selection={value} onChange={onChange} today={today} locale={locale} min={min} max={max} wheelBox={{ x: 16, y: 77, width: 288 }} />
              ) : (
                <div className="glass-date-popup__time">
                  <TimeWheel value={value} onChange={onChange} locale={locale} width={218} height={172} center={86} min={min} max={max} />
                </div>
              )}
            </div>
          </div>
        </GlassEffect>
      </div>
    </PresentationLayer>
  );
}

function Pills({ value, onChange, components, locale, today, min, max, disabled, tint }: { value: Date; onChange: (d: Date) => void; components: DatePickerComponents; locale: string; today: Date; min?: Date; max?: Date; disabled?: boolean; tint?: string }) {
  const [open, setOpen] = useState<"date" | "time" | null>(null);
  const [kept, setKept] = useState<"date" | "time">(components === "hourAndMinute" ? "time" : "date");
  const [dateEl, setDateEl] = useState<HTMLButtonElement | null>(null);
  const [timeEl, setTimeEl] = useState<HTMLButtonElement | null>(null);
  const popupId = useId();
  // A new object when it opens, so its frame is read again: fonts and rows above may have moved it.
  const source = useMemo(() => ({ current: kept === "date" ? dateEl : timeEl, open }), [kept, dateEl, timeEl, open]);
  const toggle = (kind: "date" | "time") => {
    setKept(kind);
    setOpen((o) => (o === kind ? null : kind));
  };
  const release = (e: { currentTarget: HTMLElement }) => e.currentTarget.removeAttribute("data-pressed");
  const pill = (kind: "date" | "time", ref: (node: HTMLButtonElement | null) => void, text: string) => (
    <button
      ref={ref}
      type="button"
      className="glass-date-pill"
      disabled={disabled}
      data-open={open === kind || undefined}
      aria-haspopup="dialog"
      aria-expanded={open === kind}
      aria-controls={open === kind ? popupId : undefined}
      style={open === kind && tint ? { color: tint } : undefined}
      onPointerDown={(e) => {
        touched();
        e.currentTarget.setAttribute("data-pressed", "");
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerLeave={release}
      onClick={() => toggle(kind)}
    >
      <span>{text}</span>
    </button>
  );
  return (
    <div className="glass-date-pills" style={{ zIndex: open ? 1001 : undefined }}>
      {components !== "hourAndMinute" ? pill("date", setDateEl, pillDateText(locale, value)) : null}
      {components !== "date" ? pill("time", setTimeEl, pillTimeText(locale, value)) : null}
      <Popup id={popupId} open={open !== null} source={source} kind={kept} value={value} onChange={onChange} onDismiss={() => setOpen(null)} locale={locale} today={today} min={min} max={max} tint={tint} />
    </div>
  );
}

export type DatePickerProps = AriaAttributes & {
  value?: Date;
  defaultValue?: Date;
  /** Every change: a day picked, a wheel come to rest. */
  onValueChange?: (date: Date) => void;
  components?: DatePickerComponents;
  variant?: DatePickerVariant;
  min?: Date;
  max?: Date;
  /** BCP 47; default the browser's. Names, order, first weekday and 12 or 24 hours come from it. */
  locale?: string;
  tint?: string;
  disabled?: boolean;
  /** The row's label; `children` works too. */
  label?: ReactNode;
  children?: ReactNode;
  /** The label isn't drawn (it still names the control). */
  labelHidden?: boolean;
  /** A hidden input holding the value as local ISO 8601: `YYYY-MM-DD`, `HH:MM` or `YYYY-MM-DDTHH:MM`. */
  name?: string;
  id?: string;
  className?: string;
  style?: CSSProperties;
};

/**
 * SwiftUI's `DatePicker`. `compact` is a label and pills that pop up a calendar or a time wheel; `graphical` the calendar in
 * place; `wheel` the columns in place. The calendar marks today, read from the clock (`new Date()`).
 */
export function DatePicker({ value: given, defaultValue, onValueChange, components = "dateAndTime", variant = "compact", min, max, locale: localeProp, tint, disabled = false, label, children, labelHidden = false, name, id, className, style, ...aria }: DatePickerProps) {
  const [own, setOwn] = useState(() => defaultValue ?? given ?? new Date());
  const value = given ?? own;
  const latest = useRef(onValueChange);
  useLayoutEffect(() => {
    latest.current = onValueChange;
  });
  const change = useCallback((d: Date) => {
    setOwn(d);
    latest.current?.(d);
  }, []);
  const { scheme } = useGlassSettings();
  const regular = useIdiom() === "pad";
  const browserLocale = useSyncExternalStore(never, () => navigator.language, () => "en-US");
  const locale = localeProp ?? browserLocale;
  const browserDay = useSyncExternalStore(never, todayKey, () => "");
  const today = useMemo(() => (browserDay ? new Date(`${browserDay}T12:00:00`) : value), [browserDay, value]);
  // A lone calendar's row has 22 pt more at each end until a day is first picked, when it jumps shorter (filmed: not an animation).
  const [picked, setPicked] = useState(false);
  // So it does once the row has been off screen and comes back: the cell is laid out again.
  const graphicalRow = useRef<HTMLDivElement>(null);
  const graphical = variant === "graphical" && components !== "hourAndMinute";
  useEffect(() => {
    const el = graphicalRow.current;
    if (!el || picked || !graphical || typeof IntersectionObserver === "undefined") return;
    let seen = false;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) seen = true;
      else if (seen) setPicked(true);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [picked, graphical]);
  const labelId = useId();
  const title = label ?? children;
  const named = !!title && !labelHidden;
  const rootStyle = { ...tintVars(tint, scheme), ...style };
  const labelledBy = aria["aria-labelledby"] ?? (title ? labelId : undefined);
  const common = { id, className: className ? `glass-picker ${className}` : "glass-picker", "data-scheme": scheme, role: "group", "aria-labelledby": labelledBy, "aria-label": aria["aria-label"], "aria-disabled": disabled || undefined };
  const hidden = name ? <input type="hidden" name={name} value={isoValue(value, components)} disabled={disabled} /> : null;
  const labelNode = title ? (
    <span id={labelId} className="glass-picker-label" hidden={!named || undefined}>
      {title}
    </span>
  ) : null;
  if (graphical) {
    const tight = picked || regular || components === "dateAndTime";
    return (
      <div ref={graphicalRow} {...common} data-variant="graphical" data-disabled={disabled || undefined} style={{ ...rootStyle, paddingTop: tight ? 0 : ROW.graphicalTop, paddingBottom: tight ? 0 : ROW.graphicalBottom, alignItems: regular ? "center" : undefined }}>
        {title ? (
          <span id={labelId} hidden>
            {title}
          </span>
        ) : null}
        <Calendar
          layout={regular ? "regular" : "inline"}
          selection={value}
          onChange={(d) => {
            setPicked(true);
            change(clampTo(d, min, max));
          }}
          today={today}
          locale={locale}
          min={min}
          max={max}
          tinted={!!tint}
          labelledBy={labelledBy}
        />
        {components === "dateAndTime" ? (
          <div className="glass-date-row glass-date-row--time">
            <span className="glass-date-time-label">Time</span>
            <Pills value={value} onChange={change} components="hourAndMinute" locale={locale} today={today} min={min} max={max} disabled={disabled} tint={tint} />
          </div>
        ) : null}
        {hidden}
      </div>
    );
  }
  if (variant === "wheel") {
    const width = 320;
    return (
      <div {...common} data-variant="wheel" data-regular={regular || undefined} style={rootStyle}>
        {labelNode}
        <div style={{ marginTop: !named || regular ? 0 : ROW.wheelLabelGap, opacity: disabled ? 0.5 : undefined }}>
          {components === "dateAndTime" ? <DateTimeWheel value={value} onChange={change} locale={locale} width={width} today={today} min={min} max={max} disabled={disabled} /> : components === "date" ? <DateWheel value={value} onChange={change} locale={locale} width={width} min={min} max={max} disabled={disabled} /> : <TimeWheel value={value} onChange={change} locale={locale} width={width} min={min} max={max} disabled={disabled} />}
        </div>
        {hidden}
      </div>
    );
  }
  return (
    <div {...common} data-variant="compact" style={rootStyle}>
      {labelNode}
      <Pills value={value} onChange={change} components={components} locale={locale} today={today} min={min} max={max} disabled={disabled} tint={tint} />
      {hidden}
    </div>
  );
}
