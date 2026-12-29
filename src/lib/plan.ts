import type { PlanInstallment, Trip } from "./api/schemas/trip";
import { formatEgp, type Piastres } from "./money";

type Part = Pick<PlanInstallment, "kind" | "value">;

/**
 * What each installment comes to, in piastres. Percentages rarely divide evenly, so when they fill
 * the price, the last one takes the piastres that rounding left over and the sum stays exact (DSH-84).
 */
export function planAmounts(price: Piastres, parts: readonly Part[]): Piastres[] {
  const amounts = parts.map(({ kind, value }) => (kind === "amount" ? value : Math.round((price * value) / 100)));
  const last = parts.findLastIndex((part) => part.kind === "percent");
  const rest = price - amounts.reduce((sum, amount) => sum + amount, 0);
  if (last >= 0 && Math.abs(rest) < parts.length) amounts[last] += rest;
  return amounts;
}

export const planRest = (price: Piastres, parts: readonly Part[]): Piastres => price - planAmounts(price, parts).reduce((sum, amount) => sum + amount, 0);

/** After a new price, the difference goes to the last installment that has a fixed amount, so the plan still adds up. */
export function followPrice<T extends Part>(price: Piastres, parts: readonly T[]): T[] {
  const last = parts.findLastIndex((part) => part.kind === "amount");
  const rest = planRest(price, parts);
  if (last < 0 || rest === 0 || parts[last].value + rest <= 0) return [...parts];
  return parts.map((part, index) => (index === last ? { ...part, value: part.value + rest } : part));
}

/** What is wrong with a plan, or null. */
export function planProblem({ price, installments, startDate }: { price: Piastres; installments: readonly PlanInstallment[]; startDate: string }): string | null {
  if (installments.length < 2) return "Add at least one installment after the first payment.";
  if (planAmounts(price, installments).some((amount) => amount <= 0)) return "Every installment needs an amount above zero.";
  const rest = planRest(price, installments);
  if (rest !== 0) return rest > 0 ? `${formatEgp(rest)} is missing to reach the trip price.` : `${formatEgp(-rest)} more than the trip price.`;
  const dates = installments.slice(1).map((item) => item.dueDate);
  if (dates.some((date) => !date)) return "Pick a due date for every installment.";
  if (dates.some((date, index) => index > 0 && date! <= dates[index - 1]!)) return "Every due date must come after the one before it.";
  if (dates.at(-1)! >= startDate) return "The last due date must come before departure.";
  return null;
}

/** "EGP 5,000, then 2 installments" or the whole price. */
export function describeToBook({ pricing, payments }: Pick<Trip, "pricing" | "payments">): string {
  if (!payments.deposit || payments.installments.length < 2) return `${formatEgp(pricing.price)}, in full`;
  const later = payments.installments.length - 1;
  return `${formatEgp(planAmounts(pricing.price, payments.installments)[0])}, then ${later === 1 ? "1 installment" : `${later} installments`}`;
}
