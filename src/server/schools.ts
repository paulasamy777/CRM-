import "server-only";
import { and, eq, ne, or, sql } from "drizzle-orm";
import { listRows } from "@/lib/api/listRows";
import type { ListParams, Page } from "@/lib/api/list";
import type { SchoolDetail, SchoolInput, SchoolRow } from "@/lib/api/schemas/directory";
import { addAudit } from "./audit";
import { db, type Executor, type Tx } from "./db";
import { conflict, invalid, notFound } from "./errors";
import { newId } from "./ids";
import { bookings, schools, trips } from "./schema";
import { can, type Staff } from "./session";
import { loadTrips, TAKES_SEAT } from "./trips";

export async function listSchools(params: ListParams): Promise<Page<SchoolRow>> {
  const rows = await db().select().from(schools);
  const count = sql<number>`count(*)::int`;
  const [tripCounts, students] = await Promise.all([
    db().select({ id: trips.schoolId, count }).from(trips).groupBy(trips.schoolId),
    db().select({ id: bookings.schoolId, count }).from(bookings).where(TAKES_SEAT).groupBy(bookings.schoolId),
  ]);
  const of = (list: { id: string | null; count: number }[], id: string) => list.find((row) => row.id === id)?.count ?? 0;
  return listRows(
    rows.map(({ id, name, code, coordinators }): SchoolRow => ({ id, name, code, coordinatorName: coordinators[0]?.name ?? null, trips: of(tripCounts, id), students: of(students, id) })),
    params,
    { search: (row) => [row.name, row.code, row.coordinatorName], sorts: { name: (row) => row.name, trips: (row) => row.trips, students: (row) => row.students }, defaultSort: "name" },
  );
}

async function detail(tx: Executor, staff: Staff, id: string): Promise<SchoolDetail> {
  const [school] = await tx.select().from(schools).where(eq(schools.id, id));
  if (!school) throw notFound("this school");
  const theirs = await loadTrips(tx, eq(trips.schoolId, id));
  return {
    ...school,
    trips: theirs
      .map(({ id: tripId, basics, status, visibility, seatsBooked }) => ({ id: tripId, name: basics.name, startDate: basics.startDate, endDate: basics.endDate, status, seats: visibility.seats, seatsBooked, privateLink: status === "published" ? visibility.privateLink : null }))
      .toSorted((a, b) => b.startDate.localeCompare(a.startDate)),
    canEdit: can(staff, "directory.manage"),
  };
}

export const getSchool = (staff: Staff, id: string) => detail(db(), staff, id);

async function check(tx: Tx, input: SchoolInput, id = "") {
  const others = await tx
    .select({ name: schools.name, code: schools.code })
    .from(schools)
    .where(and(ne(schools.id, id), or(eq(sql`lower(${schools.name})`, input.name.toLowerCase()), eq(schools.code, input.code))));
  if (others.some((school) => school.name.toLowerCase() === input.name.toLowerCase())) throw invalid(`${input.name} is already in the list.`);
  if (others.length) throw invalid(`Another school uses the code ${input.code}.`);
  const [trip] = await tx.select({ id: trips.id }).from(trips).where(and(eq(trips.code, input.code), ne(trips.schoolId, id)));
  if (trip) throw invalid(`A trip of another school uses the code ${input.code}.`);
}

export function createSchool(staff: Staff, input: SchoolInput): Promise<{ id: string }> {
  return db().transaction(async (tx) => {
    await check(tx, input);
    const id = newId("sch");
    await tx.insert(schools).values({ id, ...input });
    await addAudit(tx, staff, { area: "school", record: { id, label: input.name }, action: "School added" });
    return { id };
  });
}

/** A new code does not change the trips that already exist. Each trip keeps its own. */
export function saveSchool(staff: Staff, id: string, { version, ...input }: Partial<SchoolInput> & { version: number }): Promise<SchoolDetail> {
  return db().transaction(async (tx) => {
    const [school] = await tx.select().from(schools).where(eq(schools.id, id)).for("update");
    if (!school) throw notFound("this school");
    if (school.version !== version) throw conflict();
    const next = { ...school, ...input };
    await check(tx, next, id);
    await tx.update(schools).set({ name: next.name, code: next.code, coordinators: next.coordinators, version: version + 1 }).where(eq(schools.id, id));
    const names = (list: SchoolInput["coordinators"]) => list.map((person) => person.name).join(", ") || "None";
    const record = { id, label: school.name };
    if (next.name !== school.name) await addAudit(tx, staff, { area: "school", record, action: "Name", before: school.name, after: next.name });
    if (next.code !== school.code) await addAudit(tx, staff, { area: "school", record, action: "School code", before: school.code, after: next.code });
    if (input.coordinators) await addAudit(tx, staff, { area: "school", record, action: "Coordinators", before: names(school.coordinators), after: names(input.coordinators) });
    return detail(tx, staff, id);
  });
}
