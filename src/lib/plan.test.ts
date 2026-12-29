import { describe, expect, it } from "vitest";
import { exampleLateFee } from "./lateFee";
import { followPrice, planAmounts, planProblem, planRest } from "./plan";

const amount = (value: number) => ({ kind: "amount" as const, value });
const percent = (value: number) => ({ kind: "percent" as const, value });
const plan = (...items: [number, string | null][]) => items.map(([value, dueDate], i) => ({ id: String(i), label: "", kind: "amount" as const, value, dueDate }));

describe("installment plan", () => {
  it("adds up exactly when percentages do not divide evenly", () => {
    const parts = [percent(33.33), percent(33.33), percent(33.34)];
    for (const price of [14_500_01, 999_99, 1_00]) expect(planAmounts(price, parts).reduce((a, b) => a + b, 0)).toBe(price);
  });
  it("mixes amounts and percentages, and reports what is missing", () => {
    expect(planAmounts(10_000_00, [amount(4_000_00), percent(60)])).toEqual([4_000_00, 6_000_00]);
    expect(planRest(10_000_00, [amount(4_000_00), percent(50)])).toBe(1_000_00);
    // A real gap is never hidden as rounding.
    expect(planRest(10_000_00, [percent(50), percent(49)])).toBe(100_00);
  });
  it("follows a new price with the last fixed amount", () => {
    expect(followPrice(15_000, [amount(5_000), amount(9_000)])).toEqual([amount(5_000), amount(10_000)]);
    expect(followPrice(20_000, [percent(50), percent(50)])).toEqual([percent(50), percent(50)]);
    // Never below zero. The editor then asks for a new plan.
    expect(followPrice(4_000, [amount(5_000), amount(9_000)])).toEqual([amount(5_000), amount(9_000)]);
  });
  it("names the first problem", () => {
    const check = (installments: ReturnType<typeof plan>) => planProblem({ price: 300, installments, startDate: "2027-03-12" });
    expect(check(plan([100, null], [100, "2027-01-10"], [100, "2027-02-10"]))).toBeNull();
    expect(check(plan([300, null]))).toMatch(/at least one/);
    expect(check(plan([100, null], [100, "2027-01-10"]))).toBe("EGP 1 is missing to reach the trip price.");
    expect(check(plan([100, null], [100, "2027-02-10"], [100, "2027-02-10"]))).toMatch(/after the one before/);
    expect(check(plan([100, null], [200, "2027-03-12"]))).toMatch(/before departure/);
  });
});

describe("late fee example", () => {
  it("counts from the end of the grace days and stops at the cap", () => {
    const rule = { kind: "growing" as const, initial: 150, amount: 50, per: "day" as const, graceDays: 2, cap: 300 };
    expect([1, 2, 3, 4, 5, 6, 30].map((days) => exampleLateFee(rule, 5000, days))).toEqual([0, 0, 150, 200, 250, 300, 300]);
    expect(exampleLateFee({ ...rule, per: "week", graceDays: 0, cap: null }, 5000, 8)).toBe(200);
    expect(exampleLateFee({ kind: "percentage", percent: 5, graceDays: 0, cap: null }, 5000, 1)).toBe(250);
  });
});
