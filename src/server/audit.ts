import "server-only";
import { and, asc, count, desc, eq, gte, inArray, lte, or, sql, type SQL } from "drizzle-orm";
import { AUDIT_AREAS, type AuditRow } from "@/lib/api/schemas/admin";
import type { Page } from "@/lib/api/list";
import { db, type Executor } from "./db";
import { cairoDay, contains, readList } from "./list";
import { auditLog, bookings, staffUsers, trips } from "./schema";
import type { Staff } from "./session";

/** The name for changes nobody made by hand, such as an expired hold. */
const SYSTEM = "TripIt";

type Entry = Pick<AuditRow, "area" | "record" | "action"> & Partial<Pick<AuditRow, "before" | "after" | "reason">>;

/** Give it the transaction of the change, so one is never saved without the other. `by` is a name when it was a family. */
export async function addAudit(tx: Executor, by: Staff | string | null, { record, ...entry }: Entry): Promise<void> {
  await tx.insert(auditLog).values({ ...entry, recordId: record.id, recordLabel: record.label, actorId: typeof by === "object" ? by?.user.id : null, by: typeof by === "string" ? by : (by?.user.name ?? SYSTEM) });
}

export async function listAudit(staff: Staff, request: Request): Promise<Page<AuditRow>> {
  const { q, sort, page, pageSize, from, to, values } = readList(request);
  const [people, areas, records] = [values("person"), values("area"), values("record")];
  const day = cairoDay(auditLog.at);
  const own = db().select({ id: trips.id }).from(trips).where(eq(trips.managerId, staff.user.id));
  const tests: (SQL | undefined)[] = [
    q ? or(contains(auditLog.recordLabel, q), contains(auditLog.action, q), contains(auditLog.reason, q)) : undefined,
    people.length ? inArray(auditLog.by, people) : undefined,
    areas.length ? inArray(auditLog.area, AUDIT_AREAS.filter((area) => areas.includes(area))) : undefined,
    records.length ? inArray(auditLog.recordId, records) : undefined,
    from ? gte(day, from) : undefined,
    to ? lte(day, to) : undefined,
    // Someone who only sees their trips only sees what happened to those trips and their bookings.
    staff.scope === "assigned" ? or(and(eq(auditLog.area, "trip"), inArray(auditLog.recordId, own)), and(eq(auditLog.area, "booking"), inArray(auditLog.recordId, db().select({ id: bookings.id }).from(bookings).where(inArray(bookings.tripId, own))))) : undefined,
  ];
  const where = and(...tests);
  const order = sort === "at" ? [asc(auditLog.at), asc(auditLog.seq)] : [desc(auditLog.at), desc(auditLog.seq)];
  const [rows, [{ rowCount }]] = await Promise.all([
    db().select().from(auditLog).where(where).orderBy(...order).limit(pageSize).offset((page - 1) * pageSize),
    db().select({ rowCount: count() }).from(auditLog).where(where),
  ]);
  return {
    rows: rows.map(({ seq, at, by, area, recordId, recordLabel, action, before, after, reason }) => ({ id: `aud-${seq}`, at: at.toISOString(), by, area, record: { id: recordId, label: recordLabel }, action, before, after, reason })),
    rowCount,
  };
}

export async function auditPeople(): Promise<string[]> {
  const people = await db().select({ name: staffUsers.name }).from(staffUsers).orderBy(sql`lower(${staffUsers.name})`);
  return [...new Set([...people.map(({ name }) => name), SYSTEM])];
}
