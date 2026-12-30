import "server-only";
import { and, asc, desc, eq, inArray, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { listRows } from "@/lib/api/listRows";
import type { BulkTarget, ListParams, Page } from "@/lib/api/list";
import type { BookingAction, BookingDetail, BookingEdit, BookingOptions, BookingRow, BookingStatus, BulkStatusInput, Installment, RoomPick } from "@/lib/api/schemas/booking";
import type { BulkResult } from "@/lib/api/schemas/bulk";
import { cairoDate, daysBetween, formatDateTime } from "@/lib/dates";
import { lateFeeFor } from "@/lib/lateFee";
import { addAudit } from "./audit";
import { db, type Executor, type Tx } from "./db";
import { serverEnv } from "./env";
import { conflict, invalid, notFound } from "./errors";
import { familyName } from "./family-session";
import { newId } from "./ids";
import { auditLog, bookingNotes, bookings, cancellations, documents, families, installments, messages, orders, payments, places, schools, trips, units } from "./schema";
import { can, type Staff } from "./session";
import { getSettings } from "./settings";
import { seatsByTrip, seatsChanged, tripScope, TAKES_SEAT } from "./trips";

type PaymentRow = typeof payments.$inferSelect;
export type BookingInstallment = typeof installments.$inferSelect & { status: Installment["status"]; payment: PaymentRow | null };

/** A booking with everything that belongs to it. Lists, details, payments and documents all start from this. */
export interface LoadedBooking {
  row: typeof bookings.$inferSelect;
  trip: typeof trips.$inferSelect;
  family: typeof families.$inferSelect;
  schoolName: string | null;
  installments: BookingInstallment[];
  payments: PaymentRow[];
  document: typeof documents.$inferSelect;
  friend: { id: string; name: string; pick: string | null } | null;
  places: { rooms: string | null; buses: string | null };
}

export const codeOf = (row: { number: number }) => `TP-${row.number}`;
export const isActive = (row: { status: BookingStatus }) => row.status === "held" || row.status === "confirmed";
/** `= any(...)` sends one parameter however long the list is. */
export const anyOf = (column: SQLWrapper, ids: string[]): SQL => sql`${column} = any(${sql.param(ids)}::text[])`;
export const STATUS: Record<BookingStatus, string> = { held: "Held", confirmed: "Confirmed", cancelled: "Cancelled", expired: "Expired" };

/** The fee is worked out from the rule and the day until it is paid or waived (PAY-04). */
function withStatus(item: typeof installments.$inferSelect, row: LoadedBooking["row"], payment: PaymentRow | undefined, today: string): BookingInstallment {
  const late = daysBetween(item.dueDate, today);
  const isLate = late > 0 && row.status === "confirmed" && !item.paidAt && !item.waived;
  const status = item.paidAt
    ? "paid"
    : // Nothing is late before the first payment. The hold is the deadline then.
      row.status === "held"
      ? late < 0 ? "upcoming" : "due"
      : late > 0 ? "overdue" : late === 0 ? "due" : "upcoming";
  return { ...item, lateFee: isLate ? lateFeeFor(row.lateFee, item.amount, late) : item.lateFee, status, payment: payment ?? null };
}

function byBooking<T extends { bookingId: string }>(rows: T[]): (id: string) => T[] {
  const groups = Map.groupBy(rows, (row) => row.bookingId);
  return (id) => groups.get(id) ?? [];
}

export async function loadBookings(tx: Executor, where?: SQL): Promise<LoadedBooking[]> {
  const rows = await tx
    .select({ row: bookings, trip: trips, family: families, schoolName: schools.name })
    .from(bookings)
    .innerJoin(trips, eq(trips.id, bookings.tripId))
    .innerJoin(families, eq(families.id, bookings.familyId))
    .leftJoin(schools, eq(schools.id, bookings.schoolId))
    .where(where)
    .orderBy(asc(bookings.number));
  const ids = rows.map(({ row }) => row.id);
  // One after the other: a transaction has one connection.
  const items = byBooking(await tx.select().from(installments).where(anyOf(installments.bookingId, ids)).orderBy(asc(installments.sequence)));
  const paid = byBooking(await tx.select().from(payments).where(anyOf(payments.bookingId, ids)).orderBy(asc(payments.receivedAt)));
  const files = new Map((await tx.select().from(documents).where(anyOf(documents.bookingId, ids))).map((item) => [item.bookingId, item]));
  const spots = byBooking(await tx.select({ bookingId: places.bookingId, kind: places.kind, seat: places.seat, name: units.name }).from(places).innerJoin(units, eq(units.id, places.unitId)).where(anyOf(places.bookingId, ids)));
  const friends = new Map((await tx.select({ id: bookings.id, name: bookings.travellerName, pick: bookings.roomPick }).from(bookings).where(anyOf(bookings.id, rows.flatMap(({ row }) => row.roomPick ?? [])))).map((item) => [item.id, item]));
  const today = cairoDate();
  return rows.map(({ row, ...rest }) => {
    const place = (kind: "rooms" | "buses") => {
      const spot = spots(row.id).find((item) => item.kind === kind);
      return spot ? (spot.seat ? `${spot.name}, seat ${spot.seat}` : spot.name) : null;
    };
    const money = paid(row.id);
    return {
      row,
      ...rest,
      installments: items(row.id).map((item) => withStatus(item, row, money.find((payment) => payment.installmentId === item.id), today)),
      payments: money,
      document: files.get(row.id)!,
      friend: friends.get(row.roomPick ?? "") ?? null,
      places: { rooms: place("rooms"), buses: place("buses") },
    };
  });
}

/** What this person may see (RBAC-01). */
export const bookingScope = (staff: Staff): SQL | undefined => tripScope(staff);

export async function loadBooking(tx: Executor, id: string, where?: SQL): Promise<LoadedBooking> {
  const [booking] = await loadBookings(tx, and(eq(bookings.id, id), where));
  if (!booking) throw notFound("this booking");
  return booking;
}

/** Changes to one booking, or to its brothers and sisters, wait for each other. So what was checked is still true when it is saved. */
export async function lockBooking(tx: Tx, staff: Staff | null, id: string, version?: number): Promise<LoadedBooking> {
  await tx.select({ id: orders.id }).from(orders).where(inArray(orders.id, tx.select({ id: bookings.orderId }).from(bookings).where(eq(bookings.id, id)))).for("update");
  const booking = await loadBooking(tx, id, staff ? bookingScope(staff) : undefined);
  if (version !== undefined && booking.row.version !== version) throw conflict();
  return booking;
}

type Change = { action: string; before?: string | null; after?: string | null; reason?: string | null };

/** Every change to a booking leaves a line and makes a new version (RBAC-06). `by` is a name when it was the family. */
export async function addHistory(tx: Tx, by: Staff | string | null, { row }: Pick<LoadedBooking, "row">, ...changes: Change[]): Promise<void> {
  for (const change of changes) await addAudit(tx, by, { area: "booking", record: { id: row.id, label: `${codeOf(row)}, ${row.travellerName}` }, ...change });
  await tx.update(bookings).set({ version: sql`${bookings.version} + ${changes.length}` }).where(eq(bookings.id, row.id));
}

const sum = (items: { amount: number }[]) => items.reduce((total, item) => total + item.amount, 0);
export const unpaidOf = (booking: LoadedBooking) => booking.installments.filter((item) => !item.paidAt);
/** Payment waits until the slip is signed (WEB-54). */
export const waitsForSlip = ({ row }: LoadedBooking) => row.permission === "awaiting_guardian" || row.permission === "awaiting_booker";
export const signLink = (token: string) => new URL(`/sign/${token}`, serverEnv().WEBSITE_ORIGIN).href;

const ALLOWED: Record<BookingStatus, BookingStatus[]> = { held: ["expired"], expired: ["held"], confirmed: [], cancelled: [] };

function roomOf({ row, trip, friend }: LoadedBooking): RoomPick {
  if (!trip.room.enabled) return { state: "off", friend: null };
  return friend ? { state: friend.pick === row.id ? "matched" : "waiting", friend: friend.name } : { state: "none", friend: null };
}

export function toBookingRow(booking: LoadedBooking): BookingRow {
  const { row, trip, family, installments: items } = booking;
  const unpaid = unpaidOf(booking);
  const next = unpaid.at(0);
  const owes = isActive(row);
  return {
    id: row.id,
    code: codeOf(row),
    tripId: trip.id,
    tripName: trip.name,
    schoolName: booking.schoolName,
    travellerName: row.travellerName,
    grade: row.grade,
    gender: row.gender,
    nationality: row.nationality,
    bookerName: familyName(family),
    bookerPhone: family.phone,
    status: row.status,
    permission: row.permission,
    installments: { paid: items.length - unpaid.length, total: items.length, overdue: row.status === "confirmed" && next?.status === "overdue", dueToday: owes && next?.dueDate === cairoDate() },
    nextDueDate: owes && next ? next.dueDate : null,
    outstanding: owes ? sum(unpaid) : 0,
    document: booking.document.status,
    room: roomOf(booking),
    busSeat: booking.places.buses,
    dietary: row.health.dietary === "None" ? null : row.health.dietary,
    createdAt: row.createdAt.toISOString(),
    allowedStatuses: ALLOWED[row.status],
  };
}

export async function toBookingDetail(tx: Executor, staff: Staff, booking: LoadedBooking): Promise<BookingDetail> {
  const { row, trip, family, document, installments: items } = booking;
  const unpaid = unpaidOf(booking);
  const active = isActive(row);
  const [open] = await tx.select({ id: cancellations.id }).from(cancellations).where(and(eq(cancellations.bookingId, row.id), eq(cancellations.status, "requested")));
  const notes = await tx.select().from(bookingNotes).where(eq(bookingNotes.bookingId, row.id)).orderBy(desc(bookingNotes.at));
  const sent = await tx.select().from(messages).where(eq(messages.bookingId, row.id)).orderBy(desc(messages.at));
  const history = await tx.select().from(auditLog).where(and(eq(auditLog.area, "booking"), eq(auditLog.recordId, row.id))).orderBy(desc(auditLog.seq));
  const allowed: [BookingAction, boolean][] = [
    ["edit", can(staff, "bookings.manage")],
    ["note", can(staff, "bookings.manage")],
    ["record_payment", can(staff, "payments.record") && active && unpaid.length > 0 && !waitsForSlip(booking)],
    ["waive_late_fee", can(staff, "payments.waive") && unpaid.some((item) => item.lateFee > 0)],
    ["extend_hold", can(staff, "bookings.manage") && row.status === "held"],
    ["remind_payment", can(staff, "bookings.manage") && row.status === "confirmed" && unpaid.length > 0],
    ["remind_document", can(staff, "bookings.manage") && active && (document.status === "missing" || document.status === "rejected")],
    ["cancel", can(staff, "payments.refund") && active],
  ];
  return {
    id: row.id,
    code: codeOf(row),
    version: row.version,
    status: row.status,
    permission: row.permission,
    createdAt: row.createdAt.toISOString(),
    holdExpiresAt: row.status === "held" ? (row.holdExpiresAt?.toISOString() ?? null) : null,
    trip: { id: trip.id, name: trip.name, startDate: trip.startDate, endDate: trip.endDate, schoolName: booking.schoolName },
    traveller: { name: row.travellerName, dateOfBirth: row.dateOfBirth, gender: row.gender, nationality: row.nationality, idNumber: row.idNumber, email: row.email, grade: row.grade },
    booker: { familyId: family.id, name: familyName(family), email: family.email, phone: family.phone },
    guardian: row.guardian,
    emergency: row.emergency,
    health: row.health,
    installments: items.map(({ id, label, amount, lateFee, waived, dueDate, status, payment }) => ({
      id,
      label,
      amount,
      lateFee,
      waived,
      dueDate,
      status,
      payment: payment && { method: payment.method, amount: payment.amount, receivedAt: payment.receivedAt.toISOString(), recordedBy: payment.recordedBy, note: payment.note, ...(can(staff, "finance.view") ? { cardFee: payment.cardFee } : {}) },
    })),
    money: { total: sum(items), discount: row.discount, paid: sum(booking.payments), outstanding: active ? sum(unpaid) : 0, lateFees: active ? unpaid.reduce((total, item) => total + item.lateFee, 0) : 0 },
    addons: row.addons,
    document: { id: document.id, status: document.status, type: document.type, submittedAt: document.submittedAt?.toISOString() ?? null, deadline: trip.documents.deadline, rejectionReason: document.status === "rejected" ? (document.rejection?.reason ?? null) : null },
    slip: { signedBy: row.signedBy, signedAt: row.signedAt?.toISOString() ?? null, termsVersion: row.termsVersion, guardianLink: row.permission === "awaiting_guardian" && row.signToken ? signLink(row.signToken) : null },
    room: roomOf(booking),
    roomName: booking.places.rooms,
    busSeat: booking.places.buses,
    boardingCode: row.status === "confirmed" ? codeOf(row).replace("TP-", "TRP ") : null,
    cancellationId: open?.id ?? null,
    notes: notes.map(({ id, at, by, text }) => ({ id, at: at.toISOString(), by, text })),
    messages: sent.flatMap(({ id, at, name, channel, status }) => (status === "waiting" ? [] : [{ id, at: at.toISOString(), name, channel, status }])),
    history: history.map(({ seq, at, by, action, before, after, reason }) => ({ id: `aud-${seq}`, at: at.toISOString(), by, action, before, after, reason })),
    allowedActions: allowed.filter(([, isOn]) => isOn).map(([action]) => action),
  };
}

export const getBooking = async (staff: Staff, id: string) => toBookingDetail(db(), staff, await loadBooking(db(), id, bookingScope(staff)));

export async function listBookings(staff: Staff, params: ListParams): Promise<Page<BookingRow>> {
  const loaded = new Map((await loadBookings(db(), bookingScope(staff))).map((booking) => [booking.row.id, booking]));
  const isRowActive = (row: BookingRow) => row.status === "held" || row.status === "confirmed";
  return listRows([...loaded.values()].map(toBookingRow), params, {
    search: (row) => [row.travellerName, row.bookerName, row.code, row.bookerPhone],
    filters: {
      trip: (row, value) => row.tripId === value,
      school: (row, value) => loaded.get(row.id)!.row.schoolId === value,
      family: (row, value) => loaded.get(row.id)!.row.familyId === value,
      status: (row, value) => row.status === value,
      payment: (row, value) => (value === "overdue" ? row.installments.overdue : value === "paid" ? row.installments.paid === row.installments.total : row.outstanding > 0 && !row.installments.overdue),
      document: (row, value) => row.document === value,
      gender: (row, value) => row.gender === value,
      nationality: (row, value) => row.nationality === value,
    },
    views: {
      all: () => true,
      overdue: (row) => row.installments.overdue,
      "no-id": (row) => row.document === "missing" && isRowActive(row),
      "no-room": (row) => row.room.state === "none" && isRowActive(row),
    },
    sorts: {
      name: (row) => row.travellerName,
      payment: (row) => (row.installments.overdue ? -1 : row.installments.paid / row.installments.total),
      due: (row) => row.nextDueDate,
      document: (row) => row.document,
      status: (row) => row.status,
      outstanding: (row) => row.outstanding,
      created: (row) => row.createdAt,
    },
    defaultSort: "name",
    date: (row) => cairoDate(new Date(row.createdAt)),
    totals: {
      outstanding: (row) => row.outstanding,
      overdue: (row) => (row.status === "confirmed" ? sum(loaded.get(row.id)!.installments.filter((item) => item.status === "overdue")) : 0),
    },
  });
}

/** The rows that were ticked, or every row that the filter finds. */
export async function targetIds(staff: Staff, target: BulkTarget): Promise<string[]> {
  const { rows } = await listBookings(staff, { ...("ids" in target ? { filters: {} } : target.filter), page: 1, pageSize: Number.MAX_SAFE_INTEGER });
  return rows.map((row) => row.id).filter((id) => !("ids" in target) || target.ids.includes(id));
}

export async function bookingOptions(staff: Staff): Promise<BookingOptions> {
  const list = await db().select().from(trips).where(and(sql`${trips.status} <> 'draft'`, tripScope(staff))).orderBy(asc(trips.startDate), asc(trips.name));
  const seats = await seatsByTrip(db());
  const people = await db().selectDistinct({ nationality: bookings.nationality }).from(bookings);
  return {
    trips: list.map(({ id, name, startDate, endDate, seats: total }) => ({ id, name, startDate, endDate, seats: total, booked: seats.get(id) ?? 0 })),
    schools: await db().select({ id: schools.id, name: schools.name }).from(schools).orderBy(sql`lower(${schools.name})`),
    nationalities: people.map((row) => row.nationality).toSorted(),
  };
}

const NAMES = { name: "Name", dateOfBirth: "Date of birth", gender: "Gender", nationality: "Nationality", idNumber: "ID number", grade: "Grade", email: "Email", phone: "Phone", dietary: "Food needs", medical: "Medical notes", requests: "Special requests" };

/** Runs a change, and says it plainly when the same ID number is already on this trip. */
export async function oncePerTrip<T>(work: Promise<T>, failure: () => Error): Promise<T> {
  try {
    return await work;
  } catch (error) {
    const cause = (error as { cause?: { constraint?: string } }).cause;
    throw cause?.constraint === "bookings_once_per_trip" ? failure() : error;
  }
}

export function editBooking(staff: Staff, id: string, { version, reason, ...changes }: BookingEdit): Promise<BookingDetail> {
  return oncePerTrip(
    db().transaction(async (tx) => {
      const booking = await lockBooking(tx, staff, id, version);
      const { row } = booking;
      const lines: Change[] = [];
      /** The new value, with a line for every field that changed. */
      const merge = <T extends object>(before: T, patch: Partial<T> | null | undefined, isPrivate: (key: string) => boolean = () => false): T => {
        for (const [key, value] of Object.entries(patch ?? {})) {
          const old = (before as Record<string, string | null>)[key];
          if (value === undefined || old === value) continue;
          // Health and ID numbers stay out of the history text, which more people can read.
          lines.push({ action: NAMES[key as keyof typeof NAMES] ?? key, before: isPrivate(key) ? null : old, after: isPrivate(key) ? "Changed" : (value as string | null), reason });
        }
        return { ...before, ...patch };
      };
      const { name, dateOfBirth, gender, nationality, idNumber, email, grade } = merge({ name: row.travellerName, dateOfBirth: row.dateOfBirth, gender: row.gender, nationality: row.nationality, idNumber: row.idNumber, email: row.email, grade: row.grade }, changes.traveller, (key) => key === "idNumber");
      const emergency = merge(row.emergency, changes.emergency);
      const health = merge(row.health, changes.health, () => true);
      const guardian = row.guardian && merge(row.guardian, changes.guardian);
      await tx.update(bookings).set({ travellerName: name, dateOfBirth, gender, nationality, idNumber, email, grade, emergency, health, guardian }).where(eq(bookings.id, id));
      await addHistory(tx, staff, booking, ...lines);
      return toBookingDetail(tx, staff, await loadBooking(tx, id));
    }),
    () => invalid("Another booking on this trip has this ID number.", { idNumber: "Already on this trip." }),
  );
}

/** The one field that is changed inside the table. */
export function saveDietary(staff: Staff, id: string, dietary: string): Promise<void> {
  return db().transaction(async (tx) => {
    const booking = await lockBooking(tx, staff, id);
    const next = dietary.trim() || "None";
    if (next === booking.row.health.dietary) return;
    await tx.update(bookings).set({ health: { ...booking.row.health, dietary: next } }).where(eq(bookings.id, id));
    await addHistory(tx, staff, booking, { action: NAMES.dietary, after: "Changed" });
  });
}

export function addNote(staff: Staff, id: string, text: string): Promise<BookingDetail> {
  return db().transaction(async (tx) => {
    const booking = await loadBooking(tx, id, bookingScope(staff));
    await tx.insert(bookingNotes).values({ id: newId("note"), bookingId: id, by: staff.user.name, text });
    return toBookingDetail(tx, staff, booking);
  });
}

export function extendHold(staff: Staff, id: string, { version, hours, reason }: { version: number; hours: number; reason: string }): Promise<BookingDetail> {
  return db().transaction(async (tx) => {
    const booking = await lockBooking(tx, staff, id, version);
    const { holdExpiresAt: before, status, orderId } = booking.row;
    if (status !== "held" || !before) throw invalid("Only a held booking has a hold.");
    const next = new Date(Math.max(before.getTime(), Date.now()) + hours * 3_600_000);
    // Brothers and sisters are paid together, so their seats are held together.
    const together = await loadBookings(tx, and(eq(bookings.orderId, orderId), eq(bookings.status, "held")));
    await tx.update(bookings).set({ holdExpiresAt: next }).where(inArray(bookings.id, together.map((item) => item.row.id)));
    for (const item of together) await addHistory(tx, staff, item, { action: "Hold", before: formatDateTime(before.toISOString()), after: formatDateTime(next.toISOString()), reason });
    return toBookingDetail(tx, staff, await loadBooking(tx, id));
  });
}

/** Gives back what a booking kept from others: its place in a room and on a bus, and the friends who wait for it. */
export async function release(tx: Tx, id: string): Promise<void> {
  await tx.delete(places).where(eq(places.bookingId, id));
  await tx.update(bookings).set({ roomPick: null }).where(eq(bookings.roomPick, id));
  await tx.update(bookings).set({ roomPick: null }).where(eq(bookings.id, id));
}

/** Seats are counted while the trip is locked, so the last one is never sold twice. */
export async function lockSeats(tx: Tx, tripId: string): Promise<number> {
  const [trip] = await tx.select({ seats: trips.seats }).from(trips).where(eq(trips.id, tripId)).for("update");
  const [{ taken }] = await tx.select({ taken: sql<number>`count(*)::int` }).from(bookings).where(and(eq(bookings.tripId, tripId), TAKES_SEAT));
  return trip.seats - taken;
}

export async function setStatus(tx: Tx, by: Staff | null, booking: LoadedBooking, status: BookingStatus, reason: string): Promise<void> {
  await tx.update(bookings).set({ status, holdExpiresAt: null }).where(eq(bookings.id, booking.row.id));
  if (status === "expired" || status === "cancelled") await release(tx, booking.row.id);
  if (isActive({ status }) !== isActive(booking.row)) await seatsChanged(tx, booking.row.tripId);
  await addHistory(tx, by, booking, { action: "Status", before: STATUS[booking.row.status], after: STATUS[status], reason });
}

const NOT_POSSIBLE = "Not possible from its status now";

/** Each booking on its own, so one that cannot change does not stop the others (design 6.5). */
export async function changeStatuses(staff: Staff, { target, status, reason }: BulkStatusInput): Promise<BulkResult> {
  const result: BulkResult = { done: [], failed: [] };
  const { holdHours } = (await getSettings()).payments;
  for (const id of await targetIds(staff, target)) {
    let name = "";
    try {
      await oncePerTrip(
        db().transaction(async (tx) => {
          const first = await loadBooking(tx, id, bookingScope(staff));
          name = first.row.travellerName;
          const free = await lockSeats(tx, first.trip.id);
          const booking = await lockBooking(tx, staff, id);
          if (!ALLOWED[booking.row.status].includes(status)) throw invalid(NOT_POSSIBLE);
          if (status === "held" && free < 1) throw invalid("The trip is full");
          await setStatus(tx, staff, booking, status, reason);
          if (status === "held") await tx.update(bookings).set({ holdExpiresAt: new Date(Date.now() + holdHours.card * 3_600_000) }).where(eq(bookings.id, id));
        }),
        () => invalid("This traveller has another booking on the trip"),
      );
      result.done.push(id);
    } catch (error) {
      if (!(error instanceof Error && "status" in error)) throw error;
      result.failed.push({ id, name, reason: error.message });
    }
  }
  return result;
}

/** Holds that ran out give their seats back (WEB-57). */
export async function expireHolds(): Promise<number> {
  const over = await db().select({ id: bookings.id }).from(bookings).where(and(eq(bookings.status, "held"), sql`${bookings.holdExpiresAt} <= now()`));
  for (const { id } of over) {
    await db().transaction(async (tx) => {
      const booking = await lockBooking(tx, null, id);
      if (booking.row.status === "held" && booking.row.holdExpiresAt && booking.row.holdExpiresAt.getTime() <= Date.now()) await setStatus(tx, null, booking, "expired", "The hold ran out");
    });
  }
  return over.length;
}
