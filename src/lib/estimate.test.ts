import { describe, expect, it } from "vitest";
import type { EstimateRule } from "./api/schemas/settings";
import { estimateFor, overlap, ruleFor } from "./estimate";

const rule = (values: Partial<EstimateRule> = {}): EstimateRule => ({ id: "a", version: 1, destination: "Fayoum", days: 3, minSize: 41, maxSize: 80, price: 1_000_000, status: "active", ...values });
const adjustments = { under30: 12, over80: -6, peak: 8, peakMonths: [3, 4], range: 5 };

describe("overlap", () => {
  it("needs the same destination and length", () => {
    expect(overlap(rule(), rule({ destination: " fayoum" }))).toBe(true);
    expect(overlap(rule(), rule({ destination: "Siwa" }))).toBe(false);
    expect(overlap(rule(), rule({ days: 2 }))).toBe(false);
  });
  it("counts both ends, any size and no upper limit", () => {
    expect(overlap(rule(), rule({ minSize: 80, maxSize: 90 }))).toBe(true);
    expect(overlap(rule(), rule({ minSize: 81, maxSize: null }))).toBe(false);
    expect(overlap(rule(), rule({ minSize: null, maxSize: null }))).toBe(true);
  });
});

describe("ruleFor", () => {
  it("prefers the rule for the size, and skips paused ones", () => {
    const any = rule({ id: "any", minSize: null, maxSize: null });
    expect(ruleFor([any, rule()], { destination: "Fayoum", days: 3, students: 60 })?.id).toBe("a");
    expect(ruleFor([any, rule({ status: "paused" })], { destination: "Fayoum", days: 3, students: 60 })?.id).toBe("any");
    expect(ruleFor([rule()], { destination: "Fayoum", days: 3, students: 20 })).toBeNull();
  });
});

describe("estimateFor", () => {
  it("adds the percentages before the range", () => {
    // 10,000 + 12% + 8% = 12,000, then 5% either side.
    expect(estimateFor(rule(), adjustments, { students: 20, month: 3 })).toMatchObject({ low: 1_140_000, high: 1_260_000 });
    expect(estimateFor(rule(), adjustments, { students: 90, month: 6 })).toMatchObject({ low: 893_000, high: 987_000 });
  });
  it("has no lines for a normal trip", () => expect(estimateFor(rule(), adjustments, { students: 30, month: 6 }).lines).toEqual([]));
});
