import { dateOrder, dayNumber, dayPeriods, fromDayNumber, monthNames, numeral, numeral2, sameDay, textWidth, uses12Hours, wheelDayText, wheelWeekdayText } from "./date";
import { WHEEL } from "./metrics";
import type { WheelColumn } from "./Wheel";

/** What each wheel's columns are: their rows and where their text sits, in the sim's layout rules. All are centered in the picker: `at` is measured from a 320 wide one. */
const { side: S, band: B } = WHEEL.font;
const offsetOf = (width: number) => (width - 320) / 2;
/** A number column: the box of two digits, right-aligned, starting at x. */
const numberBox = (x: number): Pick<WheelColumn, "x" | "width" | "align"> => ({ x: [x, x], width: [26.7, 29.67], align: "right" });
const centered = (center: number, wide: number[]): Pick<WheelColumn, "x" | "width" | "align"> => ({ x: [center - wide[0] / 2, center - wide[1] / 2], width: [wide[0], wide[1]], align: "center" });

const widest = (names: string[], size: number) => Math.max(...names.map((n) => textWidth(n, size)));

function hourColumn(locale: string, x: number): WheelColumn {
  const h12 = uses12Hours(locale);
  const n = h12 ? 12 : 24;
  const shown = (i: number) => {
    const v = ((i % n) + n) % n;
    return h12 ? (v === 0 ? 12 : v) : v;
  };
  return { id: "hour", loop: n, ...numberBox(x), label: "Hour", text: (i) => (h12 ? numeral(locale, shown(i)) : numeral2(locale, shown(i))), valueText: (i) => numeral(locale, shown(i)) };
}

const minuteColumn = (locale: string, center: number): WheelColumn => ({
  id: "minute",
  loop: 60,
  ...centered(center, [40, 40]),
  label: "Minute",
  text: (i) => numeral2(locale, ((i % 60) + 60) % 60),
  valueText: (i) => numeral(locale, ((i % 60) + 60) % 60),
});

const periodColumn = (locale: string, center: number): WheelColumn => {
  const names = dayPeriods(locale);
  return { id: "period", ...centered(center, [60, 60]), min: 0, max: 1, label: "AM or PM", text: (i) => names[i] ?? "", valueText: (i) => names[i] ?? "" };
};

/** `[.hourAndMinute]`, in a picker `width` wide. */
export function timeColumns(locale: string, width: number): WheelColumn[] {
  const o = offsetOf(width);
  const h12 = uses12Hours(locale);
  if (!h12) return [hourColumn(locale, 95 + o), minuteColumn(locale, 180.17 + o)];
  return [hourColumn(locale, 70 + o), minuteColumn(locale, 155.17 + o), periodColumn(locale, 217.5 + o)];
}

/** `[.date, .hourAndMinute]`: one column of days (index = the day's number). */
export function dateTimeColumns(locale: string, width: number, today: Date, min?: Date, max?: Date): WheelColumn[] {
  const o = offsetOf(width);
  const end = 141.33 + o;
  // The box a date's text starts in: as wide as a two-digit date.
  const sample = wheelDayText(locale, new Date(2026, 10, 12));
  const box = [textWidth(sample, S) || 67.33, textWidth(sample, B) || 75.33];
  const days: WheelColumn = {
    id: "day",
    x: [end - box[0], end - box[1]],
    width: box as [number, number],
    align: "left",
    label: "Day",
    min: min ? dayNumber(min) : undefined,
    max: max ? dayNumber(max) : undefined,
    lone: { index: dayNumber(today), end: 105.33 + o },
    before: (i) => (sameDay(fromDayNumber(i), today) ? "Today" : wheelWeekdayText(locale, fromDayNumber(i))),
    text: (i) => (sameDay(fromDayNumber(i), today) ? "" : wheelDayText(locale, fromDayNumber(i))),
    valueText: (i) => fromDayNumber(i).toLocaleDateString(locale, { dateStyle: "full" }),
  };
  const h12 = uses12Hours(locale);
  return h12 ? [days, hourColumn(locale, 152 + o), minuteColumn(locale, 227.17 + o), periodColumn(locale, 282.5 + o)] : [days, hourColumn(locale, 170 + o), minuteColumn(locale, 250 + o)];
}

/** `[.date]`: three columns, in the locale's order. `days`: the selected month's length, later days read gray. */
export function dateColumns(locale: string, width: number, days: number): WheelColumn[] {
  const o = offsetOf(width);
  const months = monthNames(locale);
  const wide = [widest(months, S), widest(months, B)];
  const center = 87.5 + o;
  const parts: Record<string, WheelColumn> = {
    month: { id: "month", loop: 12, x: [center - wide[0] / 2, center - wide[1] / 2], width: wide as [number, number], align: "left", label: "Month", text: (i) => months[((i % 12) + 12) % 12], valueText: (i) => months[((i % 12) + 12) % 12] },
    day: { id: "day", loop: 31, ...numberBox(165 + o), label: "Day", text: (i) => numeral(locale, ((i % 31) + 31) % 31 + 1), enabled: (i) => ((i % 31) + 31) % 31 < days, valueText: (i) => numeral(locale, ((i % 31) + 31) % 31 + 1) },
    year: { id: "year", ...centered(256.5 + o, [64, 64]), label: "Year", min: 1, max: 9999, text: (i) => numeral(locale, i), valueText: (i) => numeral(locale, i) },
  };
  const slots = [parts.month, parts.day, parts.year];
  const order = dateOrder(locale);
  const anchors = slots.map((s) => s);
  return order.map((name, k) => {
    const c = parts[name];
    if (order.join() === "month,day,year") return c;
    // Another order: the same three places, each column in the place of its turn.
    const shift = anchors[k].x[1] + anchors[k].width[1] / 2 - (c.x[1] + c.width[1] / 2);
    return { ...c, x: [c.x[0] + shift, c.x[1] + shift] as [number, number] };
  });
}

/** The calendar title's: month and year (indices: months since year 0, and the year). */
export function monthYearColumns(locale: string, width: number): WheelColumn[] {
  const o = (width - 314) / 2;
  const months = monthNames(locale);
  const name = (i: number) => months[((i % 12) + 12) % 12];
  return [
    { id: "month", x: [55 + o, 51 + o], width: [120, 130], align: "left", label: "Month", text: name, valueText: name },
    { id: "year", ...centered(226.7 + o, [64, 64]), label: "Year", min: 1, max: 9999, text: (i) => numeral(locale, i), valueText: (i) => numeral(locale, i) },
  ];
}

