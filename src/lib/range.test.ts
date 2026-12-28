import { describe, expect, it } from "vitest";
import { cleanRange, rangeDays, rangeLabel } from "./range";

describe("date range", () => {
  it("counts today as one of the days", () => {
    expect(rangeDays("today", "2027-03-01")).toEqual({ from: "2027-03-01", to: "2027-03-01" });
    expect(rangeDays("7d", "2027-03-01")).toEqual({ from: "2027-02-23", to: "2027-03-01" });
    expect(rangeDays("30d", "2027-03-01")).toEqual({ from: "2027-01-31", to: "2027-03-01" });
  });
  it("covers the whole calendar month, also in a leap year", () => {
    expect(rangeDays("month", "2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(rangeDays("month", "2027-12-31")).toEqual({ from: "2027-12-01", to: "2027-12-31" });
  });
  it("reads a custom range and ignores a broken one", () => {
    expect(rangeDays(cleanRange("2027-01-01..2027-01-31"))).toEqual({ from: "2027-01-01", to: "2027-01-31" });
    for (const bad of ["2027-02-01..2027-01-01", "2027-02-30..2027-03-01", "soon", "2027-01-01", "constructor", null]) expect(cleanRange(bad)).toBe("");
  });
  it("has a label people can read", () => {
    expect(rangeLabel("30d")).toBe("Last 30 days");
    expect(rangeLabel("2026-12-20..2027-01-05")).toBe("20 Dec 2026 – 5 Jan 2027");
    expect(rangeLabel("2027-01-01..2027-01-31")).toBe("1 Jan – 31 Jan 2027");
  });
});
