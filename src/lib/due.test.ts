import { describe, expect, it } from "vitest";
import { describeDue, greeting } from "./due";

const now = new Date("2026-12-28T10:00:00+02:00");

describe("describeDue", () => {
  it("counts a reply down, then says how late it is", () => {
    expect(describeDue({ due: "reply", dueAt: "2026-12-28T10:12:00+02:00" }, now)).toEqual({ text: "Reply due in 12 min", tone: "danger" });
    expect(describeDue({ due: "reply", dueAt: "2026-12-28T12:30:00+02:00" }, now)).toEqual({ text: "Reply due in 2 h 30 min", tone: "warning" });
    expect(describeDue({ due: "reply", dueAt: "2026-12-28T09:00:00+02:00" }, now)).toEqual({ text: "Reply 1 h late", tone: "danger" });
  });
  it("uses the Cairo day", () => {
    expect(describeDue({ due: "day", dueAt: "2026-12-28T23:30:00+02:00" }, now)).toEqual({ text: "Today" });
    expect(describeDue({ due: "day", dueAt: "2026-12-29T22:30:00Z" }, now)).toEqual({ text: "Wed 30 Dec" });
    expect(describeDue({ due: "overdue", dueAt: "2026-12-26T12:00:00+02:00" }, now)).toEqual({ text: "Overdue since Sat 26 Dec", tone: "danger" });
  });
  it("greets by the Cairo clock", () => {
    expect(greeting(now)).toBe("Good morning");
    expect(greeting(new Date("2026-12-28T10:30:00Z"))).toBe("Good afternoon");
    expect(greeting(new Date("2026-12-28T23:00:00Z"))).toBe("Good evening");
  });
});
