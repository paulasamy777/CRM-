/** A calendar date such as "2027-03-12". It is not a moment, so it never moves between time zones. */
export type IsoDate = string;
/** A moment, with its offset, such as "2027-03-12T07:00:00+02:00". */
export type IsoDateTime = string;

export const CAIRO = "Africa/Cairo";

const utc = (date: IsoDate) => new Date(`${date}T00:00:00Z`);
const format = (options: Intl.DateTimeFormatOptions, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { ...options, timeZone });

const dateFull = format({ day: "numeric", month: "short", year: "numeric" }, "UTC");
const dateShort = format({ day: "numeric", month: "short" }, "UTC");
const dateWeekday = format({ weekday: "short", day: "numeric", month: "short", year: "numeric" }, "UTC");
const momentDate = format({ day: "numeric", month: "short", year: "numeric" }, CAIRO);
const momentTime = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: CAIRO });
const cairoParts = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZone: CAIRO,
});

/** "12 Mar 2027" */
export const formatDate = (date: IsoDate) => dateFull.format(utc(date));
/** "12 Mar" */
export const formatShortDate = (date: IsoDate) => dateShort.format(utc(date));
/** "Fri 12 Mar 2027". The weekday always comes from the date itself. */
export const formatWeekday = (date: IsoDate) => dateWeekday.format(utc(date)).replace(",", "");

/** "12 – 14 Mar 2027", or "30 Dec 2026 – 2 Jan 2027" */
export function formatDateRange(start: IsoDate, end: IsoDate): string {
  if (start === end) return formatDate(start);
  const first = start.slice(0, 4) !== end.slice(0, 4) ? formatDate(start) : start.slice(0, 7) !== end.slice(0, 7) ? formatShortDate(start) : Number(start.slice(8));
  return `${first} – ${formatDate(end)}`;
}

/** "7:05 PM" in Cairo */
export const formatTime = (moment: IsoDateTime) => momentTime.format(new Date(moment)).replace("\u202f", " ");
/** "12 Mar 2027, 7:05 PM" in Cairo */
export const formatDateTime = (moment: IsoDateTime) => `${momentDate.format(new Date(moment))}, ${formatTime(moment)}`;

/** The Cairo wall clock at a moment, as "2027-03-12T07:05:00". */
function cairoClock(moment: Date): string {
  const part = Object.fromEntries(cairoParts.formatToParts(moment).map((p) => [p.type, p.value]));
  return `${part.year}-${part.month}-${part.day}T${part.hour}:${part.minute}:${part.second}`;
}

/** The calendar date in Cairo at a moment. */
export const cairoDate = (moment: Date = new Date()): IsoDate => cairoClock(moment).slice(0, 10);

/** For <input type="datetime-local">: "2027-03-12T07:05" on the Cairo clock. */
export const toCairoInput = (moment: IsoDateTime) => cairoClock(new Date(moment)).slice(0, 16);

/**
 * A Cairo wall-clock time to a moment with the right offset. Egypt has summer time, so the
 * offset is looked up for that day and never assumed.
 */
export function fromCairoInput(local: string): IsoDateTime {
  const asUtc = Date.parse(`${local}:00Z`);
  let offset = 0;
  // The second pass settles times close to a clock change.
  for (let pass = 0; pass < 2; pass++) {
    const moment = new Date(asUtc - offset);
    offset = Date.parse(`${cairoClock(moment)}Z`) - moment.getTime();
  }
  const minutes = offset / 60_000;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${local}:00+${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const next = utc(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

/** Whole calendar days from one date to another. Negative when `to` is earlier. */
export const daysBetween = (from: IsoDate, to: IsoDate) => Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000);

/** "in 12 min", "in 5 h", "3 h ago", "2 days ago" */
export function formatRelative(moment: IsoDateTime, now: Date = new Date()): string {
  const minutes = Math.round((Date.parse(moment) - now.getTime()) / 60_000);
  const size = Math.abs(minutes);
  if (size < 1) return "now";
  const text =
    size < 60
      ? `${size} min`
      : size < 48 * 60
        ? `${Math.floor(size / 60)} h`
        : `${Math.floor(size / (24 * 60))} days`;
  return minutes > 0 ? `in ${text}` : `${text} ago`;
}
