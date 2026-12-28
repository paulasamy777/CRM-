import { addDays, cairoDate, formatDate, formatShortDate, type IsoDate } from "./dates";

/** "" is all time. A preset keeps its name, so a saved "last 30 days" stays the last 30 days (design 8.2). */
export type RangePreset = "" | "today" | "7d" | "30d" | "month";

export const RANGE_PRESETS: { value: RangePreset; label: string }[] = [
  { value: "", label: "All" },
  { value: "today", label: "Today" },
  { value: "7d", label: "7d" },
  { value: "30d", label: "30d" },
  { value: "month", label: "This month" },
];
const LONG_LABELS: Record<RangePreset, string> = { "": "All time", today: "Today", "7d": "Last 7 days", "30d": "Last 30 days", month: "This month" };

const isPreset = (value: string): value is RangePreset => Object.hasOwn(LONG_LABELS, value);
const isRealDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().startsWith(date);

/** Both ends are included, as Cairo calendar days. */
export interface DateSpan {
  from: IsoDate;
  to: IsoDate;
}

export const customRange = ({ from, to }: DateSpan) => `${from}..${to}`;

function parseCustom(value: string): DateSpan | null {
  const [from, to, ...rest] = value.split("..");
  return to && rest.length === 0 && isRealDate(from) && isRealDate(to) && from <= to ? { from, to } : null;
}

/** Anything unreadable in a link counts as all time, never as an error. */
export const cleanRange = (value: string | null | undefined): string => (value && (isPreset(value) || parseCustom(value)) ? value : "");

/** The days a range covers now, or null for all time. */
export function rangeDays(value: string, today: IsoDate = cairoDate()): DateSpan | null {
  if (value === "today") return { from: today, to: today };
  if (value === "7d") return { from: addDays(today, -6), to: today };
  if (value === "30d") return { from: addDays(today, -29), to: today };
  if (value === "month") {
    const from = `${today.slice(0, 8)}01`;
    return { from, to: addDays(`${addDays(from, 31).slice(0, 8)}01`, -1) };
  }
  return parseCustom(value);
}

export function rangeLabel(value: string): string {
  if (isPreset(value)) return LONG_LABELS[value];
  const days = parseCustom(value);
  if (!days) return LONG_LABELS[""];
  if (days.from === days.to) return formatDate(days.from);
  const sameYear = days.from.slice(0, 4) === days.to.slice(0, 4);
  return `${sameYear ? formatShortDate(days.from) : formatDate(days.from)} – ${formatDate(days.to)}`;
}
