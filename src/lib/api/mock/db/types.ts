import type { IsoDate, IsoDateTime } from "../../../dates";
import type { Piastres } from "../../../money";
import type { BookingStatus, DocumentStatus, Gender, PaymentMethod, PermissionStatus } from "../../schemas/booking";
import type { Trip } from "../../schemas/trip";

/** What the mock server stores. Endpoints turn these records into the shapes in `schemas/`. */
export interface SchoolRecord {
  id: string;
  name: string;
  code: string;
  coordinators: { name: string; email: string; phone: string }[];
}

export interface FamilyRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  createdAt: IsoDateTime;
}

export type TripRecord = Omit<Trip, "seatsBooked">;

export interface InstallmentRecord {
  id: string;
  sequence: number;
  label: string;
  /** Face amount. The late fee and the card fee are never part of it. */
  amount: Piastres;
  dueDate: IsoDate;
  lateFee: Piastres;
  waived: { amount: Piastres; reason: string; by: string; at: IsoDateTime } | null;
  paidAt: IsoDateTime | null;
}

export interface PaymentRecord {
  id: string;
  bookingId: string;
  installmentId: string;
  method: PaymentMethod;
  amount: Piastres;
  /** Card only, and only for people with finance.view. */
  cardFee: Piastres;
  receivedAt: IsoDateTime;
  /** null when Paymob confirmed it. */
  recordedBy: string | null;
  note: string | null;
}

export interface DocumentRecord {
  id: string;
  status: DocumentStatus;
  type: "national_id" | "passport";
  submittedAt: IsoDateTime | null;
  /** Sent again after a rejection. */
  resubmitted: boolean;
  rejection: { reason: string; sides: ("front" | "back")[] } | null;
  reviewedBy: string | null;
  reviewedAt: IsoDateTime | null;
}

export interface HistoryRecord {
  id: string;
  at: IsoDateTime;
  by: string;
  action: string;
  before: string | null;
  after: string | null;
  reason: string | null;
}

export interface BookingRecord {
  id: string;
  number: number;
  version: number;
  tripId: string;
  familyId: string;
  status: BookingStatus;
  createdAt: IsoDateTime;
  holdExpiresAt: IsoDateTime | null;
  traveller: {
    name: string;
    dateOfBirth: IsoDate;
    gender: Gender;
    nationality: string;
    idNumber: string;
    email: string;
    schoolId: string | null;
    grade: string | null;
  };
  health: { dietary: string; medical: string; requests: string };
  emergency: { name: string; phone: string };
  paymentOption: "full" | "deposit";
  discount: Piastres;
  addons: { id: string; name: string; price: Piastres }[];
  installments: InstallmentRecord[];
  permission: {
    status: PermissionStatus;
    signedBy: string | null;
    signedAt: IsoDateTime | null;
    termsVersion: string | null;
    guardian: { name: string; phone: string } | null;
  };
  document: DocumentRecord;
  /** The booking this traveller picked to share a room with. It is a match when the other one picked them too. */
  roomPick: string | null;
  notes: { id: string; at: IsoDateTime; by: string; text: string }[];
  history: HistoryRecord[];
  messages: { id: string; at: IsoDateTime; name: string; channel: "whatsapp" | "email"; status: "sent" | "failed" }[];
}
