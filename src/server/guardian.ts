import "server-only";
import { and, eq } from "drizzle-orm";
import { addHistory, isActive, loadBookings } from "./bookings";
import { newCode, spendCode } from "./codes";
import { db, type Executor } from "./db";
import { notFound } from "./errors";
import { newId } from "./ids";
import { fillMessage, TEMPLATES } from "./messages";
import { assertOpen } from "./my-bookings";
import { countTry } from "./rate-limit";
import { bookings, messages, orders } from "./schema";
import { sendWhatsApp } from "./whatsapp";

const KEY = (token: string) => `sign:${token}`;

/** The travellers that one link is for. The link of a booking that is over opens nothing. */
async function travellersOf(tx: Executor, token: string) {
  const list = (await loadBookings(tx, eq(bookings.signToken, token))).filter(({ row }) => isActive(row));
  if (!list.length) throw notFound("this permission slip");
  return list;
}

/** Only what the guardian needs to know what they sign for. */
export async function signSession(token: string, tx: Executor = db()) {
  const list = await travellersOf(tx, token);
  return {
    token,
    tripName: list[0].trip.name,
    travellerName: list.map(({ row }) => row.travellerName).join(", "),
    // No trip can ask for it yet: the trip editor has no switch for it.
    askIdLast4: false,
    alreadySigned: list.every(({ row }) => row.permission === "signed"),
  };
}

/** The code only goes to the number that the family gave (WEB-120). The text that is kept has no code in it. */
export async function sendSignCode(token: string, ip: string): Promise<void> {
  await countTry(`sign-code:${ip}`, 30);
  const list = await travellersOf(db(), token);
  const { row, trip } = list[0];
  if (row.permission === "signed" || !row.guardian) return;
  assertOpen(list);
  const fields = { traveller_name: list.map((item) => item.row.travellerName).join(", "), trip_name: trip.name };
  const code = await newCode(db(), KEY(token));
  await sendWhatsApp(row.guardian.phone, (await fillMessage(db(), "tpl-guardian", { ...fields, code })).body);
  const { name, channel } = TEMPLATES.get("tpl-guardian")!;
  await db().insert(messages).values({ id: newId("msg"), bookingId: row.id, name, channel, recipient: row.guardian.phone, body: (await fillMessage(db(), "tpl-guardian", { ...fields, code: "••••••" })).body, status: "sent" });
}

export async function signAsGuardian(token: string, { code, fullName, relation, idLast4 }: { code: string; fullName: string; relation: "parent" | "legal_guardian"; idLast4: string | null }, ip: string) {
  await countTry(`sign:${ip}`, 60);
  const before = await signSession(token);
  // A second signature changes nothing (WEB-121).
  if (before.alreadySigned) return before;
  assertOpen(await travellersOf(db(), token));
  await spendCode(KEY(token), code);
  return db().transaction(async (tx) => {
    const [{ row }] = await travellersOf(tx, token);
    await tx.select({ id: orders.id }).from(orders).where(eq(orders.id, row.orderId)).for("update");
    for (const booking of await travellersOf(tx, token)) {
      if (booking.row.permission === "signed") continue;
      await tx.update(bookings).set({ permission: "signed", guardianSignature: { name: fullName, relation, idLast4, at: new Date().toISOString() } }).where(and(eq(bookings.id, booking.row.id)));
      await addHistory(tx, fullName, booking, { action: "Guardian signed", after: relation === "parent" ? "Parent" : "Legal guardian" });
    }
    return signSession(token, tx);
  });
}
