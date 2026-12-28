import { at } from "./clock";
import type { BookingRecord } from "./types";

export interface StaffRecord {
  id: string;
  name: string;
  email: string;
  roleId: string;
  status: "active" | "invited" | "inactive";
  lastSeenAt: string | null;
}

export const seedStaff = (): StaffRecord[] => [
  { id: "usr-mariam", name: "Mariam Adel", email: "admin@example.com", roleId: "role-admin", status: "active", lastSeenAt: at(0, "00:05") },
  { id: "usr-karim", name: "Karim Fouad", email: "staff@example.com", roleId: "role-staff", status: "active", lastSeenAt: at(-1, "18:20") },
  { id: "usr-dina", name: "Dina Magdy", email: "dina@example.com", roleId: "role-staff", status: "active", lastSeenAt: at(-1, "16:02") },
  { id: "usr-salma", name: "Salma Nabil", email: "manager@example.com", roleId: "role-manager", status: "active", lastSeenAt: at(-2, "20:41") },
  { id: "usr-hany", name: "Hany Rushdy", email: "hany@example.com", roleId: "role-manager", status: "invited", lastSeenAt: null },
  { id: "usr-aya", name: "Aya Mounir", email: "aya@example.com", roleId: "role-staff", status: "inactive", lastSeenAt: at(-70, "12:00") },
];

export interface CancellationRecord {
  id: string;
  version: number;
  bookingId: string;
  requestedAt: string;
  familyNote: string;
  status: "requested" | "processing" | "refunded" | "failed" | "closed" | "declined";
  refund: { amount: number; method: "card" | "hand"; reason: string; by: string; at: string; failure: string | null } | null;
  /** When a mock refund stops being "processing". */
  settlesAt: number | null;
}

export function seedCancellations(bookings: BookingRecord[]): CancellationRecord[] {
  const inTrip = (tripId: string) => bookings.filter((booking) => booking.tripId === tripId);
  const sea = inTrip("trp-sokhna-sea-days");
  const waiting = sea.filter((booking) => booking.status === "confirmed" && booking.document.status === "approved").slice(0, 2);
  const cancelled = [...sea, ...inTrip("trp-ras-sudr-seniors")].filter((booking) => booking.status === "cancelled");
  return [
    ...waiting.map((booking, i) => ({
      id: `can-${i + 1}`,
      version: 1,
      bookingId: booking.id,
      requestedAt: at(-1, i === 0 ? "10:15" : "19:40"),
      familyNote: i === 0 ? "Exams were moved to the same week." : "We are travelling with family on those days.",
      status: "requested" as const,
      refund: null,
      settlesAt: null,
    })),
    ...cancelled.map((booking, i) => ({
      id: `can-${i + 10}`,
      version: 1,
      bookingId: booking.id,
      requestedAt: at(-4 - i, "11:00"),
      familyNote: "The plans of the family changed.",
      status: i === 1 ? ("failed" as const) : ("refunded" as const),
      refund: {
        amount: Math.round(booking.installments[0].amount * 0.5),
        method: "card" as const,
        reason: "50% tier",
        by: "Mariam Adel",
        at: at(-2 - i, "13:15"),
        failure: i === 1 ? "The bank refused the refund. Try again, or pay it by hand." : null,
      },
      settlesAt: null,
    })),
  ];
}

export interface DoneTask {
  id: string;
  title: string;
  by: string;
  at: string;
}

export const seedTasksDone = (): DoneTask[] =>
  [
    ["Review 3 ID uploads", "Karim Fouad"],
    ["Reply to Capital Academy", "Dina Magdy"],
    ["Send the quote to Lotus School", "Karim Fouad"],
    ["Check the bus company contract", "Mariam Adel"],
    ["Remind 2 families to upload an ID", "Mariam Adel"],
  ].map(([title, by], i) => ({ id: `done-${i + 1}`, title, by, at: at(0, `00:0${i + 1}`) }));
