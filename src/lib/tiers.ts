import type { RefundTier } from "./api/schemas/trip";

const sorted = (tiers: readonly RefundTier[]) => tiers.toSorted((a, b) => b.minDays - a.minDays);

/**
 * The tier for a cancellation this many days before departure. A tier starts on its own day, so the
 * boundary day belongs to it: with 61, 30 and 14, day 60 and day 30 both give the second tier (design 10.4).
 */
export const tierFor = (tiers: readonly RefundTier[], daysBefore: number): RefundTier | null => sorted(tiers).find((tier) => daysBefore >= tier.minDays) ?? null;

/** "More than 60 days before", "30 to 60 days before", "Less than 14 days before" */
export function describeTiers(tiers: readonly RefundTier[]): { tier: RefundTier; label: string }[] {
  const list = sorted(tiers);
  return list.map((tier, index) => {
    const longer = list[index - 1];
    if (!longer) return { tier, label: tier.minDays > 0 ? `More than ${tier.minDays - 1} days before` : "Any time before" };
    if (tier.minDays === 0) return { tier, label: `Less than ${longer.minDays} days before` };
    return { tier, label: `${tier.minDays} to ${longer.minDays - 1} days before` };
  });
}
