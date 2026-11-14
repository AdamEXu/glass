/** Dates through Intl: names, first weekday, order of a wheel's columns, 12 or 24 hours. */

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

/** Upper-case short names, Sunday first; a new formatter per call is the slow part of Intl. */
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

const pillDate = memo((locale) => new Intl.DateTimeFormat(locale, { dateStyle: "medium" }));
const pillTime = memo((locale) => new Intl.DateTimeFormat(locale, { timeStyle: "short" }));
/** What the pills read: "Nov 12, 2026", "9:41 AM" (a thin space before AM, 63.3 wide as iOS's; Chrome's Intl gives a plain one). */
export const pillDateText = (locale: string, d: Date) => pillDate(locale).format(d);
export const pillTimeText = (locale: string, d: Date) => pillTime(locale).format(d).replace(/[\u202f\u00a0 ](?=[^\d\s]+$)/, "\u2009");

const wheelDay = memo((locale) => new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }));
const wheelWeekday = memo((locale) => new Intl.DateTimeFormat(locale, { weekday: "short" }));
export const wheelDayText = (locale: string, d: Date) => wheelDay(locale).format(d);
export const wheelWeekdayText = (locale: string, d: Date) => wheelWeekday(locale).format(d);

/** The order of month, day and year in the locale. */
export const dateOrder = memo((locale) =>
  new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", day: "numeric" })
    .formatToParts(new Date(2023, 5, 15))
    .map((p) => p.type)
    .filter((t) => t === "month" || t === "day" || t === "year") as ("month" | "day" | "year")[],
);

let measurer: CanvasRenderingContext2D | null = null;
/** Width in Inter at a size: columns are laid out by their widest text. */
export const textWidth = (text: string, size: number) => {
  measurer ??= document.createElement("canvas").getContext("2d");
  if (!measurer) return text.length * size * 0.55;
  measurer.font = `400 ${size}px Inter, sans-serif`;
  return measurer.measureText(text).width;
};
