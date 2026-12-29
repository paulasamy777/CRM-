import type { QuoteInput, QuoteInstallment } from "@/lib/api/schemas/request";
import { addDays, cairoDate, formatDate } from "@/lib/dates";
import { formatAmount, formatEgp, type Piastres } from "@/lib/money";

const STEP = 5_000;
const MAX = 6;
export const PLAN_SIZES = Array.from({ length: MAX }, (_, i) => i + 1);

/** Equal parts rounded to EGP 50, with the rest on the last one, so it always adds up. */
export function splitPlan(price: Piastres, count: number, before: readonly QuoteInstallment[] = []): QuoteInstallment[] {
  const part = Math.floor(price / count / STEP) * STEP;
  return Array.from({ length: count }, (_, i) => ({
    label: i === 0 ? (count === 1 ? "Full payment" : "Deposit") : `Installment ${i + 1}`,
    dueDate: i === 0 ? null : (before[i]?.dueDate ?? addDays(before[i - 1]?.dueDate ?? cairoDate(), 30 * (before[i - 1]?.dueDate ? 1 : i))),
    amount: i === count - 1 ? price - part * (count - 1) : part,
  }));
}

/** A new price changes only the last installment, unless that would leave nothing for it. */
export function fitPlan(price: Piastres, plan: readonly QuoteInstallment[]): QuoteInstallment[] {
  const others = plan.slice(0, -1).reduce((sum, item) => sum + item.amount, 0);
  if (price <= others) return splitPlan(price, plan.length, plan);
  return plan.map((item, index) => (index === plan.length - 1 ? { ...item, amount: price - others } : item));
}

/** "EGP 5,000 at booking, 5,000 on 15 Jan 2027" */
export const describePlan = (plan: readonly QuoteInstallment[]) =>
  plan.map((item, index) => (index === 0 ? `${formatEgp(item.amount)} at booking` : `${formatAmount(item.amount)} on ${item.dueDate ? formatDate(item.dueDate) : "a date to pick"}`)).join(", ");

export type QuoteErrors = Partial<Record<"pricePerStudent" | "students" | "validUntil" | "installments" | "days", string>>;

export function checkQuote(quote: QuoteInput, today = cairoDate()): QuoteErrors {
  const errors: QuoteErrors = {};
  if (quote.pricePerStudent <= 0) errors.pricePerStudent = "Enter a price";
  if (quote.students <= 0) errors.students = "Enter how many";
  if (!quote.validUntil || quote.validUntil < today) errors.validUntil = "Pick a day from today on";
  const gap = quote.pricePerStudent - quote.installments.reduce((sum, item) => sum + item.amount, 0);
  const dates = quote.installments.slice(1).map((item) => item.dueDate);
  if (gap !== 0) errors.installments = `The plan is ${formatEgp(Math.abs(gap))} ${gap > 0 ? "less" : "more"} than the price`;
  else if (quote.installments.some((item) => item.amount <= 0)) errors.installments = "Every installment needs an amount";
  else if (dates.some((date) => !date)) errors.installments = "Every installment after the first needs a date";
  else if (dates.some((date, index) => index > 0 && date! <= dates[index - 1]!)) errors.installments = "The dates must go forward";
  if (quote.days.length === 0) errors.days = "Add at least one day";
  return errors;
}
