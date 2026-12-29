import { describe, expect, it } from "vitest";
import type { QuoteInput } from "@/lib/api/schemas/request";
import { checkQuote, fitPlan, splitPlan } from "./plan";

const total = (plan: { amount: number }[]) => plan.reduce((sum, item) => sum + item.amount, 0);

describe("quote plan", () => {
  it("always adds up to the price", () => {
    for (const price of [1_450_000, 1_000_050, 99_999]) for (const count of [1, 2, 3, 6]) expect(total(splitPlan(price, count))).toBe(price);
  });
  it("puts a new price on the last installment and splits again when it does not fit", () => {
    const plan = splitPlan(1_450_000, 3);
    const higher = fitPlan(1_500_000, plan);
    expect(higher.slice(0, 2)).toEqual(plan.slice(0, 2));
    expect(total(higher)).toBe(1_500_000);
    const lower = fitPlan(300_000, plan);
    expect(total(lower)).toBe(300_000);
    expect(lower.every((item) => item.amount > 0)).toBe(true);
  });
  it("names what is wrong with a quote", () => {
    const good: QuoteInput = {
      pricePerStudent: 300_000,
      students: 20,
      freeTeacherSeats: 2,
      validUntil: "2027-01-10",
      installments: [
        { label: "Deposit", dueDate: null, amount: 100_000 },
        { label: "Installment 2", dueDate: "2027-02-01", amount: 100_000 },
        { label: "Installment 3", dueDate: "2027-03-01", amount: 100_000 },
      ],
      extras: [],
      days: [{ id: "1", title: "Go", stops: [], meals: [], overnight: null }],
    };
    const check = (changes: Partial<QuoteInput>) => checkQuote({ ...good, ...changes }, "2026-12-29");
    expect(check({})).toEqual({});
    expect(check({ pricePerStudent: 310_000 }).installments).toBe("The plan is EGP 100 less than the price");
    expect(check({ validUntil: "2026-12-28" })).toHaveProperty("validUntil");
    expect(check({ installments: good.installments.map((item) => ({ ...item, dueDate: item.dueDate && "2027-02-01" })) }).installments).toBe("The dates must go forward");
    expect(check({ days: [] })).toHaveProperty("days");
  });
});
