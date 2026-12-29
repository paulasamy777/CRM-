import { formatDateTime } from "../../dates";
import type { AdminApi } from "../http";
import type { BulkTarget, ListParams } from "../list";
import type { BookingAction, BookingDetail, BookingRow, BookingStatus, Installment, RoomPick } from "../schemas/booking";
import type { BulkResult } from "../schemas/bulk";
import { codeOf, db, familyOf, seatsBooked, tripOf, addHistory, checkVersion, newId, type BookingRecord, type InstallmentRecord } from "./db";
import { day, minutesFromNow, now } from "./db/clock";
import { placeOf } from "./logistics";
import { invalid, listRows, mustFind, respond } from "./runtime";
import { currentMockStaff } from "./session";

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
    busSeat: placeOf("buses", booking.id),
    dietary: booking.health.dietary === "None" ? null : booking.health.dietary,
    createdAt: booking.createdAt,
    allowedStatuses: allowedStatuses[booking.status],
  };
}

const EDIT_NAMES: Record<string, string> = {
  name: "Name",
  dateOfBirth: "Date of birth",
  gender: "Gender",
  nationality: "Nationality",
  idNumber: "ID number",
  grade: "Grade",
  email: "Email",
  phone: "Phone",
  dietary: "Food needs",
  medical: "Medical notes",
  requests: "Special requests",
};

export const findBooking = (id: string) => mustFind(db().bookings, id, "this booking");

export function installmentStatus(item: InstallmentRecord, booking: BookingRecord): Installment["status"] {
  if (item.paidAt) return "paid";
  // Nothing is late before the first payment. The hold is the deadline then.
  if (booking.status === "held") return item.dueDate > day(0) ? "upcoming" : "due";
  if (item.dueDate < day(0)) return "overdue";
  return item.dueDate === day(0) ? "due" : "upcoming";
}

export function toBookingDetail(booking: BookingRecord): BookingDetail {
  const { traveller, permission, document } = booking;
  const { permissions } = currentMockStaff();
  const can = (key: (typeof permissions)[number]) => permissions.includes(key);
  const trip = tripOf(booking);
  const family = familyOf(booking);
  const payments = db().payments.filter((payment) => payment.bookingId === booking.id);
  const unpaid = booking.installments.filter((item) => !item.paidAt);
  const isWaitingForGuardian = permission.status === "awaiting_guardian" || permission.status === "awaiting_booker";
  const active = isActive(booking);
  const sum = (items: { amount: number }[]) => items.reduce((total, item) => total + item.amount, 0);
  const allowed: [BookingAction, boolean][] = [
    ["edit", can("bookings.manage")],
    ["note", can("bookings.manage")],
    // Payment waits until the slip is signed (WEB-54).
    ["record_payment", can("payments.record") && active && unpaid.length > 0 && !isWaitingForGuardian],
    ["waive_late_fee", can("payments.waive") && unpaid.some((item) => item.lateFee > 0)],
    ["extend_hold", can("bookings.manage") && booking.status === "held"],
    ["remind_payment", can("bookings.manage") && booking.status === "confirmed" && unpaid.length > 0],
    ["remind_document", can("bookings.manage") && active && (document.status === "missing" || document.status === "rejected")],
    ["cancel", can("payments.refund") && active],
  ];
  return {
    id: booking.id,
    code: codeOf(booking),
    version: booking.version,
    status: booking.status,
    permission: permission.status,
    createdAt: booking.createdAt,
    holdExpiresAt: booking.status === "held" ? booking.holdExpiresAt : null,
    trip: { id: trip.id, name: trip.basics.name, startDate: trip.basics.startDate, endDate: trip.basics.endDate, schoolName: trip.visibility.school?.name ?? null },
    traveller: {
      name: traveller.name,
      dateOfBirth: traveller.dateOfBirth,
      gender: traveller.gender,
      nationality: traveller.nationality,
      idNumber: traveller.idNumber,
      email: traveller.email,
      grade: traveller.grade,
    },
    booker: { familyId: family.id, name: family.name, email: family.email, phone: family.phone },
    guardian: permission.guardian,
    emergency: booking.emergency,
    health: booking.health,
    installments: booking.installments.map((item) => {
      const payment = payments.find((entry) => entry.installmentId === item.id);
      return {
        id: item.id,
        label: item.label,
        amount: item.amount,
        lateFee: item.lateFee,
        waived: item.waived,
        dueDate: item.dueDate,
        status: installmentStatus(item, booking),
        payment: payment
          ? {
              method: payment.method,
              amount: payment.amount,
              receivedAt: payment.receivedAt,
              recordedBy: payment.recordedBy,
              note: payment.note,
              ...(can("finance.view") ? { cardFee: payment.cardFee } : {}),
            }
          : null,
      };
    }),
    money: {
      total: sum(booking.installments),
      discount: booking.discount,
      paid: sum(payments),
      outstanding: active ? sum(unpaid) : 0,
      lateFees: active ? unpaid.reduce((total, item) => total + item.lateFee, 0) : 0,
    },
    addons: booking.addons,
    document: {
      id: document.id,
      status: document.status,
      type: document.type,
      submittedAt: document.submittedAt,
      deadline: trip.documents.deadline,
      rejectionReason: document.status === "rejected" ? (document.rejection?.reason ?? null) : null,
    },
    slip: {
      signedBy: permission.signedBy,
      signedAt: permission.signedAt,
      termsVersion: permission.termsVersion,
      guardianLink: permission.status === "awaiting_guardian" ? `https://tripit.example/sign/${booking.id}-mock` : null,
    },
    room: roomOf(booking),
    roomName: placeOf("rooms", booking.id),
    busSeat: placeOf("buses", booking.id),
    boardingCode: booking.status === "confirmed" ? codeOf(booking).replace("TP-", "TRP ") : null,
    cancellationId: db().cancellations.find((item) => item.bookingId === booking.id && item.status === "requested")?.id ?? null,
    notes: booking.notes,
    messages: booking.messages.toReversed(),
    history: booking.history.toReversed(),
    allowedActions: allowed.filter(([, on]) => on).map(([action]) => action),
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
      family: (row, value) => db().bookings.find((booking) => booking.id === row.id)?.familyId === value,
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
  get: (id, signal) => respond(() => toBookingDetail(findBooking(id)), { signal }),
  edit: (id, { version, reason, ...changes }) =>
    respond(
      () => {
        const booking = findBooking(id);
        checkVersion(booking, version);
        const update = (target: object, next: object | null | undefined) => {
          for (const [key, value] of Object.entries(next ?? {})) {
            const record = target as Record<string, string>;
            if (record[key] === value) continue;
            // Health and ID numbers stay out of the history text, which more people can read.
            const isPrivate = target === booking.health || key === "idNumber";
            addHistory(booking, { action: EDIT_NAMES[key] ?? key, before: isPrivate ? null : record[key], after: isPrivate ? "Changed" : value, reason });
            record[key] = value;
          }
        };
        update(booking.traveller, changes.traveller);
        update(booking.emergency, changes.emergency);
        update(booking.health, changes.health);
        if (booking.permission.guardian) update(booking.permission.guardian, changes.guardian);
        return toBookingDetail(booking);
      },
      { write: true },
    ),
  addNote: (id, text) =>
    respond(
      () => {
        const booking = findBooking(id);
        booking.notes.unshift({ id: newId("note"), at: now(), by: currentMockStaff().user.name, text });
        return toBookingDetail(booking);
      },
      { write: true },
    ),
  extendHold: (id, { version, hours, reason }) =>
    respond(
      () => {
        const booking = findBooking(id);
        checkVersion(booking, version);
        if (booking.status !== "held" || !booking.holdExpiresAt) throw invalid("Only a held booking has a hold.");
        const before = booking.holdExpiresAt;
        booking.holdExpiresAt = new Date(Date.parse(before) + hours * 3_600_000).toISOString();
        addHistory(booking, { action: "Hold", before: formatDateTime(before), after: formatDateTime(booking.holdExpiresAt), reason });
        return toBookingDetail(booking);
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
