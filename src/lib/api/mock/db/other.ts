import { at, minutesFromNow } from "./clock";
import type { BookingRecord } from "./types";

export interface StaffRecord {
  id: string;
  version: number;
  name: string;
  email: string;
  roleId: string;
  status: "active" | "invited" | "inactive";
  lastSeenAt: string | null;
}

export const seedStaff = (): StaffRecord[] => [
  { version: 1, id: "usr-mariam", name: "Mariam Adel", email: "admin@example.com", roleId: "role-admin", status: "active", lastSeenAt: at(0, "00:05") },
  { version: 1, id: "usr-karim", name: "Karim Fouad", email: "staff@example.com", roleId: "role-staff", status: "active", lastSeenAt: at(-1, "18:20") },
  { version: 1, id: "usr-dina", name: "Dina Magdy", email: "dina@example.com", roleId: "role-staff", status: "active", lastSeenAt: at(-1, "16:02") },
  { version: 1, id: "usr-salma", name: "Salma Nabil", email: "manager@example.com", roleId: "role-manager", status: "active", lastSeenAt: at(-2, "20:41") },
  { version: 1, id: "usr-hany", name: "Hany Rushdy", email: "hany@example.com", roleId: "role-manager", status: "invited", lastSeenAt: null },
  { version: 1, id: "usr-aya", name: "Aya Mounir", email: "aya@example.com", roleId: "role-staff", status: "inactive", lastSeenAt: at(-70, "12:00") },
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

export interface ReceiptRecord {
  id: string;
  bookingId: string;
  installmentId: string;
  claimed: number;
  reference: string | null;
  submittedAt: string;
  status: "waiting" | "accepted" | "rejected";
  rejectionReason: string | null;
  reviewedBy: string | null;
}

/** Families who paid the next installment by InstaPay and sent the receipt. */
export function seedReceipts(bookings: BookingRecord[]): ReceiptRecord[] {
  const waiting = bookings.filter((booking) => booking.tripId === "trp-sokhna-sea-days" && booking.status === "confirmed" && booking.installments.some((item) => !item.paidAt)).slice(4, 8);
  const seeds: Partial<ReceiptRecord>[] = [
    { submittedAt: minutesFromNow(-48), reference: "IPN-2204817" },
    // This one paid EGP 200 less.
    { submittedAt: minutesFromNow(-205), claimed: -200_00, reference: "IPN-2204790" },
    { submittedAt: at(-1, "21:12") },
    { submittedAt: at(-3, "14:05"), status: "rejected", rejectionReason: "The receipt is for another account.", reviewedBy: "Karim Fouad" },
  ];
  return waiting.map((booking, i) => {
    const next = booking.installments.find((item) => !item.paidAt)!;
    const { claimed = 0, ...seed } = seeds[i];
    return {
      id: `rcp-${i + 1}`,
      bookingId: booking.id,
      installmentId: next.id,
      reference: null,
      submittedAt: at(-1),
      status: "waiting",
      rejectionReason: null,
      reviewedBy: null,
      ...seed,
      claimed: next.amount + next.lateFee + claimed,
    };
  });
}

export interface IssueRecord {
  id: string;
  bookingId: string;
  kind: "amount" | "currency" | "late";
  expected: number;
  received: number;
  currency: string;
  receivedAt: string;
  status: "open" | "resolved";
  resolution: string | null;
  resolvedBy: string | null;
}

export function seedIssues(bookings: BookingRecord[]): IssueRecord[] {
  const expired = bookings.find((booking) => booking.tripId === "trp-sokhna-yacht-weekend" && booking.status === "expired")!;
  const [first, second, third] = bookings.filter((booking) => booking.tripId === "trp-ras-sudr-seniors" && booking.status === "confirmed" && booking.installments.some((item) => !item.paidAt));
  const issue = (id: string, booking: BookingRecord, changes: Partial<IssueRecord>): IssueRecord => {
    const next = booking.installments.find((item) => !item.paidAt)!;
    return { id, bookingId: booking.id, kind: "amount", expected: next.amount, received: next.amount, currency: "EGP", receivedAt: at(-1, "16:30"), status: "open", resolution: null, resolvedBy: null, ...changes };
  };
  return [
    issue("iss-1", expired, { kind: "late", receivedAt: at(-1, "20:18") }),
    issue("iss-2", first, { received: 5_500_00, receivedAt: at(-2, "11:42") }),
    issue("iss-3", second, { kind: "currency", received: 120_00, currency: "USD", receivedAt: at(-4, "09:05") }),
    issue("iss-4", third, { received: 5_000_00, receivedAt: at(-9, "13:20"), status: "resolved", resolution: "The family paid the rest in cash.", resolvedBy: "Mariam Adel" }),
  ];
}
