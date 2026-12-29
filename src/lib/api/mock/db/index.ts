import type { AuditRow } from "../../schemas/admin";
import { currentMockStaff } from "../session";
import { conflict } from "../runtime";
import { now } from "./clock";
import { seedBookings } from "./bookings";
import { seedCancellations, seedIssues, seedReceipts, seedStaff, seedTasksDone } from "./other";
import { seedPlaces } from "./logistics";
import { seedAudit, seedRoles } from "./roles";
import { seedRequests } from "./requests";
import { seedContent, seedEstimates, seedSettings, seedTemplates } from "./settings";
import { schools, seedTrips } from "./trips";
import type { BookingRecord, FamilyRecord, HistoryRecord, TripRecord } from "./types";

function createDb() {
  const trips = seedTrips();
  const { bookings, payments, families } = seedBookings(trips);
  return {
    schools: structuredClone(schools),
    trips,
    bookings,
    payments,
    families,
    requests: seedRequests(),
    cancellations: seedCancellations(bookings),
    receipts: seedReceipts(bookings),
    issues: seedIssues(bookings),
    ...seedPlaces(bookings),
    settings: seedSettings(),
    templates: seedTemplates(),
    estimates: seedEstimates(),
    content: seedContent(),
    staff: seedStaff(),
    roles: seedRoles(families.length, schools.reduce((sum, school) => sum + school.coordinators.length, 0)),
    audit: seedAudit(),
    tasksDone: seedTasksDone(),
  };
}
export type Db = ReturnType<typeof createDb>;

let current: Db | null = null;

/** Built on first use, so live mode never pays for it. It starts fresh on every page reload. */
export const db = (): Db => (current ??= createDb());

/** For tests that change data. */
export const resetDb = () => {
  current = null;
};

export const takesSeat = (booking: BookingRecord) => booking.status === "held" || booking.status === "confirmed";
export const seatsBooked = (tripId: string) => db().bookings.filter((booking) => booking.tripId === tripId && takesSeat(booking)).length;

export const tripOf = (booking: BookingRecord): TripRecord => db().trips.find((trip) => trip.id === booking.tripId)!;
export const familyOf = (booking: BookingRecord): FamilyRecord => db().families.find((family) => family.id === booking.familyId)!;
export const codeOf = (booking: BookingRecord) => `TP-${booking.number}`;

let nextId = 1;
export const newId = (prefix: string) => `${prefix}-new-${nextId++}`;

/** An old version means someone else saved in between (design 6.5). */
export function checkVersion(record: { version: number }, version: number) {
  if (record.version !== version) throw conflict("Someone else changed this a moment ago. Load the latest version, then try again.");
}

/** Every change to a record leaves a line with who, when, before, after and why (RBAC-06). */
export function addHistory(record: { version: number; history: HistoryRecord[] }, entry: { action: string; before?: string | null; after?: string | null; reason?: string | null }) {
  record.version += 1;
  record.history.push({ id: newId("his"), at: now(), by: currentMockStaff().user.name, before: null, after: null, reason: null, ...entry });
}

/** For changes to anything that does not keep a history of its own. */
export function addAudit(entry: Pick<AuditRow, "area" | "record" | "action"> & Partial<Pick<AuditRow, "before" | "after" | "reason">>) {
  db().audit.push({ id: newId("aud"), at: now(), by: currentMockStaff().user.name, before: null, after: null, reason: null, ...entry });
}
export type * from "./types";
export type { RoleRecord } from "./roles";
export type { RequestRecord } from "./requests";
export type { CancellationRecord, IssueRecord, ReceiptRecord, StaffRecord } from "./other";
