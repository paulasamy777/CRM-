import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { PaymentMethod } from "@/lib/api/schemas/booking";
import { formatDateRange } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { addHistory, codeOf, loadBookings, STATUS, type BookingInstallment, type LoadedBooking } from "./bookings";
import type { Tx } from "./db";
import { serverEnv } from "./env";
import { familyName } from "./family-session";
import { newId } from "./ids";
import { queueMessage } from "./messages";
import { bookings, installments, payments } from "./schema";
import type { Staff } from "./session";

export const METHODS: Record<PaymentMethod, string> = { instapay: "InstaPay", cash: "Cash", manual: "Manual correction", card: "Card" };
export const websiteUrl = (path: string) => new URL(path, serverEnv().WEBSITE_ORIGIN).href;

/** The facts of a booking that messages can use. */
export const messageFields = ({ row, trip, family }: LoadedBooking) => ({
  booker_name: family.firstName,
  traveller_name: row.travellerName,
  trip_name: trip.name,
  trip_dates: formatDateRange(trip.startDate, trip.endDate),
  booking_code: codeOf(row),
});

interface Money {
  installment: BookingInstallment;
  /** What came in for this installment, with its late fee and without the card fee. */
  amount: number;
  lateFee: number;
  /** The face amount, when a discount changed it. */
  face?: number;
  cardFee?: number;
  chargeId?: string;
}

/**
 * Writes down money that arrived, confirms a held booking, and tells the family. Every way to pay ends here:
 * a verified callback, a payment that staff record, and an accepted receipt.
 */
export async function receive(tx: Tx, by: Staff | null, booking: LoadedBooking, items: Money[], { method, receivedAt, note }: { method: PaymentMethod; receivedAt: Date; note: string | null }): Promise<void> {
  const { row, family } = booking;
  for (const { installment, amount, lateFee, face = installment.amount, cardFee = 0, chargeId } of items) {
    // The unique installment in this table is the last word on paying twice.
    await tx.insert(payments).values({ id: newId("pay"), bookingId: row.id, installmentId: installment.id, method, amount, cardFee, receivedAt, recordedBy: by?.user.name ?? null, note, chargeId });
    await tx.update(installments).set({ paidAt: receivedAt, lateFee, amount: face }).where(eq(installments.id, installment.id));
    await addHistory(tx, by, booking, { action: `${METHODS[method]} payment ${by ? "recorded" : "received"}`, after: `${formatEgp(amount)} for ${installment.label.toLowerCase()}`, reason: note });
  }
  const discount = items.reduce((sum, item) => sum + item.installment.amount - (item.face ?? item.installment.amount), 0);
  const isFirst = row.status !== "confirmed";
  if (discount || isFirst) await tx.update(bookings).set({ discount: row.discount + discount, status: "confirmed", holdExpiresAt: null }).where(eq(bookings.id, row.id));
  if (discount) await addHistory(tx, by, booking, { action: "Discount", after: formatEgp(discount), reason: "The rest was paid early" });
  if (isFirst) await addHistory(tx, by, booking, { action: "Status", before: STATUS[row.status], after: STATUS.confirmed, reason: "First payment received" });

  const total = items.reduce((sum, item) => sum + item.amount, 0);
  if (isFirst) await queueMessage(tx, { templateId: "tpl-confirmed", to: family.email, bookingId: row.id, fields: { ...messageFields(booking), link: websiteUrl(`/my?booking=${row.id}`) } });
  await queueMessage(tx, { templateId: "tpl-receipt", to: family.email, bookingId: row.id, fields: { ...messageFields(booking), amount_paid: formatEgp(total), link: websiteUrl(`/booking/${codeOf(row)}`) } });
}

/** Loads the bookings of a checkout again after a lock, in the order of their numbers. */
export const reload = (tx: Tx, ids: string[]) => loadBookings(tx, inArray(bookings.id, ids));

/** Someone else has the same ID number on this trip now, so an expired booking cannot come back. */
export async function isTaken(tx: Tx, { row }: LoadedBooking): Promise<boolean> {
  const [other] = await tx.select({ id: bookings.id }).from(bookings).where(and(eq(bookings.tripId, row.tripId), sql`upper(${bookings.idNumber}) = upper(${row.idNumber}) and ${bookings.id} <> ${row.id} and ${bookings.status} in ('held', 'confirmed')`));
  return Boolean(other);
}
export const bookerOf = (booking: LoadedBooking) => familyName(booking.family);
