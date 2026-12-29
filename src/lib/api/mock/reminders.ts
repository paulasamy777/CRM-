import { formatDate } from "../../dates";
import { formatEgp } from "../../money";
import type { AdminApi } from "../http";
import type { BulkTarget } from "../list";
import type { BookingRow } from "../schemas/booking";
import type { ReminderInput, ReminderPreview } from "../schemas/reminder";
import { filterBookings, toBookingRow } from "./bookings";
import { codeOf, db, familyOf, newId, tripOf } from "./db";
import { day, now } from "./db/clock";
import { respond } from "./runtime";

export const targetRows = (target: BulkTarget): BookingRow[] =>
  "ids" in target
    ? db().bookings.filter((booking) => target.ids.includes(booking.id)).map(toBookingRow)
    : filterBookings({ ...target.filter, page: 1, pageSize: 100_000 }).rows;

function preview({ kind, target }: ReminderInput): ReminderPreview {
  const recipients: ReminderPreview["recipients"] = [];
  const skipped: ReminderPreview["skipped"] = [];
  let message = "";
  for (const row of targetRows(target)) {
    const booking = db().bookings.find((item) => item.id === row.id)!;
    const next = booking.installments.find((item) => !item.paidAt);
    const reason =
      row.status === "cancelled" || row.status === "expired"
        ? "The booking is not active"
        : kind === "payment"
          ? row.outstanding === 0
            ? "Paid in full"
            : null
          : row.document === "missing" || row.document === "rejected"
            ? null
            : "The ID is already sent or not needed";
    if (reason) {
      skipped.push({ name: row.travellerName, reason });
      continue;
    }
    recipients.push({ bookingId: row.id, family: row.bookerName, traveller: row.travellerName, phone: row.bookerPhone });
    const trip = tripOf(booking);
    message ||=
      kind === "payment"
        ? `Hello ${row.bookerName}, ${formatEgp(next!.amount + next!.lateFee)} for ${row.travellerName}'s ${trip.basics.name} trip ${next!.dueDate < day(0) ? "was" : "is"} due on ${formatDate(next!.dueDate)}. You can pay from My Trips, booking ${codeOf(booking)}.`
        : `Hello ${row.bookerName}, please upload ${row.travellerName}'s ID for the ${trip.basics.name} trip${trip.documents.deadline ? ` before ${formatDate(trip.documents.deadline.slice(0, 10))}` : ""}. You can do it from My Trips, booking ${codeOf(booking)}.`;
  }
  return { message, recipients, skipped };
}

export const remindersMock: AdminApi["reminders"] = {
  preview: (input, signal) => respond(() => preview(input), { signal }),
  send: (input) =>
    respond(
      () => {
        const { recipients } = preview(input);
        // One number fails when there are several, so the "3 sent, 1 failed" result can be seen.
        const failing = recipients.length > 3 ? recipients[recipients.length - 1].bookingId : null;
        for (const { bookingId } of recipients) {
          const booking = db().bookings.find((item) => item.id === bookingId)!;
          booking.messages.push({
            id: newId("msg"),
            at: now(),
            name: input.kind === "payment" ? "Payment reminder" : "ID reminder",
            channel: "whatsapp",
            status: bookingId === failing ? "failed" : "sent",
          });
        }
        return {
          done: recipients.filter((item) => item.bookingId !== failing).map((item) => item.bookingId),
          failed: recipients
            .filter((item) => item.bookingId === failing)
            .map((item) => ({ id: item.bookingId, name: familyOf(db().bookings.find((booking) => booking.id === item.bookingId)!).name, reason: "WhatsApp could not reach this number" })),
        };
      },
      { write: true },
    ),
};
