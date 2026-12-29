import "server-only";
import { eq, sql } from "drizzle-orm";
import { listRows } from "@/lib/api/listRows";
import type { ListParams, Page } from "@/lib/api/list";
import type { FamilyDetail, FamilyRow } from "@/lib/api/schemas/directory";
import { addAudit } from "./audit";
import { loadBookings, toBookingRow, type LoadedBooking } from "./bookings";
import { db, type Executor } from "./db";
import { conflict, invalid, notFound } from "./errors";
import { familyName } from "./family-session";
import { bookings, families } from "./schema";
import { can, type Staff } from "./session";

const outstandingOf = (list: LoadedBooking[]) => list.reduce((sum, booking) => sum + toBookingRow(booking).outstanding, 0);

export async function listFamilies(params: ListParams): Promise<Page<FamilyRow>> {
  const all = Map.groupBy(await loadBookings(db()), (booking) => booking.row.familyId);
  const rows = await db().select().from(families);
  return listRows(
    rows.map((family): FamilyRow => {
      const theirs = all.get(family.id) ?? [];
      return { id: family.id, name: familyName(family), email: family.email, phone: family.phone, createdAt: family.createdAt.toISOString(), travellers: [...new Set(theirs.map((booking) => booking.row.travellerName))], bookings: theirs.length, outstanding: outstandingOf(theirs) };
    }),
    params,
    {
      search: (row) => [row.name, row.email, row.phone, ...row.travellers],
      sorts: { name: (row) => row.name, bookings: (row) => row.bookings, outstanding: (row) => row.outstanding, joined: (row) => row.createdAt },
      defaultSort: "name",
    },
  );
}

export async function getFamily(staff: Staff, id: string, tx: Executor = db()): Promise<FamilyDetail> {
  const [family] = await tx.select().from(families).where(eq(families.id, id));
  if (!family) throw notFound("this family");
  const theirs = await loadBookings(tx, eq(bookings.familyId, id));
  // The same child on two trips is one traveller. The newest booking has the latest details.
  const travellers = new Map(theirs.map((booking) => [`${booking.row.travellerName}|${booking.row.dateOfBirth}`, booking]));
  return {
    id,
    version: family.version,
    name: familyName(family),
    email: family.email,
    phone: family.phone,
    createdAt: family.createdAt.toISOString(),
    paid: theirs.flatMap((booking) => booking.payments).reduce((sum, payment) => sum + payment.amount, 0),
    outstanding: outstandingOf(theirs),
    travellers: [...travellers.values()].map(({ row, schoolName }) => ({ name: row.travellerName, dateOfBirth: row.dateOfBirth, gender: row.gender, nationality: row.nationality, schoolName, grade: row.grade })),
    canEdit: can(staff, "directory.manage"),
  };
}

export function saveFamily(staff: Staff, id: string, { version, name, phone, reason }: { version: number; name: string; phone: string; reason: string }): Promise<FamilyDetail> {
  return db().transaction(async (tx) => {
    const [family] = await tx.select().from(families).where(eq(families.id, id)).for("update");
    if (!family) throw notFound("this family");
    if (family.version !== version) throw conflict();
    const [other] = phone === family.phone ? [] : await tx.select({ id: families.id }).from(families).where(eq(families.phone, phone));
    if (other) throw invalid("Another family signs in with this phone number.", { phone: "Already registered." });
    const [firstName, ...rest] = name.split(/\s+/);
    await tx.update(families).set({ firstName, lastName: rest.join(" "), phone, version: sql`${families.version} + 1` }).where(eq(families.id, id));
    const before = familyName(family);
    for (const [label, old, next] of [["Name", before, name], ["Phone", family.phone, phone]]) if (old !== next) await addAudit(tx, staff, { area: "family", record: { id, label: name }, action: label, before: old, after: next, reason });
    return getFamily(staff, id, tx);
  });
}
