import { expect, it } from "vitest";
import { bookingStatus, paymentStatus } from "./statuses";

it("shows a held booking with an unsigned slip as pending permission", () => {
  expect(bookingStatus("held", "awaiting_guardian")).toBe("pending_permission");
  expect(bookingStatus("held", "signed")).toBe("held");
  expect(bookingStatus("cancelled", "awaiting_guardian")).toBe("cancelled");
});

it("puts overdue before everything else", () => {
  expect(paymentStatus({ paid: 2, total: 3, overdue: true }).label).toBe("Overdue");
  expect(paymentStatus({ paid: 3, total: 3, overdue: false }).label).toBe("Paid in full");
  expect(paymentStatus({ paid: 1, total: 3, overdue: false }).label).toBe("1 of 3 paid");
});
