import { currentMockStaff } from "../session";
import { now } from "./clock";
import { seedBookings } from "./bookings";
import { seedCancellations, seedStaff, seedTasksDone } from "./other";
import { seedRequests } from "./requests";
import { schools, seedTrips } from "./trips";
import type { BookingRecord, FamilyRecord, TripRecord } from "./types";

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
    staff: seedStaff(),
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

/** Every change to a booking leaves a line with who, when, before, after and why (RBAC-06). */
export function addHistory(booking: BookingRecord, entry: { action: string; before?: string | null; after?: string | null; reason?: string | null }) {
  booking.version += 1;
  booking.history.push({ id: newId("his"), at: now(), by: currentMockStaff().user.name, before: null, after: null, reason: null, ...entry });
}
export type * from "./types";
export type { RequestRecord } from "./requests";
export type { CancellationRecord, StaffRecord } from "./other";
