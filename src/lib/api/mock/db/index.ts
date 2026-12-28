import { seedBookings } from "./bookings";
import { schools, seedTrips } from "./trips";
import type { BookingRecord, FamilyRecord, TripRecord } from "./types";

function createDb() {
  const trips = seedTrips();
  return { schools: structuredClone(schools), trips, ...seedBookings(trips) };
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
export type * from "./types";
