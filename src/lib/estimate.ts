import type { Adjustments, EstimateRule } from "./api/schemas/settings";

type Scope = Pick<EstimateRule, "destination" | "days" | "minSize" | "maxSize">;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const from = (rule: Scope) => rule.minSize ?? 0;
const to = (rule: Scope) => rule.maxSize ?? Infinity;
const isAnySize = (rule: Scope) => rule.minSize === null && rule.maxSize === null;

/** Two rules that could both price the same trip. */
export const overlap = (a: Scope, b: Scope) => same(a.destination, b.destination) && a.days === b.days && from(a) <= to(b) && from(b) <= to(a);

/**
 * The rule that prices a trip. A rule for a size wins over one for any size, so "Any size" can be the
 * fallback, but the screen still warns, because the website has to agree on the same order.
 */
export function ruleFor(rules: readonly EstimateRule[], trip: { destination: string; days: number; students: number }): EstimateRule | null {
  const fits = rules.filter((rule) => rule.status === "active" && same(rule.destination, trip.destination) && rule.days === trip.days && from(rule) <= trip.students && trip.students <= to(rule));
  return fits.find((rule) => !isAnySize(rule)) ?? fits[0] ?? null;
}

const POUND = 100;
const toPound = (piastres: number) => Math.round(piastres / POUND) * POUND;

export interface EstimateLine {
  label: string;
  percent: number;
}

/** What a school sees for one student. The server works out the real one with the same rules. */
export function estimateFor(rule: EstimateRule, adjustments: Adjustments, trip: { students: number; month: number }): { low: number; high: number; lines: EstimateLine[] } {
  const lines: EstimateLine[] = [];
  if (trip.students < 30) lines.push({ label: "Under 30 students", percent: adjustments.under30 });
  if (trip.students > 80) lines.push({ label: "Over 80 students", percent: adjustments.over80 });
  if (adjustments.peakMonths.includes(trip.month)) lines.push({ label: "Peak month", percent: adjustments.peak });
  const percent = lines.reduce((sum, line) => sum + line.percent, 0);
  const middle = (rule.price * (100 + percent)) / 100;
  return { low: toPound((middle * (100 - adjustments.range)) / 100), high: toPound((middle * (100 + adjustments.range)) / 100), lines };
}
