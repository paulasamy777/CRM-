import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { listRows } from "@/lib/api/listRows";
import type { ListParams, Page } from "@/lib/api/list";
import type { BookingDetail, PaymentInput } from "@/lib/api/schemas/booking";
import type { InstallmentRow, PaymentCounts, PaymentIssue, Receipt } from "@/lib/api/schemas/payment";
import { cairoDate, fromCairoInput } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { addHistory, anyOf, bookingScope, codeOf, isActive, loadBooking, loadBookings, lockBooking, toBookingDetail, unpaidOf, waitsForSlip, type LoadedBooking } from "./bookings";
import { db, type Tx } from "./db";
import { invalid, notFound } from "./errors";
import type { Family } from "./family-session";
import { filesById, ID_FILE, privateUrl, readForm, saveUpload } from "./files";
import { newId } from "./ids";
import { once } from "./once";
import { bookerOf, METHODS, receive } from "./payments";
import { bookings, cancellations, installments, paymentIssues, receipts } from "./schema";
import { can, type Staff } from "./session";

export const bookingRef = (booking: LoadedBooking) => ({ bookingId: booking.row.id, code: codeOf(booking.row), travellerName: booking.row.travellerName, bookerName: bookerOf(booking), tripName: booking.trip.name });

export async function listInstallments(staff: Staff, params: ListParams): Promise<Page<InstallmentRow>> {
  const list = await loadBookings(db(), and(inArray(bookings.status, ["held", "confirmed"]), bookingScope(staff)));
  const rows = list.flatMap((booking) => {
    const next = unpaidOf(booking).at(0);
    return booking.installments.map(({ id, label, amount, lateFee, dueDate, status, payment }): InstallmentRow & { tripId: string } => ({
      ...bookingRef(booking),
      tripId: booking.trip.id,
      id,
      label,
      amount,
      lateFee,
      dueDate,
      status,
      method: payment?.method ?? null,
      receivedAt: payment?.receivedAt.toISOString() ?? null,
      ...(can(staff, "finance.view") && payment ? { cardFee: payment.cardFee, charged: payment.amount + payment.cardFee } : {}),
      allowedActions: [
        ...(id === next?.id && !waitsForSlip(booking) && can(staff, "payments.record") ? (["record_payment"] as const) : []),
        ...(lateFee > 0 && !payment && can(staff, "payments.waive") ? (["waive_late_fee"] as const) : []),
        ...(id === next?.id && booking.row.status === "confirmed" && can(staff, "bookings.manage") ? (["remind"] as const) : []),
      ],
    }));
  });
  const page = listRows(rows, params, {
    search: (row) => [row.travellerName, row.bookerName, row.code],
    filters: { trip: (row, value) => row.tripId === value, method: (row, value) => row.method === value },
    views: { all: () => true, overdue: (row) => row.status === "overdue", due: (row) => row.status === "due" || row.status === "upcoming", paid: (row) => row.status === "paid" },
    sorts: { name: (row) => row.travellerName, trip: (row) => row.tripName, due: (row) => row.dueDate, amount: (row) => row.amount, received: (row) => row.receivedAt },
    defaultSort: "due",
    // The due date for unpaid ones, the day the money came for paid ones (design 8.2).
    date: (row) => (row.receivedAt ? cairoDate(new Date(row.receivedAt)) : row.dueDate),
    totals: { amount: (row) => row.amount, lateFee: (row) => row.lateFee, cardFee: (row) => row.cardFee ?? 0 },
  });
  return { ...page, rows: page.rows.map(({ tripId: _tripId, ...row }) => row) };
}

/** The records of a table together with their bookings, for the people who may see those. */
async function withBookings<T extends { bookingId: string }>(staff: Staff, rows: T[]): Promise<{ record: T; booking: LoadedBooking }[]> {
  const byId = new Map((await loadBookings(db(), and(anyOf(bookings.id, rows.map((row) => row.bookingId)), bookingScope(staff)))).map((booking) => [booking.row.id, booking]));
  return rows.flatMap((record) => (byId.has(record.bookingId) ? [{ record, booking: byId.get(record.bookingId)! }] : []));
}

export async function paymentCounts(staff: Staff): Promise<PaymentCounts> {
  const [waiting, open, asked] = [
    await withBookings(staff, await db().select({ bookingId: receipts.bookingId }).from(receipts).where(eq(receipts.status, "waiting"))),
    await withBookings(staff, await db().select({ bookingId: paymentIssues.bookingId }).from(paymentIssues).where(eq(paymentIssues.status, "open"))),
    await withBookings(staff, await db().select({ bookingId: cancellations.bookingId }).from(cancellations).where(inArray(cancellations.status, ["requested", "failed"]))),
  ];
  return { receipts: waiting.length, issues: open.length, cancellations: asked.length };
}

export async function listReceipts(staff: Staff, params: ListParams): Promise<Page<Receipt>> {
  const rows = await withBookings(staff, await db().select().from(receipts).orderBy(asc(receipts.submittedAt)));
  const byId = await filesById(db(), rows.map(({ record }) => record.fileId));
  return listRows(
    rows.map(({ record, booking }): Receipt => {
      const item = booking.installments.find((row) => row.id === record.installmentId)!;
      const file = byId.get(record.fileId)!;
      return {
        ...bookingRef(booking),
        id: record.id,
        label: item.label,
        claimed: record.claimed,
        expected: item.amount + item.lateFee,
        reference: record.reference,
        submittedAt: record.submittedAt.toISOString(),
        status: record.status,
        file: { url: privateUrl(file), kind: file.type === "application/pdf" ? "pdf" : "image" },
        rejectionReason: record.rejectionReason,
        reviewedBy: record.reviewedBy,
      };
    }),
    params,
    {
      search: (row) => [row.travellerName, row.bookerName, row.code, row.reference],
      views: { waiting: (row) => row.status === "waiting", accepted: (row) => row.status === "accepted", rejected: (row) => row.status === "rejected" },
      sorts: { name: (row) => row.travellerName, sent: (row) => row.submittedAt },
      defaultSort: "sent",
      date: (row) => cairoDate(new Date(row.submittedAt)),
    },
  );
}

async function openReceipt(tx: Tx, staff: Staff, id: string) {
  const [found] = await tx.select().from(receipts).where(eq(receipts.id, id));
  if (!found) throw notFound("this receipt");
  const booking = await lockBooking(tx, staff, found.bookingId);
  const [receipt] = await tx.select().from(receipts).where(eq(receipts.id, id));
  if (receipt.status !== "waiting") throw invalid("Someone has already reviewed this receipt.");
  return { receipt, booking };
}

export function acceptReceipt(staff: Staff, id: string, key: string): Promise<void> {
  return db().transaction((tx) =>
    once(tx, `receipt:${staff.user.id}:${key}`, async () => {
      const { receipt, booking } = await openReceipt(tx, staff, id);
      const next = nextToPay(booking);
      if (next.id !== receipt.installmentId) throw invalid("This installment is already paid.");
      await receive(tx, staff, booking, [{ installment: next, amount: next.amount + next.lateFee, lateFee: next.lateFee }], { method: "instapay", receivedAt: new Date(), note: receipt.reference });
      await tx.update(receipts).set({ status: "accepted", reviewedBy: staff.user.name }).where(eq(receipts.id, id));
    }),
  );
}

export function rejectReceipt(staff: Staff, id: string, reason: string): Promise<void> {
  return db().transaction(async (tx) => {
    const { booking } = await openReceipt(tx, staff, id);
    await tx.update(receipts).set({ status: "rejected", rejectionReason: reason, reviewedBy: staff.user.name }).where(eq(receipts.id, id));
    await addHistory(tx, staff, booking, { action: "InstaPay receipt rejected", reason });
  });
}

export async function listIssues(staff: Staff, params: ListParams): Promise<Page<PaymentIssue>> {
  const rows = await withBookings(staff, await db().select().from(paymentIssues));
  return listRows(
    rows.map(({ record: { id, kind, expected, received, currency, receivedAt, status, resolution, resolvedBy }, booking }): PaymentIssue => ({ ...bookingRef(booking), id, kind, expected, received, currency, receivedAt: receivedAt.toISOString(), status, resolution, resolvedBy })),
    params,
    {
      search: (row) => [row.travellerName, row.bookerName, row.code],
      views: { open: (row) => row.status === "open", resolved: (row) => row.status === "resolved" },
      sorts: { name: (row) => row.travellerName, received: (row) => row.receivedAt },
      defaultSort: "received",
      date: (row) => cairoDate(new Date(row.receivedAt)),
    },
  );
}

export function resolveIssue(staff: Staff, id: string, reason: string): Promise<void> {
  return db().transaction(async (tx) => {
    const [issue] = await tx.select().from(paymentIssues).where(eq(paymentIssues.id, id)).for("update");
    if (!issue) throw notFound("this issue");
    const booking = await loadBooking(tx, issue.bookingId, bookingScope(staff));
    if (issue.status === "resolved") throw invalid("Someone has already resolved this.");
    await tx.update(paymentIssues).set({ status: "resolved", resolution: reason, resolvedBy: staff.user.name }).where(eq(paymentIssues.id, id));
    await addHistory(tx, staff, booking, { action: "Payment issue resolved", reason });
  });
}

/** Installments are paid in order, after the slip is signed (PAY-04, WEB-54). */
function nextToPay(booking: LoadedBooking) {
  const next = unpaidOf(booking).at(0);
  if (!isActive(booking.row)) throw invalid("This booking is not active any more.");
  if (waitsForSlip(booking)) throw invalid("The permission slip is not signed yet.");
  if (!next) throw invalid("Everything is already paid.");
  return next;
}

export function recordPayment(staff: Staff, bookingId: string, input: PaymentInput, key: string): Promise<BookingDetail> {
  return db().transaction(async (tx) => {
    await once(tx, `payment:${staff.user.id}:${key}`, async () => {
      const booking = await lockBooking(tx, staff, bookingId);
      const next = nextToPay(booking);
      if (next.id !== input.installmentId) throw invalid("This installment is not the next one to pay. Load the booking again.");
      if (input.receivedOn > cairoDate()) throw invalid("The payment date is in the future.");
      const due = next.amount + next.lateFee;
      if (input.amount !== due && input.method !== "manual") throw invalid(`${METHODS[input.method]} payments must be ${formatEgp(due)}.`, { amount: `Enter ${formatEgp(due)}` });
      const receivedAt = input.receivedOn === cairoDate() ? new Date() : new Date(fromCairoInput(`${input.receivedOn}T12:00`));
      await receive(tx, staff, booking, [{ installment: next, amount: input.amount, lateFee: Math.min(next.lateFee, Math.max(0, input.amount - next.amount)) }], { method: input.method, receivedAt, note: input.note || null });
      return true;
    });
    return toBookingDetail(tx, staff, await loadBooking(tx, bookingId, bookingScope(staff)));
  });
}

export function waiveLateFee(staff: Staff, bookingId: string, installmentId: string, reason: string, key: string): Promise<BookingDetail> {
  return db().transaction(async (tx) => {
    await once(tx, `waive:${staff.user.id}:${key}`, async () => {
      const booking = await lockBooking(tx, staff, bookingId);
      const item = booking.installments.find((row) => row.id === installmentId);
      if (!item || item.paidAt || !item.lateFee) throw invalid("There is no late fee to waive here.");
      await tx.update(installments).set({ waived: { amount: item.lateFee, reason, by: staff.user.name, at: new Date().toISOString() } }).where(eq(installments.id, installmentId));
      await addHistory(tx, staff, booking, { action: `Late fee on ${item.label.toLowerCase()}`, before: formatEgp(item.lateFee), after: formatEgp(0), reason });
      return true;
    });
    return toBookingDetail(tx, staff, await loadBooking(tx, bookingId, bookingScope(staff)));
  });
}

/** POST /payments/:id/receipt: the photo of an InstaPay transfer for one installment. Staff look at it before it counts. */
export async function sendReceipt(family: Family, installmentId: string, request: Request): Promise<{ id: string }> {
  const form = await readForm(request);
  const claimed = Number(form.get("amount"));
  if (!Number.isInteger(claimed) || claimed <= 0 || claimed > 1e9) throw invalid("Write the amount you sent.", { amount: "Check this amount." });
  return db().transaction(async (tx) => {
    const [found] = await tx.select({ bookingId: installments.bookingId }).from(installments).innerJoin(bookings, eq(bookings.id, installments.bookingId)).where(and(eq(installments.id, installmentId), eq(bookings.familyId, family.id)));
    if (!found) throw notFound("this installment");
    const booking = await lockBooking(tx, null, found.bookingId);
    if (nextToPay(booking).id !== installmentId) throw invalid("Another installment has to be paid first.");
    const [waiting] = await tx.select({ id: receipts.id }).from(receipts).where(and(eq(receipts.installmentId, installmentId), eq(receipts.status, "waiting")));
    if (waiting) throw invalid("You already sent a receipt for this one. We are looking at it.");
    const file = await saveUpload(tx, form.get("file"), ID_FILE, false);
    const id = newId("rcp");
    await tx.insert(receipts).values({ id, bookingId: booking.row.id, installmentId, fileId: file.id, claimed, reference: String(form.get("reference") ?? "").trim().slice(0, 100) || null });
    await addHistory(tx, bookerOf(booking), booking, { action: "InstaPay receipt sent", after: formatEgp(claimed) });
    return { id };
  });
}
