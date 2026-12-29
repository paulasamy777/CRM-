import { describe, expect, it } from "vitest";
import {
  addDays,
  cairoDate,
  daysBetween,
  formatDateRange,
  formatDateTime,
  formatRelative,
  formatWeekday,
  fromCairoInput,
  toCairoInput,
} from "./dates";
import { formatEgp, parseEgp } from "./money";
import { formatPhone, parseEgyptianMobile } from "./phone";

describe("money", () => {
  it("shows piastres only when there are some", () => {
    expect(formatEgp(1_450_000)).toBe("EGP 14,500");
    expect(formatEgp(66_950)).toBe("EGP 669.50");
    expect(formatEgp(-5_000)).toBe("-EGP 50");
  });

  it("refuses a float", () => {
    expect(() => formatEgp(10.5)).toThrow();
  });

  it("reads what people type without rounding", () => {
    expect(parseEgp("14,500")).toBe(1_450_000);
    expect(parseEgp("0.29")).toBe(29);
    expect(parseEgp("1.1")).toBe(110);
    expect(parseEgp("4.")).toBe(400);
    for (const bad of ["", "abc", "-5", "1.234", "1e3"]) expect(parseEgp(bad)).toBeNull();
  });
});

describe("dates", () => {
  it("works out the weekday from the date", () => {
    expect(formatWeekday("2027-03-12")).toBe("Fri 12 Mar 2027");
  });

  it("shortens ranges inside one month", () => {
    expect(formatDateRange("2027-03-12", "2027-03-14")).toBe("12 – 14 Mar 2027");
    expect(formatDateRange("2027-03-30", "2027-04-02")).toBe("30 Mar – 2 Apr 2027");
    expect(formatDateRange("2027-03-30", "2027-03-30")).toBe("30 Mar 2027");
    expect(formatDateRange("2026-12-30", "2027-01-02")).toBe("30 Dec 2026 – 2 Jan 2027");
  });

  it("shows moments in Cairo time, in winter and in summer time", () => {
    expect(formatDateTime("2027-01-15T10:00:00Z")).toBe("15 Jan 2027, 12:00 PM");
    expect(formatDateTime("2027-07-15T10:00:00Z")).toBe("15 Jul 2027, 1:00 PM");
    expect(cairoDate(new Date("2027-01-15T22:30:00Z"))).toBe("2027-01-16");
  });

  it("gives a Cairo time the offset of its own day", () => {
    expect(fromCairoInput("2027-01-15T12:00")).toBe("2027-01-15T12:00:00+02:00");
    expect(fromCairoInput("2027-07-15T12:00")).toBe("2027-07-15T12:00:00+03:00");
    expect(toCairoInput("2027-07-15T09:00:00Z")).toBe("2027-07-15T12:00");
  });

  it("counts calendar days across a clock change", () => {
    expect(daysBetween("2027-04-01", "2027-05-01")).toBe(30);
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  });

  it("describes how far away a moment is", () => {
    const now = new Date("2027-01-15T10:00:00Z");
    expect(formatRelative("2027-01-15T10:12:00Z", now)).toBe("in 12 min");
    expect(formatRelative("2027-01-15T07:00:00Z", now)).toBe("3 h ago");
    expect(formatRelative("2027-01-12T10:00:00Z", now)).toBe("3 days ago");
  });
});

describe("phones", () => {
  it("accepts local and international forms", () => {
    for (const text of ["01001234567", "+20 100 123 4567", "0020-100-1234567"]) {
      expect(parseEgyptianMobile(text)).toBe("+201001234567");
    }
    expect(parseEgyptianMobile("0221234567")).toBeNull();
    expect(formatPhone("+201001234567")).toBe("0100 123 4567");
  });
});
