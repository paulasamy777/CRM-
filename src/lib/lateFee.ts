import type { LateFeeRule } from "./api/schemas/trip";
import { formatEgp, type Piastres } from "./money";

/** What a payment costs on top when it is this many days late (DSH-85). The server charges it, and the editor shows it as an example. */
export function lateFeeFor(rule: LateFeeRule, amount: Piastres, daysLate: number): Piastres {
  if (rule.kind === "none" || daysLate <= rule.graceDays) return 0;
  if (rule.kind === "fixed") return rule.amount;
  const days = daysLate - rule.graceDays;
  const fee = rule.kind === "percentage" ? Math.round((amount * rule.percent) / 100) : rule.initial + rule.amount * (rule.per === "day" ? days - 1 : Math.floor((days - 1) / 7));
  return rule.cap === null ? fee : Math.min(fee, rule.cap);
}

export function describeLateFee(rule: LateFeeRule): { text: string; detail: string | null } {
  if (rule.kind === "none") return { text: "No late fee", detail: null };
  const text = {
    fixed: () => (rule.kind === "fixed" ? formatEgp(rule.amount) : ""),
    percentage: () => (rule.kind === "percentage" ? `${rule.percent}% of the installment` : ""),
    growing: () => (rule.kind === "growing" ? `${formatEgp(rule.initial)}, then ${formatEgp(rule.amount)} a ${rule.per}` : ""),
  }[rule.kind]();
  const detail = [
    rule.graceDays ? `Starts after ${rule.graceDays === 1 ? "1 day" : `${rule.graceDays} days`}` : "Starts the day after the due date",
    rule.kind !== "fixed" && rule.cap !== null ? `up to ${formatEgp(rule.cap)}` : null,
  ];
  return { text, detail: detail.filter(Boolean).join(", ") };
}
