import { formatEgp } from "../../money";
import type { AdminApi } from "../http";
import type { PermissionKey } from "../../auth/permissions";
import type { InstallmentRow, PaymentIssue, Receipt } from "../schemas/payment";
import { findBooking, installmentStatus, toBookingDetail } from "./bookings";
import { addHistory, codeOf, db, familyOf, newId, tripOf, type BookingRecord, type InstallmentRecord, type IssueRecord, type PaymentRecord, type ReceiptRecord } from "./db";
import { day, now } from "./db/clock";
import { invalid, listRows, mustFind, respond } from "./runtime";
import { currentMockStaff } from "./session";

const METHODS = { instapay: "InstaPay", cash: "Cash", manual: "Manual correction", card: "Card" };

/** A repeated key gives the first answer again, so a double tap or a retry never pays twice. */
const usedKeys = new Set<string>();

const bookingRef = (booking: BookingRecord) => ({
  bookingId: booking.id,
  code: codeOf(booking),
  travellerName: booking.traveller.name,
  bookerName: familyOf(booking).name,
  tripName: tripOf(booking).basics.name,
});
const bookingOf = (id: string) => db().bookings.find((booking) => booking.id === id)!;

function installmentRows(): (InstallmentRow & { tripId: string })[] {
  const can = (key: PermissionKey) => currentMockStaff().permissions.includes(key);
  return db()
    .bookings.filter((booking) => booking.status === "confirmed" || booking.status === "held")
    .flatMap((booking) => {
      const next = booking.installments.find((item) => !item.paidAt);
      const isBlocked = booking.permission.status.startsWith("awaiting");
      return booking.installments.map((item) => {
        const payment = db().payments.find((entry) => entry.installmentId === item.id);
        return {
          ...bookingRef(booking),
          tripId: booking.tripId,
          id: item.id,
          label: item.label,
          amount: item.amount,
          lateFee: item.lateFee,
          dueDate: item.dueDate,
          status: installmentStatus(item, booking),
          method: payment?.method ?? null,
          receivedAt: payment?.receivedAt ?? null,
          ...(can("finance.view") && payment ? { cardFee: payment.cardFee, charged: payment.amount + payment.cardFee } : {}),
          allowedActions: [
            ...(item === next && !isBlocked && can("payments.record") ? (["record_payment"] as const) : []),
            ...(item.lateFee > 0 && can("payments.waive") ? (["waive_late_fee"] as const) : []),
            ...(item === next && booking.status === "confirmed" && can("bookings.manage") ? (["remind"] as const) : []),
          ],
        };
      });
    });
}

function toReceipt(record: ReceiptRecord): Receipt {
  const { bookingId, installmentId, ...rest } = record;
  const booking = bookingOf(bookingId);
  const item = booking.installments.find((row) => row.id === installmentId)!;
  return { ...rest, ...bookingRef(booking), label: item.label, expected: item.amount + item.lateFee, file: { url: "/images/mock/receipt.svg", kind: "image" } };
}

const toIssue = ({ bookingId, ...rest }: IssueRecord): PaymentIssue => ({ ...rest, ...bookingRef(bookingOf(bookingId)) });

/** Marks the next installment as paid. */
function pay(booking: BookingRecord, next: InstallmentRecord, payment: Pick<PaymentRecord, "method" | "amount" | "receivedAt" | "note">) {
  next.paidAt = payment.receivedAt;
  db().payments.push({ ...payment, id: newId("pay"), bookingId: booking.id, installmentId: next.id, cardFee: 0, recordedBy: currentMockStaff().user.name });
  addHistory(booking, { action: `${METHODS[payment.method]} payment recorded`, after: `${formatEgp(payment.amount)} for ${next.label.toLowerCase()}`, reason: payment.note });
  if (booking.status === "held") {
    addHistory(booking, { action: "Status", before: "Held", after: "Confirmed", reason: "First payment received" });
    booking.status = "confirmed";
    booking.holdExpiresAt = null;
  }
}

export const paymentsMock: AdminApi["payments"] = {
  list: (params, signal) =>
    respond(
      () => {
        const { rows, ...page } = listRows(installmentRows(), params, {
          search: (row) => [row.travellerName, row.bookerName, row.code],
          filters: { trip: (row, value) => row.tripId === value, method: (row, value) => row.method === value },
          views: { all: () => true, overdue: (row) => row.status === "overdue", due: (row) => row.status === "due" || row.status === "upcoming", paid: (row) => row.status === "paid" },
          sorts: { name: (row) => row.travellerName, trip: (row) => row.tripName, due: (row) => row.dueDate, amount: (row) => row.amount, received: (row) => row.receivedAt },
          defaultSort: "due",
          // The due date for unpaid ones, the day the money came for paid ones (design 8.2).
          date: (row) => row.receivedAt ?? row.dueDate,
          totals: { amount: (row) => row.amount, lateFee: (row) => row.lateFee, cardFee: (row) => row.cardFee ?? 0 },
        });
        return { ...page, rows: rows.map(({ tripId: _tripId, ...row }) => row) };
      },
      { signal },
    ),
  counts: (signal) =>
    respond(
      () => ({
        receipts: db().receipts.filter((item) => item.status === "waiting").length,
        issues: db().issues.filter((item) => item.status === "open").length,
        cancellations: db().cancellations.filter((item) => item.status === "requested" || item.status === "failed").length,
      }),
      { signal },
    ),
  receipts: (params, signal) =>
    respond(
      () =>
        listRows(db().receipts.map(toReceipt), params, {
          search: (row) => [row.travellerName, row.bookerName, row.code, row.reference],
          views: { waiting: (row) => row.status === "waiting", accepted: (row) => row.status === "accepted", rejected: (row) => row.status === "rejected" },
          sorts: { name: (row) => row.travellerName, sent: (row) => row.submittedAt },
          defaultSort: "sent",
          date: (row) => row.submittedAt,
        }),
      { signal },
    ),
  acceptReceipt: (id, key) =>
    respond(
      () => {
        if (usedKeys.has(key)) return undefined;
        const receipt = mustFind(db().receipts, id, "this receipt");
        if (receipt.status !== "waiting") throw invalid("Someone has already reviewed this receipt.");
        const booking = bookingOf(receipt.bookingId);
        const next = booking.installments.find((item) => !item.paidAt);
        if (next?.id !== receipt.installmentId) throw invalid("This installment is already paid.");
        pay(booking, next, { method: "instapay", amount: next.amount + next.lateFee, receivedAt: now(), note: receipt.reference });
        Object.assign(receipt, { status: "accepted", reviewedBy: currentMockStaff().user.name });
        usedKeys.add(key);
        return undefined;
      },
      { write: true },
    ),
  rejectReceipt: (id, reason) =>
    respond(
      () => {
        const receipt = mustFind(db().receipts, id, "this receipt");
        Object.assign(receipt, { status: "rejected", rejectionReason: reason, reviewedBy: currentMockStaff().user.name });
        addHistory(bookingOf(receipt.bookingId), { action: "InstaPay receipt rejected", reason });
        return undefined;
      },
      { write: true },
    ),
  issues: (params, signal) =>
    respond(
      () =>
        listRows(db().issues.map(toIssue), params, {
          search: (row) => [row.travellerName, row.bookerName, row.code],
          views: { open: (row) => row.status === "open", resolved: (row) => row.status === "resolved" },
          sorts: { name: (row) => row.travellerName, received: (row) => row.receivedAt },
          defaultSort: "received",
          date: (row) => row.receivedAt,
        }),
      { signal },
    ),
  resolveIssue: (id, reason) =>
    respond(
      () => {
        const issue = mustFind(db().issues, id, "this issue");
        Object.assign(issue, { status: "resolved", resolution: reason, resolvedBy: currentMockStaff().user.name });
        addHistory(bookingOf(issue.bookingId), { action: "Payment issue resolved", reason });
        return undefined;
      },
      { write: true },
    ),
  record: (bookingId, input, key) =>
    respond(
      () => {
        const booking = findBooking(bookingId);
        if (usedKeys.has(key)) return toBookingDetail(booking);
        const next = booking.installments.find((item) => !item.paidAt);
        if (!next || next.id !== input.installmentId) throw invalid("This installment is not the next one to pay. Load the booking again.");
        if (input.receivedOn > day(0)) throw invalid("The payment date is in the future.");
        const due = next.amount + next.lateFee;
        if (input.amount !== due && input.method !== "manual") throw invalid(`${METHODS[input.method]} payments must be ${formatEgp(due)}.`, { amount: `Enter ${formatEgp(due)}` });
        const receivedAt = input.receivedOn === day(0) ? now() : `${input.receivedOn}T12:00:00+02:00`;
        pay(booking, next, { method: input.method, amount: input.amount, receivedAt, note: input.note || null });
        usedKeys.add(key);
        return toBookingDetail(booking);
      },
      { write: true },
    ),
  waiveLateFee: (bookingId, installmentId, { reason }, key) =>
    respond(
      () => {
        const booking = findBooking(bookingId);
        if (usedKeys.has(key)) return toBookingDetail(booking);
        const item = booking.installments.find((row) => row.id === installmentId);
        if (!item || item.paidAt || item.lateFee === 0) throw invalid("There is no late fee to waive here.");
        item.waived = { amount: item.lateFee, reason, by: currentMockStaff().user.name, at: now() };
        addHistory(booking, { action: `Late fee on ${item.label.toLowerCase()}`, before: formatEgp(item.lateFee), after: formatEgp(0), reason });
        item.lateFee = 0;
        usedKeys.add(key);
        return toBookingDetail(booking);
      },
      { write: true },
    ),
};
