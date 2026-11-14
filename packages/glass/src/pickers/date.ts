export const addMonths = (y: number, m: number, n: number) => {
  const t = y * 12 + m + n;
  return [Math.floor(t / 12), ((t % 12) + 12) % 12] as const;
};
export const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
export const dayNumber = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
export const fromDayNumber = (n: number) => {
  const u = new Date(n * 86400000);
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate());
};

const memo = <T,>(make: (key: string) => T) => {
  const seen = new Map<string, T>();
  return (key: string) => {
    let v = seen.get(key);
    if (v === undefined) {
      v = make(key);
      seen.set(key, v);
    }
    return v;
  };
};

export const firstWeekday = memo((locale) => {
  const l = new Intl.Locale(locale) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
  const info = l.getWeekInfo?.() ?? l.weekInfo;
  return (info?.firstDay ?? 7) % 7;
});

/** Upper-case short names, Sunday first. */
export const weekdayNames = memo((locale) => {
  const f = new Intl.DateTimeFormat(locale, { weekday: "short" });
  return Array.from({ length: 7 }, (_, i) => f.format(new Date(2023, 0, 1 + i)).toLocaleUpperCase(locale));
});

export const uses12Hours = memo((locale) => new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions().hour12 ?? false);

export const dayPeriods = memo((locale) => {
  const f = new Intl.DateTimeFormat(locale, { hour: "numeric", hour12: true });
  const name = (h: number) => f.formatToParts(new Date(2023, 0, 1, h)).find((p) => p.type === "dayPeriod")?.value ?? (h ? "PM" : "AM");
  return [name(9), name(15)];
});

export const monthNames = memo((locale) => {
  const f = new Intl.DateTimeFormat(locale, { month: "long" });
  return Array.from({ length: 12 }, (_, i) => f.format(new Date(2023, i, 1)));
});

const number = memo((locale) => new Intl.NumberFormat(locale, { useGrouping: false }));
const twoDigits = memo((locale) => new Intl.NumberFormat(locale, { useGrouping: false, minimumIntegerDigits: 2 }));
export const numeral = (locale: string, n: number) => number(locale).format(n);
export const numeral2 = (locale: string, n: number) => twoDigits(locale).format(n);

const monthTitle = memo((locale) => new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }));
export const titleOf = (locale: string, y: number, m: number) => monthTitle(locale).format(new Date(y, m, 1));
const fullDay = memo((locale) => new Intl.DateTimeFormat(locale, { dateStyle: "full" }));
export const spokenDay = (locale: string, d: Date) => fullDay(locale).format(d);
const fullTime = memo((locale) => new Intl.DateTimeFormat(locale, { timeStyle: "short" }));
export const spokenTime = (locale: string, d: Date) => fullTime(locale).format(d);

const pillDate = memo((locale) => new Intl.DateTimeFormat(locale, { dateStyle: "medium" }));
const pillTime = memo((locale) => new Intl.DateTimeFormat(locale, { timeStyle: "short" }));
export const pillDateText = (locale: string, d: Date) => pillDate(locale).format(d);
/** iOS puts a thin space before the day period ("9:41 AM", 63.3 wide); Chrome's Intl gives a plain or narrow no-break one. */
export const pillTimeText = (locale: string, d: Date) => pillTime(locale).format(d).replace(/[   ](?=[^\d\s]+$)/, " ");

const wheelDay = memo((locale) => new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }));
const wheelWeekday = memo((locale) => new Intl.DateTimeFormat(locale, { weekday: "short" }));
export const wheelDayText = (locale: string, d: Date) => wheelDay(locale).format(d);
export const wheelWeekdayText = (locale: string, d: Date) => wheelWeekday(locale).format(d);

export const dateOrder = memo((locale) =>
  new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", day: "numeric" })
    .formatToParts(new Date(2023, 5, 15))
    .map((p) => p.type)
    .filter((t) => t === "month" || t === "day" || t === "year") as ("month" | "day" | "year")[],
);

let measurer: CanvasRenderingContext2D | null = null;
const FAMILY = "Inter, system-ui, sans-serif";

/** Columns are laid out by their widest text: its width in the text font at a size. Client only. */
export const textWidth = (text: string, size: number) => {
  if (typeof document === "undefined") return text.length * size * 0.55;
  measurer ??= document.createElement("canvas").getContext("2d");
  if (!measurer) return text.length * size * 0.55;
  const family = getComputedStyle(document.documentElement).getPropertyValue("--glass-font").trim() || FAMILY;
  measurer.font = `400 ${size}px ${family}`;
  return measurer.measureText(text).width;
};

/** ISO 8601 in local time, as a form submits a `datetime-local`, `date` or `time` input. */
export function isoValue(d: Date, components: "date" | "hourAndMinute" | "dateAndTime") {
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  const date = `${p(d.getFullYear(), 4)}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  const time = `${p(d.getHours())}:${p(d.getMinutes())}`;
  return components === "date" ? date : components === "hourAndMinute" ? time : `${date}T${time}`;
}
