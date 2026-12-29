import { formatEgp } from "../../money";
import type { AdminApi } from "../http";
import { findBooking, toBookingDetail } from "./bookings";
import { addHistory, db, newId } from "./db";
import { day, now } from "./db/clock";
import { invalid, respond } from "./runtime";
import { currentMockStaff } from "./session";

const METHODS = { instapay: "InstaPay", cash: "Cash", manual: "Manual correction", card: "Card" };

/** A repeated key gives the first answer again, so a double tap or a retry never pays twice. */
const usedKeys = new Set<string>();

export const paymentsMock: AdminApi["payments"] = {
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
        const by = currentMockStaff().user.name;
        next.paidAt = input.receivedOn === day(0) ? now() : `${input.receivedOn}T12:00:00+02:00`;
        db().payments.push({
          id: newId("pay"),
          bookingId,
          installmentId: next.id,
          method: input.method,
          amount: input.amount,
          cardFee: 0,
          receivedAt: next.paidAt,
          recordedBy: by,
          note: input.note || null,
        });
        addHistory(booking, { action: `${METHODS[input.method]} payment recorded`, after: `${formatEgp(input.amount)} for ${next.label.toLowerCase()}`, reason: input.note || null });
        if (booking.status === "held") {
          addHistory(booking, { action: "Status", before: "Held", after: "Confirmed", reason: "First payment received" });
          booking.status = "confirmed";
          booking.holdExpiresAt = null;
        }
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
