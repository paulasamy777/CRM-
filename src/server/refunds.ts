import "server-only";
import { eq, sql } from "drizzle-orm";
import { formatEgp } from "@/lib/money";
import { addHistory, loadBooking } from "./bookings";
import { db } from "./db";
import { refundTransaction } from "./paymob";
import { cancellations, type RefundPart } from "./schema";

/**
 * Sends a decided refund to Paymob. Each part is marked as sent before the call. If the server stops, or the
 * answer never comes, the part stays "sent" and nobody sends it again by itself: staff look at Paymob first.
 */
export async function sendRefund(id: string): Promise<void> {
  const [record] = await db().select().from(cancellations).where(eq(cancellations.id, id));
  if (record?.status !== "processing") return;
  let parts: RefundPart[] = record.refundParts;
  const save = (index: number, state: RefundPart["state"]) => {
    parts = parts.map((part, position) => (position === index ? { ...part, state } : part));
    return db().update(cancellations).set({ refundParts: parts }).where(eq(cancellations.id, id));
  };
  let failure: string | null = null;
  for (const [index, part] of parts.entries()) {
    if (part.state === "done") continue;
    if (part.state === "sent") {
      failure = "We do not know if Paymob made this refund. Look for it in the Paymob dashboard first.";
      break;
    }
    await save(index, "sent");
    try {
      const { done } = await refundTransaction(part.transactionId, part.amount);
      await save(index, done ? "done" : "waiting");
      if (!done) failure = "Paymob refused the refund.";
    } catch {
      failure = "Paymob did not answer. Look in the Paymob dashboard if the refund is there before you try again.";
    }
    if (failure) break;
  }
  await db().transaction(async (tx) => {
    const booking = await loadBooking(tx, record.bookingId);
    await tx.update(cancellations).set({ status: failure ? "failed" : "refunded", refund: { ...record.refund!, failure }, version: sql`${cancellations.version} + 1` }).where(eq(cancellations.id, id));
    await addHistory(tx, null, booking, failure ? { action: "Refund failed", reason: failure } : { action: "Refund confirmed", after: formatEgp(record.refund!.amount) });
  });
}
