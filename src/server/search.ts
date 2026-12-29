import "server-only";
import { and, asc, eq, or, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import type { SearchResults } from "@/lib/api/schemas/search";
import { formatDateRange } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import { bookingScope } from "./bookings";
import { db } from "./db";
import { contains } from "./list";
import { bookings, families, trips } from "./schema";
import { can, type Staff } from "./session";
import { tripScope } from "./trips";

const LIMIT = 5;

/** 01… and +20… find the same number. */
function finds(q: string, ...columns: SQLWrapper[]): SQL {
  const local = q.replace(/[\s+-]/g, "").replace(/^0(?=1\d)/, "20");
  return or(...columns.flatMap((column) => [contains(column, q), contains(column, local)]))!;
}

/** Ctrl + K: jump to a trip, a booking or a family (DSH-05). Groups the person may not see come back empty. */
export async function search(staff: Staff, q: string): Promise<SearchResults> {
  if (!q.trim()) return { trips: [], bookings: [], families: [] };
  const booker = sql`${families.firstName} || ' ' || ${families.lastName}`;
  const code = sql`'TP-' || ${bookings.number}`;
  const [tripRows, bookingRows, familyRows] = await Promise.all([
    can(staff, "trips.view") ? db().select().from(trips).where(and(finds(q, trips.name, trips.destination), tripScope(staff))).orderBy(asc(trips.startDate)).limit(LIMIT) : [],
    can(staff, "bookings.view")
      ? db().select({ id: bookings.id, name: bookings.travellerName, number: bookings.number, trip: trips.name }).from(bookings).innerJoin(trips, eq(trips.id, bookings.tripId)).innerJoin(families, eq(families.id, bookings.familyId)).where(and(finds(q, bookings.travellerName, code, booker, families.phone), bookingScope(staff))).orderBy(asc(bookings.number)).limit(LIMIT)
      : [],
    can(staff, "families.view") ? db().select().from(families).where(finds(q, booker, families.email, families.phone)).orderBy(asc(booker)).limit(LIMIT) : [],
  ]);
  return {
    trips: tripRows.map(({ id, name, startDate, endDate }) => ({ id, title: name, detail: formatDateRange(startDate, endDate) })),
    bookings: bookingRows.map(({ id, name, number, trip }) => ({ id, title: name, detail: `TP-${number} · ${trip}` })),
    families: familyRows.map(({ id, firstName, lastName, phone }) => ({ id, title: `${firstName} ${lastName}`.trim(), detail: formatPhone(phone) })),
  };
}
