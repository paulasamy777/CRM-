import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { cairoDate } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { addHistory, codeOf, lockSeats, waitsForSlip, type LoadedBooking } from "./bookings";
import { db, type Tx } from "./db";
import { serverEnv } from "./env";
import { invalid, notFound } from "./errors";
import type { Family } from "./family-session";
import { newId } from "./ids";
import { assertOpen, lockMine } from "./my-bookings";
import { once } from "./once";
import { isTaken, receive, reload } from "./payments";
import { isSigned, isTestMode, openCheckout, signTransaction } from "./paymob";
import { quote } from "./quote";
import { countTry } from "./rate-limit";
import { bookings, charges, orders, paymentEvents, paymentIssues, payments } from "./schema";

/** Added inside Paymob only. Families never see it, staff with finance.view do (PAY-01, DSH-72). */
const cardFeeFor = (amount: number) => Math.round((amount * serverEnv().CARD_FEE_PERCENT) / 100) + serverEnv().CARD_FEE_FIXED;

/** POST /bookings/:id/pay: works out the amount again, and opens a page at Paymob for it (PAY-03, PAY-07). */
export async function payBooking(family: Family, key: string, settle: "next" | "balance", idempotencyKey: string): Promise<{ paymentId: string; redirectUrl: string }> {
  await countTry(`pay:${family.id}`, 40);
  return db().transaction((tx) =>
    once(tx, `pay:${family.id}:${idempotencyKey}`, async () => {
      const list = await lockMine(tx, family, key);
      assertOpen(list);
      if (list.some(waitsForSlip)) throw new ApiError(409, "slip_first", list[0].row.permission === "awaiting_guardian" ? "You can pay once the guardian signs the permission slip." : "Sign the permission slip first.");
      const quotes = list.map((booking) => quote(booking, settle));
      const face = quotes.reduce((sum, item) => sum + item.total, 0);
      if (!face) throw invalid("There is nothing left to pay.");

      const cardFee = cardFeeFor(face);
      let restFee = cardFee;
      const flat = quotes.flatMap((item) => item.lines);
      const lines = flat.map((line, index) => {
        // Every line carries its share, and the last one the piastres that rounding left over.
        const share = index === flat.length - 1 ? restFee : Math.round((cardFee * (line.amount + line.lateFee)) / face);
        restFee -= share;
        return { ...line, cardFee: share };
      });
      const { row, trip } = list[0];
      const first = list[0].installments.find((item) => item.id === lines[0].installmentId)!;
      const [{ attempt }] = await tx.select({ attempt: sql<number>`count(*)::int + 1` }).from(charges).where(eq(charges.orderId, row.orderId));
      const id = newId("chg");
      const reference = `TRIP-${row.number}-${first.sequence}-${attempt}`;
      const amount = face + cardFee;
      const redirectUrl = await openCheckout({ chargeId: id, reference, amount, tripName: trip.name, payer: family });
      await tx.insert(charges).values({ id, orderId: row.orderId, familyId: family.id, reference, lines, amount, cardFee, redirectUrl });
      return { paymentId: id, redirectUrl };
    }),
  );
}

/** GET /payments/:id/status. The only thing the return page believes (PAY-08, PAY-09). */
export async function paymentStatus(family: Family, id: string) {
  const [charge] = await db().select().from(charges).where(and(eq(charges.id, id), eq(charges.familyId, family.id)));
  if (!charge) throw notFound("this payment");
  if (charge.status !== "paid") return { status: charge.status, bookingCode: null };
  const [booking] = await db().select({ number: bookings.number }).from(payments).innerJoin(bookings, eq(bookings.id, payments.bookingId)).where(eq(payments.chargeId, id)).orderBy(asc(bookings.number)).limit(1);
  // The money came but staff have to look at it first. "Don't pay again" is what the family has to know (PAY-11).
  return booking ? { status: "paid" as const, bookingCode: codeOf(booking) } : { status: "pending" as const, bookingCode: null };
}

interface Transaction {
  id: number | string;
  amount_cents: number;
  currency: string;
  success: boolean;
  pending: boolean;
  is_voided?: boolean;
  is_refunded?: boolean;
  has_parent_transaction?: boolean;
  created_at?: string;
  order?: { id?: number; merchant_order_id?: string | null };
}

type ChargeRow = typeof charges.$inferSelect;

/** Something staff have to look at. Nothing is confirmed by itself (PAY-11). */
async function raise(tx: Tx, charge: ChargeRow, { id, amount_cents, currency }: Transaction, list: LoadedBooking[], kind: "amount" | "currency" | "late", expected = charge.amount): Promise<string> {
  const names = { amount: "The amount is different", currency: "The currency is different", late: "The money came too late" };
  await tx.insert(paymentIssues).values({ id: newId("iss"), bookingId: list[0].row.id, kind, expected, received: amount_cents, currency, transactionId: String(id) });
  await addHistory(tx, null, list[0], { action: "Payment issue", after: `${names[kind]}: ${currency} ${(amount_cents / 100).toFixed(2)}` });
  if (charge.status !== "paid") await tx.update(charges).set({ status: "paid", transactionId: String(id) }).where(eq(charges.id, charge.id));
  return `issue: ${kind}`;
}

async function settle(tx: Tx, charge: ChargeRow, transaction: Transaction): Promise<string> {
  const ids = [...new Set(charge.lines.map((line) => line.bookingId))];
  // The trip first and then the checkout, in the same order as everywhere else.
  const [{ tripId }] = await tx.select({ tripId: orders.tripId }).from(orders).where(eq(orders.id, charge.orderId));
  const free = await lockSeats(tx, tripId);
  await tx.select({ id: orders.id }).from(orders).where(eq(orders.id, charge.orderId)).for("update");
  const [now] = await tx.select().from(charges).where(eq(charges.id, charge.id)).for("update");
  // Paymob sends the same callback again until it gets an answer. Each transaction counts once.
  const [seen] = await tx.select({ id: paymentEvents.id }).from(paymentEvents).where(and(eq(paymentEvents.transactionId, String(transaction.id)), sql`(${paymentEvents.outcome} like 'paid%' or ${paymentEvents.outcome} like 'issue%')`));
  if (seen) return "repeat";
  const list = await reload(tx, ids);
  if (now.status === "paid") return raise(tx, now, transaction, list, "amount", 0);
  if (transaction.currency !== "EGP") return raise(tx, now, transaction, list, "currency");
  if (transaction.amount_cents !== now.amount) return raise(tx, now, transaction, list, "amount");

  const itemOf = new Map(list.flatMap((booking) => booking.installments.map((item) => [item.id, item])));
  if (now.lines.some((line) => itemOf.get(line.installmentId)?.paidAt)) return raise(tx, now, transaction, list, "amount", 0);
  const expired = list.filter(({ row }) => row.status === "expired");
  const cannotReturn = list.some(({ row }) => row.status === "cancelled") || expired.length > free || (await Promise.all(expired.map((booking) => isTaken(tx, booking)))).some(Boolean);
  if (cannotReturn) return raise(tx, now, transaction, list, "late");

  await tx.update(charges).set({ status: "paid", transactionId: String(transaction.id) }).where(eq(charges.id, now.id));
  for (const booking of list) {
    const lines = now.lines.filter((line) => line.bookingId === booking.row.id);
    await receive(
      tx,
      null,
      booking,
      lines.map((line) => ({ installment: itemOf.get(line.installmentId)!, amount: line.amount + line.lateFee, face: line.amount, lateFee: line.lateFee, cardFee: line.cardFee, chargeId: now.id })),
      { method: "card", receivedAt: new Date(), note: null },
    );
  }
  return `paid: ${formatEgp(now.amount - now.cardFee)}`;
}

/** The callback that the shared Ticket Tribe route passes on (PAY-09, PAY-10). Every one is written down. */
export async function paymobCallback(body: { obj?: Transaction }, hmac: string): Promise<{ outcome: string }> {
  const transaction = body.obj;
  if (!transaction?.id || !isSigned(transaction, hmac)) throw new ApiError(401, "bad_signature", "This callback is not signed by Paymob.");
  const reference = transaction.order?.merchant_order_id ?? null;
  return db().transaction(async (tx) => {
    const [charge] = reference ? await tx.select().from(charges).where(eq(charges.reference, reference)) : [];
    let outcome = "unknown reference";
    if (charge) {
      // A refund is a transaction too, and it carries the reference of the payment.
      if (transaction.has_parent_transaction || transaction.is_refunded || transaction.is_voided) outcome = "refund";
      else if (transaction.pending) outcome = "pending";
      else if (transaction.success) outcome = await settle(tx, charge, transaction);
      else {
        await tx.update(charges).set({ status: "failed" }).where(and(eq(charges.id, charge.id), eq(charges.status, "pending"), isNull(charges.transactionId)));
        outcome = "failed";
      }
    }
    await tx.insert(paymentEvents).values({ reference, transactionId: String(transaction.id), outcome, body });
    return { outcome };
  });
}

/* ---- The page that stands in for Paymob until there are keys ---- */

export async function testCheckout(id: string): Promise<Response> {
  if (!isTestMode()) throw notFound("this page");
  const [charge] = await db().select().from(charges).where(eq(charges.id, id));
  if (!charge) throw notFound("this payment");
  const button = (result: string, label: string) => `<button name="result" value="${result}">${label}</button>`;
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Test checkout</title>
<style>body{font:16px/1.5 system-ui;margin:0;display:grid;place-items:center;min-height:100vh;background:#f4f3ee;color:#0a0a09}form{background:#fff;padding:32px;border-radius:16px;width:min(360px,calc(100vw - 80px));display:grid;gap:12px}h1{margin:0;font-size:22px}p{margin:0}button{font:inherit;padding:12px;border-radius:10px;border:1px solid #0a0a09;background:#fff;cursor:pointer}button:first-of-type{background:#fedb00}</style>
<form method="post"><h1>Test checkout</h1><p>This page stands in for Paymob. No money moves.</p><p>${charge.reference}<br>Trip ${formatEgp(charge.amount - charge.cardFee)}<br>Card fee ${formatEgp(charge.cardFee)}<br><strong>Total ${formatEgp(charge.amount)}</strong></p>${button("success", "Pay")}${button("failed", "Decline the card")}${button("pending", "Leave it pending")}</form></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

/** Sends the same signed callback that Paymob would, then the browser back to the website. */
export async function finishTestCheckout(id: string, result: string): Promise<Response> {
  if (!isTestMode()) throw notFound("this page");
  const [charge] = await db().select().from(charges).where(eq(charges.id, id));
  if (!charge) throw notFound("this payment");
  const transaction = { id: `test-${newId("t").slice(-12)}`, amount_cents: charge.amount, currency: "EGP", success: result === "success", pending: result === "pending", created_at: `${cairoDate()}T00:00:00`, order: { id: 0, merchant_order_id: charge.reference } };
  if (charge.status === "pending") await paymobCallback({ obj: transaction }, signTransaction(transaction));
  const page = await returnPage(charge.reference, transaction.success, transaction.pending);
  return new Response(`<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${page}"><a href="${page}">Back to TripIt</a>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

/** The browser coming back proves nothing. It is only sent to the page that asks the API (PAY-09). */
async function returnPage(reference: string | null, success: boolean, pending: boolean): Promise<string> {
  const [charge] = reference ? await db().select({ id: charges.id }).from(charges).where(eq(charges.reference, reference)) : [];
  const path = charge ? `/pay/${success ? "success" : pending ? "pending" : "failed"}?payment=${encodeURIComponent(charge.id)}` : "/my";
  return new URL(path, serverEnv().WEBSITE_ORIGIN).href;
}

export const returnToWebsite = async (search: URLSearchParams) => new Response(null, { status: 303, headers: { Location: await returnPage(search.get("merchant_order_id"), search.get("success") === "true", search.get("pending") === "true"), "Cache-Control": "no-store" } });
