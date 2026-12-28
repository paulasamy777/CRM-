import { describe, expect, it } from "vitest";
import { day } from "./clock";
import { db, seatsBooked } from ".";
import { tripSchema } from "../../schemas/trip";

const inTrip = (id: string) => db().bookings.filter((booking) => booking.tripId === id);

describe("mock data", () => {
  it("matches the trip schema", () => {
    for (const trip of db().trips) expect(tripSchema.safeParse({ ...trip, seatsBooked: seatsBooked(trip.id) }).error).toBeUndefined();
  });

  it("matches the numbers in the approved Bookings design", () => {
    const rows = inTrip("trp-fayoum-desert-escape");
    const overdue = rows.filter((row) => row.installments.some((item) => !item.paidAt && item.dueDate < day(0)) && row.status === "confirmed");
    expect(rows).toHaveLength(64);
    expect(overdue.map((row) => row.traveller.name)).toEqual(["Farida Ali", "Hana Tarek", "Jana Sherif", "Omar Khaled"]);
    expect(rows.filter((row) => row.document.status === "missing")).toHaveLength(6);
    expect(rows.filter((row) => !row.roomPick)).toHaveLength(7);
    expect(rows.find((row) => row.number === 10_452)?.traveller.name).toBe("Farida Ali");
    expect(db().bookings.filter((row) => row.document.status === "submitted")).toHaveLength(6);
  });

  it("never books more seats than a trip has, and never pays out of order", () => {
    for (const trip of db().trips) expect(seatsBooked(trip.id)).toBeLessThanOrEqual(trip.visibility.seats);
    for (const { installments } of db().bookings) {
      const firstUnpaid = installments.findIndex((item) => !item.paidAt);
      if (firstUnpaid >= 0) expect(installments.slice(firstUnpaid).every((item) => !item.paidAt)).toBe(true);
    }
  });

  it("has payments that add up to the paid installments", () => {
    const paid = db().bookings.flatMap((row) => row.installments).filter((item) => item.paidAt).reduce((sum, item) => sum + item.amount, 0);
    expect(db().payments.reduce((sum, item) => sum + item.amount, 0)).toBe(paid);
  });
});
