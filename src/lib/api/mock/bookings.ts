import type { AdminApi } from "../http";
import type { BulkTarget, ListParams } from "../list";
import type { BookingRow, BookingStatus, RoomPick } from "../schemas/booking";
import type { BulkResult } from "../schemas/bulk";
import { codeOf, db, familyOf, seatsBooked, tripOf, addHistory, type BookingRecord } from "./db";
import { day, minutesFromNow } from "./db/clock";
import { listRows, mustFind, respond } from "./runtime";

/** Only these change by hand. Cancelling needs its own refund decision, one booking at a time (design 9.3). */
const allowedStatuses: Record<BookingStatus, BookingStatus[]> = { held: ["expired"], expired: ["held"], confirmed: [], cancelled: [] };

const isActive = (booking: BookingRecord) => booking.status === "held" || booking.status === "confirmed";

function roomOf(booking: BookingRecord): RoomPick {
  if (!tripOf(booking).room.enabled) return { state: "off", friend: null };
  const friend = db().bookings.find((other) => other.id === booking.roomPick);
  if (!friend) return { state: "none", friend: null };
  return { state: friend.roomPick === booking.id ? "matched" : "waiting", friend: friend.traveller.name };
}

export function toBookingRow(booking: BookingRecord): BookingRow {
  const { traveller, installments } = booking;
  const trip = tripOf(booking);
  const family = familyOf(booking);
  const next = installments.find((item) => !item.paidAt);
  const owes = isActive(booking);
  return {
    id: booking.id,
    code: codeOf(booking),
    tripId: trip.id,
    tripName: trip.basics.name,
    schoolName: db().schools.find((school) => school.id === traveller.schoolId)?.name ?? null,
    travellerName: traveller.name,
    grade: traveller.grade,
    gender: traveller.gender,
    nationality: traveller.nationality,
    bookerName: family.name,
    bookerPhone: family.phone,
    status: booking.status,
    permission: booking.permission.status,
    installments: {
      paid: installments.filter((item) => item.paidAt).length,
      total: installments.length,
      overdue: booking.status === "confirmed" && Boolean(next && next.dueDate < day(0)),
      dueToday: owes && next?.dueDate === day(0),
    },
    nextDueDate: owes && next ? next.dueDate : null,
    outstanding: owes ? installments.filter((item) => !item.paidAt).reduce((sum, item) => sum + item.amount, 0) : 0,
    document: booking.document.status,
    room: roomOf(booking),
    busSeat: null,
    dietary: booking.health.dietary === "None" ? null : booking.health.dietary,
    createdAt: booking.createdAt,
    allowedStatuses: allowedStatuses[booking.status],
  };
}

const overdueAmount = (row: BookingRow) => {
  const booking = db().bookings.find((item) => item.id === row.id)!;
  if (booking.status !== "confirmed") return 0;
  return booking.installments.filter((item) => !item.paidAt && item.dueDate < day(0)).reduce((sum, item) => sum + item.amount, 0);
};

export const filterBookings = (params: ListParams) =>
  listRows(db().bookings.map(toBookingRow), params, {
    search: (row) => [row.travellerName, row.bookerName, row.code, row.bookerPhone],
    filters: {
      trip: (row, value) => row.tripId === value,
      school: (row, value) => db().schools.find((school) => school.id === value)?.name === row.schoolName,
      status: (row, value) => row.status === value,
      payment: (row, value) =>
        value === "overdue" ? row.installments.overdue : value === "paid" ? row.installments.paid === row.installments.total : row.outstanding > 0 && !row.installments.overdue,
      document: (row, value) => row.document === value,
      gender: (row, value) => row.gender === value,
      nationality: (row, value) => row.nationality === value,
    },
    views: {
      all: () => true,
      overdue: (row) => row.installments.overdue,
      "no-id": (row) => row.document === "missing" && isActive({ status: row.status } as BookingRecord),
      "no-room": (row) => row.room.state === "none" && isActive({ status: row.status } as BookingRecord),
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
    date: (row) => row.createdAt,
    totals: { outstanding: (row) => row.outstanding, overdue: overdueAmount },
  });

export const targetRows = (target: BulkTarget): BookingRow[] =>
  "ids" in target
    ? db().bookings.filter((booking) => target.ids.includes(booking.id)).map(toBookingRow)
    : filterBookings({ ...target.filter, page: 1, pageSize: 100_000 }).rows;

export const bookingsMock: AdminApi["bookings"] = {
  list: (params, signal) =>
    respond(() => filterBookings(params), { signal }),
  update: (id, input) =>
    respond(
      () => {
        const booking = mustFind(db().bookings, id, "this booking");
        if (input.dietary !== undefined) {
          const before = booking.health.dietary;
          booking.health.dietary = input.dietary || "None";
          addHistory(booking, { action: "Food needs", before, after: booking.health.dietary });
        }
        return undefined;
      },
      { write: true },
    ),
  bulkStatus: ({ target, status, reason }) =>
    respond(
      () => {
        const result: BulkResult = { done: [], failed: [] };
        for (const row of targetRows(target)) {
          const booking = mustFind(db().bookings, row.id, "this booking");
          const isFull = status === "held" && seatsBooked(booking.tripId) >= tripOf(booking).visibility.seats;
          if (!row.allowedStatuses.includes(status) || isFull) {
            result.failed.push({ id: row.id, name: row.travellerName, reason: isFull ? "The trip is full" : "Not possible from its status now" });
            continue;
          }
          addHistory(booking, { action: "Status", before: booking.status, after: status, reason });
          booking.status = status;
          booking.holdExpiresAt = status === "held" ? minutesFromNow(720) : null;
          result.done.push(row.id);
        }
        return result;
      },
      { write: true },
    ),
  options: (signal) =>
    respond(
      () => {
        const { trips, schools, bookings } = db();
        return {
          trips: trips
            .filter((trip) => trip.status !== "draft")
            .toSorted((a, b) => a.basics.startDate.localeCompare(b.basics.startDate))
            .map(({ id, basics, visibility }) => ({ id, name: basics.name, startDate: basics.startDate, endDate: basics.endDate, seats: visibility.seats, booked: seatsBooked(id) })),
          schools: schools.map(({ id, name }) => ({ id, name })),
          nationalities: [...new Set(bookings.map((booking) => booking.traveller.nationality))].toSorted(),
        };
      },
      { signal },
    ),
};
