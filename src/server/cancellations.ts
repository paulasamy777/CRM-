import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { listRows } from "@/lib/api/listRows";
import type { ListParams, Page } from "@/lib/api/list";
import type { CancellationDetail, CancellationRow, RefundInput } from "@/lib/api/schemas/payment";
import { cairoDate, daysBetween } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { tierFor } from "@/lib/tiers";
import { addHistory, anyOf, bookingScope, isActive, loadBooking, loadBookings, lockBooking, setStatus, type LoadedBooking } from "./bookings";
import { db, type Tx } from "./db";
import { conflict, invalid, notFound } from "./errors";
import type { Family } from "./family-session";
import { newId } from "./ids";
import { lockMine } from "./my-bookings";
import { once } from "./once";
import { bookerOf } from "./payments";
import { assertPaymob, isTestMode } from "./paymob";
import { bookings, cancellations, charges, jobs, type RefundPart } from "./schema";
import { can, type Staff } from "./session";
import { bookingRef } from "./staff-payments";

type Row = typeof cancellations.$inferSelect;
const OPEN = ["requested", "processing", "failed"] as const;

function toDetail(staff: Staff, record: Row, booking: LoadedBooking): CancellationDetail {
  const { row, trip, payments } = booking;
  const sum = (byCard: boolean) => payments.filter((payment) => (payment.method === "card") === byCard).reduce((total, payment) => total + payment.amount, 0);
  const [paidByCard, paidByHand] = [sum(true), sum(false)];
  const paid = paidByCard + paidByHand;
  const daysBefore = daysBetween(cairoDate(), trip.startDate);
  // The tiers this family booked under, whatever the trip says now (DSH-75).
  const tier = tierFor(row.refundTiers, daysBefore);
  const suggested = tier ? Math.round((paid * tier.percent) / 100) : 0;
  return {
    id: record.id,
    version: record.version,
    ...bookingRef(booking),
    departure: trip.startDate,
    requestedAt: record.requestedAt.toISOString(),
    familyNote: record.familyNote,
    status: record.status,
    paid,
    paidByCard,
    paidByHand,
    daysBefore,
    tiers: row.refundTiers,
    tier,
    suggested,
    refund: record.refund?.amount ?? suggested,
    decision: record.refund,
    allowedActions: !can(staff, "payments.refund") ? [] : record.status === "requested" ? ["refund", "decline"] : record.status === "failed" ? ["refund"] : [],
  };
}

export async function listCancellations(staff: Staff, params: ListParams): Promise<Page<CancellationRow>> {
  const records = await db().select().from(cancellations);
  const byId = new Map((await loadBookings(db(), and(anyOf(bookings.id, records.map((record) => record.bookingId)), bookingScope(staff)))).map((booking) => [booking.row.id, booking]));
  const rows = records.flatMap((record) => (byId.has(record.bookingId) ? [toDetail(staff, record, byId.get(record.bookingId)!)] : []));
  return listRows(
    rows.map(({ id, bookingId, code, travellerName, bookerName, tripName, requestedAt, departure, paid, refund, status }): CancellationRow => ({ id, bookingId, code, travellerName, bookerName, tripName, requestedAt, departure, paid, refund, status })),
    params,
    {
      search: (row) => [row.travellerName, row.bookerName, row.code],
      views: {
        waiting: (row) => row.status === "requested" || row.status === "failed",
        processing: (row) => row.status === "processing",
        done: (row) => row.status === "refunded" || row.status === "closed" || row.status === "declined",
      },
      sorts: { name: (row) => row.travellerName, trip: (row) => row.tripName, requested: (row) => row.requestedAt, departure: (row) => row.departure },
      defaultSort: "requested",
      date: (row) => cairoDate(new Date(row.requestedAt)),
    },
  );
}

async function find(tx: Tx | ReturnType<typeof db>, id: string): Promise<Row> {
  const [record] = await tx.select().from(cancellations).where(eq(cancellations.id, id));
  if (!record) throw notFound("this request");
  return record;
}

export async function getCancellation(staff: Staff, id: string): Promise<CancellationDetail> {
  const record = await find(db(), id);
  return toDetail(staff, record, await loadBooking(db(), record.bookingId, bookingScope(staff)));
}

/** One open request for each booking. Asking twice gives the first one again. */
async function ask(tx: Tx, by: Staff | string, booking: LoadedBooking, reason: string): Promise<{ id: string }> {
  const [open] = await tx.select({ id: cancellations.id }).from(cancellations).where(and(eq(cancellations.bookingId, booking.row.id), inArray(cancellations.status, [...OPEN])));
  if (open) return open;
  if (!isActive(booking.row)) throw invalid("This booking is not active any more.");
  const id = newId("can");
  await tx.insert(cancellations).values({ id, bookingId: booking.row.id, familyNote: reason });
  await addHistory(tx, by, booking, { action: "Cancellation requested", reason });
  return { id };
}

/** For a family that called. Nothing is cancelled until the refund is decided. */
export const openCancellation = (staff: Staff, bookingId: string, reason: string) => db().transaction(async (tx) => ask(tx, staff, await lockBooking(tx, staff, bookingId), reason));

/** WEB-74: writes the request down. Staff decide about the refund. */
export const requestCancellation = (family: Family, key: string, reason: string) =>
  db().transaction(async (tx) => {
    for (const booking of await lockMine(tx, family, key)) await ask(tx, bookerOf(booking), booking, reason);
  });

async function lockRequest(tx: Tx, staff: Staff, id: string, version: number) {
  const booking = await lockBooking(tx, staff, (await find(tx, id)).bookingId);
  const record = await find(tx, id);
  if (record.version !== version) throw conflict();
  return { record, booking };
}

export function declineCancellation(staff: Staff, id: string, { version, reason }: { version: number; reason: string }): Promise<CancellationDetail> {
  return db().transaction(async (tx) => {
    const { record, booking } = await lockRequest(tx, staff, id, version);
    if (record.status !== "requested") throw invalid("This request is already decided.");
    await tx.update(cancellations).set({ status: "declined", version: version + 1 }).where(eq(cancellations.id, id));
    await addHistory(tx, staff, booking, { action: "Cancellation declined", reason });
    return toDetail(staff, await find(tx, id), await loadBooking(tx, booking.row.id));
  });
}

/** Which Paymob transactions give the money back: the newest first, and none gives more than came in with it. */
async function partsFor(tx: Tx, booking: LoadedBooking, amount: number, before: RefundPart[]): Promise<RefundPart[]> {
  const done = before.filter((part) => part.state === "done");
  let rest = amount - done.reduce((sum, part) => sum + part.amount, 0);
  if (rest < 0) throw invalid(`${formatEgp(amount - rest)} already went back to the card.`);
  const cards = booking.payments.filter((payment) => payment.method === "card").toReversed();
  const rows = await tx.select({ id: charges.id, transactionId: charges.transactionId }).from(charges).where(anyOf(charges.id, cards.flatMap((payment) => payment.chargeId ?? [])));
  const transactionOf = new Map(rows.map((row) => [row.id, row.transactionId]));
  const paidWith = new Map<string, number>();
  for (const payment of cards) {
    const transactionId = transactionOf.get(payment.chargeId ?? "") ?? (isTestMode() ? `test-${payment.id}` : null);
    if (!transactionId) throw invalid("One of these payments has no Paymob transaction, so refund it by hand.");
    paidWith.set(transactionId, (paidWith.get(transactionId) ?? 0) + payment.amount);
  }
  const parts: RefundPart[] = [...done];
  for (const [transactionId, paid] of paidWith) {
    const part = Math.min(rest, paid - done.filter((item) => item.transactionId === transactionId).reduce((sum, item) => sum + item.amount, 0));
    if (part > 0) parts.push({ transactionId, amount: part, state: "waiting" });
    rest -= Math.max(0, part);
  }
  return parts;
}

/** DSH-75: cancels the booking and gives the money back, by Paymob or by hand. */
export function refund(staff: Staff, { cancellationId: id, version, amount, method, reason }: RefundInput, key: string): Promise<CancellationDetail> {
  return db().transaction(async (tx) => {
    await once(tx, `refund:${staff.user.id}:${key}`, async () => {
      const { record, booking } = await lockRequest(tx, staff, id, version);
      const { paid, paidByCard, allowedActions } = toDetail(staff, record, booking);
      if (!allowedActions.includes("refund")) throw invalid("This request is already decided.");
      if (amount > paid) throw invalid(`The family paid ${formatEgp(paid)}.`);
      if (method === "card" && amount > paidByCard) throw invalid(`Only ${formatEgp(paidByCard)} was paid by card.`);
      const byCard = method === "card" && amount > 0;
      if (byCard) assertPaymob();
      const refundParts = byCard ? await partsFor(tx, booking, amount, record.refundParts) : record.refundParts;
      const decision = { amount, method, reason, by: staff.user.name, at: new Date().toISOString(), failure: null };
      await tx.update(cancellations).set({ refund: decision, refundParts, status: amount === 0 ? "closed" : byCard ? "processing" : "refunded", version: sql`${cancellations.version} + 1` }).where(eq(cancellations.id, id));
      if (booking.row.status !== "cancelled") await setStatus(tx, staff, booking, "cancelled", reason);
      await addHistory(tx, staff, booking, { action: "Refund", after: amount === 0 ? "None" : `${formatEgp(amount)} ${byCard ? "to the card" : "paid by hand"}`, reason });
      if (byCard) await tx.insert(jobs).values({ kind: "refund", payload: { cancellationId: id } });
      return true;
    });
    const record = await find(tx, id);
    return toDetail(staff, record, await loadBooking(tx, record.bookingId, bookingScope(staff)));
  });
}
