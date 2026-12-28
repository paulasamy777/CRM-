import { describe, expect, it } from "vitest";
import { safeNext, signInHref } from "./next";

describe("safeNext", () => {
  it("keeps a path on this site with its filters", () => {
    expect(safeNext("/bookings?view=overdue&page=2")).toBe("/bookings?view=overdue&page=2");
  });
  it.each(["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "javascript:alert(1)", "bookings", "/sign-in?next=/x", "/api/admin/me", "", null, undefined, ["/a", "/b"]])(
    "sends %j to Today",
    (next) => expect(safeNext(next as string)).toBe("/today"),
  );
  it("builds a sign-in link that remembers the page", () => {
    expect(signInHref("/bookings?q=a b")).toBe("/sign-in?next=%2Fbookings%3Fq%3Da%2520b");
    expect(signInHref("/today")).toBe("/sign-in");
  });
});
