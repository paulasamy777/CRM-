import { describe, expect, it } from "vitest";
import { describeTiers, tierFor } from "./tiers";

const tiers = [
  { minDays: 14, percent: 25 },
  { minDays: 61, percent: 90 },
  { minDays: 0, percent: 0 },
  { minDays: 30, percent: 50 },
];

describe("refund tiers", () => {
  it("gives a boundary day to the tier that names it", () => {
    const percent = (days: number) => tierFor(tiers, days)?.percent;
    expect([75, 61, 60, 30, 29, 14, 13, 0].map(percent)).toEqual([90, 90, 50, 50, 25, 25, 0, 0]);
    expect(tierFor(tiers, -1)).toBeNull();
  });
  it("names every tier without gaps", () => {
    expect(describeTiers(tiers).map((item) => item.label)).toEqual(["More than 60 days before", "30 to 60 days before", "14 to 29 days before", "Less than 14 days before"]);
    expect(describeTiers([{ minDays: 0, percent: 100 }])[0].label).toBe("Any time before");
  });
});
