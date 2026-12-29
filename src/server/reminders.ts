import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { BulkResult } from "@/lib/api/schemas/bulk";
import type { ReminderInput, ReminderPreview } from "@/lib/api/schemas/reminder";
import { cairoDate, daysBetween, formatDate, toCairoInput } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { anyOf, bookingScope, isActive, loadBookings, targetIds, unpaidOf, type BookingInstallment, type LoadedBooking } from "./bookings";
import { db, type Tx } from "./db";
import { familyName } from "./family-session";
import { fillMessage, queueMessage } from "./messages";
import { once } from "./once";
import { messageFields, websiteUrl } from "./payments";
import { bookings, trips } from "./schema";
import type { Staff } from "./session";
import { getSettings } from "./settings";
import { assertWhatsApp } from "./whatsapp";

const deadlineOf = ({ trip }: LoadedBooking) => (trip.documents.deadline ? cairoDate(new Date(trip.documents.deadline)) : null);

function paymentMessage(booking: LoadedBooking, item: BookingInstallment) {
  const templateId = item.dueDate < cairoDate() ? "tpl-overdue" : "tpl-installment";
  return { templateId, fields: { ...messageFields(booking), amount_due: formatEgp(item.amount + item.lateFee), due_date: formatDate(item.dueDate), link: websiteUrl(`/my?booking=${booking.row.id}`) } };
}
function documentMessage(booking: LoadedBooking) {
  const deadline = deadlineOf(booking);
  return { templateId: "tpl-id", fields: { ...messageFields(booking), due_date: formatDate(deadline ?? booking.trip.startDate), link: websiteUrl(`/my/id-upload?booking=${booking.row.id}`) } };
}

const needsDocument = ({ document }: LoadedBooking) => document.status === "missing" || document.status === "rejected";

function whySkipped(booking: LoadedBooking, kind: ReminderInput["kind"]): string | null {
  if (!isActive(booking.row)) return "The booking is not active";
  if (kind === "payment") return unpaidOf(booking).length ? null : "Paid in full";
  return needsDocument(booking) ? null : "The ID is already sent or not needed";
}

const messageFor = (booking: LoadedBooking, kind: ReminderInput["kind"]) => (kind === "payment" ? paymentMessage(booking, unpaidOf(booking)[0]) : documentMessage(booking));

async function pick(staff: Staff, { kind, target }: ReminderInput) {
  const ids = await targetIds(staff, target);
  const byId = new Map((await loadBookings(db(), and(anyOf(bookings.id, ids), bookingScope(staff)))).map((booking) => [booking.row.id, booking]));
  const list = ids.flatMap((id) => byId.get(id) ?? []);
  return { send: list.filter((booking) => !whySkipped(booking, kind)), skip: list.filter((booking) => whySkipped(booking, kind)) };
}

/** What will be sent and to whom, before anything is sent (DSH-44). */
export async function previewReminder(staff: Staff, input: ReminderInput): Promise<ReminderPreview> {
  const { send, skip } = await pick(staff, input);
  const first = send.at(0) && messageFor(send[0], input.kind);
  return {
    message: first ? (await fillMessage(db(), first.templateId, first.fields)).body : "",
    recipients: send.map(({ row, family }) => ({ bookingId: row.id, family: familyName(family), traveller: row.travellerName, phone: family.phone })),
    skipped: skip.map((booking) => ({ name: booking.row.travellerName, reason: whySkipped(booking, input.kind)! })),
  };
}

/** The messages go out right after this. What becomes of each one is on the page of its booking (MSG-04). */
export async function sendReminder(staff: Staff, input: ReminderInput, key: string): Promise<BulkResult> {
  assertWhatsApp();
  const { send } = await pick(staff, input);
  return db().transaction((tx) =>
    once(tx, `remind:${staff.user.id}:${key}`, async () => {
      for (const booking of send) await queueMessage(tx, { ...messageFor(booking, input.kind), to: booking.family.phone, bookingId: booking.row.id, name: input.kind === "payment" ? "Payment reminder" : "ID reminder" });
      return { done: send.map((booking) => booking.row.id), failed: [] };
    }),
  );
}

/**
 * The reminder that is due: the one with the fewest days that still covers today. When the server was off
 * on the exact day it goes out later, and a booking made after its day never gets it.
 */
function dueReminder(schedule: number[], daysLeft: number, daysSinceBooking: number): number | null {
  if (daysLeft < 1) return null;
  const next = schedule.filter((days) => days >= daysLeft).toSorted((a, b) => a - b).at(0);
  return next !== undefined && daysSinceBooking >= next - daysLeft ? next : null;
}

/** PAY-06: before a due date, once after it, and before the ID deadline. Only during the day in Cairo. */
export async function sendDueReminders(now = new Date()): Promise<number> {
  const hour = Number(toCairoInput(now.toISOString()).slice(11, 13));
  if (hour < 10 || hour >= 20) return 0;
  const { reminders } = await getSettings();
  const today = cairoDate(now);
  const list = await loadBookings(db(), and(eq(bookings.status, "confirmed"), sql`${trips.startDate} > ${today}`, inArray(trips.status, ["published", "archived"])));
  let sent = 0;
  const send = async (tx: Tx, booking: LoadedBooking, message: { templateId: string; fields: Record<string, string> }, onceKey: string) => {
    if (await queueMessage(tx, { ...message, to: booking.family.phone, bookingId: booking.row.id, onceKey })) sent += 1;
  };
  for (const booking of list) {
    await db().transaction(async (tx) => {
      const age = daysBetween(cairoDate(booking.row.createdAt), today);
      const next = unpaidOf(booking).at(0);
      if (next) {
        const daysLeft = daysBetween(today, next.dueDate);
        const days = dueReminder(reminders.installmentDays, daysLeft, age);
        if (days !== null) await send(tx, booking, paymentMessage(booking, next), `installment:${next.id}:${days}`);
        if (daysLeft < 0 && reminders.installmentOverdue) await send(tx, booking, paymentMessage(booking, next), `overdue:${next.id}`);
      }
      const deadline = deadlineOf(booking);
      const days = deadline && needsDocument(booking) ? dueReminder(reminders.documentDays, daysBetween(today, deadline), age) : null;
      if (days !== null) await send(tx, booking, documentMessage(booking), `document:${booking.row.id}:${deadline}:${days}`);
    });
  }
  return sent;
}
