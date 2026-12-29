import type { EstimateRule } from "@/lib/api/schemas/settings";

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const list = new Intl.ListFormat("en-GB");

export const describeMonths = (months: readonly number[]) => list.format(months.map((month) => MONTHS[month - 1]));

export const describeLength = (days: number) => (days === 1 ? "Day trip" : `${days} days, ${days === 2 ? "1 night" : `${days - 1} nights`}`);

export function describeSize({ minSize, maxSize }: Pick<EstimateRule, "minSize" | "maxSize">): string {
  if (minSize === null && maxSize === null) return "Any size";
  if (maxSize === null) return `${minSize} students or more`;
  return minSize === null ? `Up to ${maxSize} students` : `${minSize} – ${maxSize} students`;
}
