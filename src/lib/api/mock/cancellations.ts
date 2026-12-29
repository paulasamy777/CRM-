import { daysBetween } from "../../dates";
import { formatEgp } from "../../money";
import { tierFor } from "../../tiers";
import type { AdminApi } from "../http";
import type { CancellationDetail, CancellationRow } from "../schemas/payment";
import { addHistory, checkVersion, codeOf, db, familyOf, newId, tripOf, type CancellationRecord } from "./db";
import { day, now } from "./db/clock";
import { invalid, listRows, mustFind, respond } from "./runtime";
import { currentMockStaff } from "./session";

const usedKeys = new Set<string>();
const find = (id: string) => mustFind(db().cancellations, id, "this request");
const bookingOf = (record: CancellationRecord) => mustFind(db().bookings, record.bookingId, "this booking");

/** Paymob answers a few seconds later, the way the real one does. */
function settle(record: CancellationRecord) {
  if (record.status !== "processing" || !record.settlesAt || Date.now() < record.settlesAt) return;
  record.status = "refunded";
  record.settlesAt = null;
  addHistory(bookingOf(record), { action: "Refund confirmed", after: formatEgp(record.refund!.amount) });
}

function toDetail(record: CancellationRecord): CancellationDetail {
  settle(record);
  const booking = bookingOf(record);
  const trip = tripOf(booking);
  const payments = db().payments.filter((payment) => payment.bookingId === booking.id);
  const sum = (byCard: boolean) => payments.filter((payment) => (payment.method === "card") === byCard).reduce((total, payment) => total + payment.amount, 0);
  const [paidByCard, paidByHand] = [sum(true), sum(false)];
  const paid = paidByCard + paidByHand;
  const daysBefore = daysBetween(day(0), trip.basics.startDate);
  const tier = tierFor(trip.pricing.refundTiers, daysBefore);
  const suggested = tier ? Math.round((paid * tier.percent) / 100) : 0;
  const canDecide = currentMockStaff().permissions.includes("payments.refund");
  return {
    id: record.id,
    version: record.version,
    bookingId: booking.id,
    code: codeOf(booking),
    travellerName: booking.traveller.name,
    bookerName: familyOf(booking).name,
    tripName: trip.basics.name,
    departure: trip.basics.startDate,
    requestedAt: record.requestedAt,
    familyNote: record.familyNote,
    status: record.status,
    paid,
    paidByCard,
    paidByHand,
    daysBefore,
    tiers: trip.pricing.refundTiers,
    tier,
    suggested,
    refund: record.refund?.amount ?? suggested,
    decision: record.refund,
    allowedActions: !canDecide ? [] : record.status === "requested" ? ["refund", "decline"] : record.status === "failed" ? ["refund"] : [],
  };
}

const toRow = (record: CancellationRecord): CancellationRow => {
  const { id, bookingId, code, travellerName, bookerName, tripName, requestedAt, departure, paid, refund, status } = toDetail(record);
  return { id, bookingId, code, travellerName, bookerName, tripName, requestedAt, departure, paid, refund, status };
};

export const cancellationsMock: AdminApi["cancellations"] = {
  list: (params, signal) =>
    respond(
      () =>
        listRows(db().cancellations.map(toRow), params, {
          search: (row) => [row.travellerName, row.bookerName, row.code],
          views: {
            waiting: (row) => row.status === "requested" || row.status === "failed",
            processing: (row) => row.status === "processing",
            done: (row) => row.status === "refunded" || row.status === "closed" || row.status === "declined",
          },
          sorts: { name: (row) => row.travellerName, trip: (row) => row.tripName, requested: (row) => row.requestedAt, departure: (row) => row.departure },
          defaultSort: "requested",
          date: (row) => row.requestedAt,
        }),
      { signal },
    ),
  get: (id, signal) => respond(() => toDetail(find(id)), { signal }),
  open: (bookingId, reason) =>
    respond(
      () => {
        const existing = db().cancellations.find((item) => item.bookingId === bookingId && item.status === "requested");
        if (existing) return { id: existing.id };
        const booking = mustFind(db().bookings, bookingId, "this booking");
        const id = newId("can");
        db().cancellations.push({ id, version: 1, bookingId, requestedAt: now(), familyNote: reason, status: "requested", refund: null, settlesAt: null });
        addHistory(booking, { action: "Cancellation requested", reason });
        return { id };
      },
      { write: true },
    ),
  decline: (id, { version, reason }) =>
    respond(
      () => {
        const record = find(id);
        checkVersion(record, version);
        record.version += 1;
        record.status = "declined";
        addHistory(bookingOf(record), { action: "Cancellation declined", reason });
        return toDetail(record);
      },
      { write: true },
    ),
  refund: ({ cancellationId, version, amount, method, reason }, key) =>
    respond(
      () => {
        const record = find(cancellationId);
        if (usedKeys.has(key)) return toDetail(record);
        checkVersion(record, version);
        const { paid, paidByCard, allowedActions } = toDetail(record);
        if (!allowedActions.includes("refund")) throw invalid("This request is already decided.");
        if (amount > paid) throw invalid(`The family paid ${formatEgp(paid)}.`);
        if (method === "card" && amount > paidByCard) throw invalid(`Only ${formatEgp(paidByCard)} was paid by card.`);
        const booking = bookingOf(record);
        record.version += 1;
        record.refund = { amount, method, reason, by: currentMockStaff().user.name, at: now(), failure: null };
        record.status = amount === 0 ? "closed" : method === "card" ? "processing" : "refunded";
        record.settlesAt = record.status === "processing" ? Date.now() + 5_000 : null;
        if (booking.status !== "cancelled") {
          addHistory(booking, { action: "Status", before: booking.status === "held" ? "Held" : "Confirmed", after: "Cancelled", reason });
          booking.status = "cancelled";
        }
        addHistory(booking, { action: "Refund", after: amount === 0 ? "None" : `${formatEgp(amount)} ${method === "card" ? "to the card" : "paid by hand"}`, reason });
        usedKeys.add(key);
        return toDetail(record);
      },
      { write: true },
    ),
};
