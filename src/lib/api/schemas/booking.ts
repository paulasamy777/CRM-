import { z } from "zod";
import { pageOf, type BulkTarget } from "../list";
import { historySchema, isoDate, isoDateTime, personRef, piastres } from "./common";

export const bookingStatusSchema = z.enum(["held", "confirmed", "cancelled", "expired"]);
export type BookingStatus = z.infer<typeof bookingStatusSchema>;

export const permissionStatusSchema = z.enum(["not_required", "awaiting_booker", "awaiting_guardian", "signed"]);
export type PermissionStatus = z.infer<typeof permissionStatusSchema>;

export const documentStatusSchema = z.enum(["not_required", "missing", "submitted", "approved", "rejected"]);
export type DocumentStatus = z.infer<typeof documentStatusSchema>;

export const paymentMethodSchema = z.enum(["card", "instapay", "cash", "manual"]);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

export const genderSchema = z.enum(["female", "male"]);
export type Gender = z.infer<typeof genderSchema>;

export const roomPickSchema = z.object({
  /** "off" when the trip has no Room with a friend. */
  state: z.enum(["off", "none", "waiting", "matched"]),
  friend: z.string().nullable(),
});
export type RoomPick = z.infer<typeof roomPickSchema>;

export const bookingRowSchema = z.object({
  id: z.string(),
  code: z.string().regex(/^TP-\d+$/),
  tripId: z.string(),
  tripName: z.string(),
  schoolName: z.string().nullable(),
  travellerName: z.string(),
  grade: z.string().nullable(),
  gender: genderSchema,
  nationality: z.string(),
  bookerName: z.string(),
  bookerPhone: z.string(),
  status: bookingStatusSchema,
  permission: permissionStatusSchema,
  installments: z.object({ paid: z.number().int(), total: z.number().int(), overdue: z.boolean(), dueToday: z.boolean() }),
  nextDueDate: isoDate.nullable(),
  /** Still to pay, face amount. */
  outstanding: piastres,
  document: documentStatusSchema,
  room: roomPickSchema,
  busSeat: z.string().nullable(),
  /** Sensitive, so it is off by default and never in a general export (design 9.3). */
  dietary: z.string().nullable(),
  createdAt: isoDateTime,
  /** What staff may change the status to from here. The server decides. */
  allowedStatuses: z.array(bookingStatusSchema),
});
export type BookingRow = z.infer<typeof bookingRowSchema>;
export const bookingPageSchema = pageOf(bookingRowSchema);

/** The choices for the Filter panel and the trip picker. */
export const bookingOptionsSchema = z.object({
  trips: z.array(z.object({ id: z.string(), name: z.string(), startDate: isoDate, endDate: isoDate, seats: z.number().int(), booked: z.number().int() })),
  schools: z.array(personRef),
  nationalities: z.array(z.string()),
});
export type BookingOptions = z.infer<typeof bookingOptionsSchema>;

/** Small corrections that need no reason. Money and status have their own endpoints. */
export interface BookingPatch {
  dietary?: string;
}

export interface BulkStatusInput {
  target: BulkTarget;
  status: BookingStatus;
  reason: string;
}

export const installmentSchema = z.object({
  id: z.string(),
  label: z.string(),
  /** Face amount, without the late fee. */
  amount: piastres,
  lateFee: piastres,
  waived: z.object({ amount: piastres, reason: z.string(), by: z.string(), at: isoDateTime }).nullable(),
  dueDate: isoDate,
  status: z.enum(["upcoming", "due", "overdue", "paid"]),
  payment: z
    .object({
      method: paymentMethodSchema,
      amount: piastres,
      receivedAt: isoDateTime,
      /** null when Paymob confirmed it. */
      recordedBy: z.string().nullable(),
      note: z.string().nullable(),
      /** The server leaves it out for people without finance.view (design 10.2). */
      cardFee: piastres.optional(),
    })
    .nullable(),
});
export type Installment = z.infer<typeof installmentSchema>;

/** What this person may do with this booking now. The server decides, the screen only shows it (design 5.3). */
export const bookingActionSchema = z.enum(["edit", "note", "record_payment", "waive_late_fee", "extend_hold", "remind_payment", "remind_document", "cancel"]);
export type BookingAction = z.infer<typeof bookingActionSchema>;

const contactSchema = z.object({ name: z.string(), phone: z.string() });

export const bookingDetailSchema = z.object({
  id: z.string(),
  code: z.string(),
  version: z.number().int(),
  status: bookingStatusSchema,
  permission: permissionStatusSchema,
  createdAt: isoDateTime,
  holdExpiresAt: isoDateTime.nullable(),
  trip: z.object({ id: z.string(), name: z.string(), startDate: isoDate, endDate: isoDate, schoolName: z.string().nullable() }),
  traveller: z.object({
    name: z.string(),
    dateOfBirth: isoDate,
    gender: genderSchema,
    nationality: z.string(),
    idNumber: z.string(),
    email: z.string(),
    grade: z.string().nullable(),
  }),
  booker: contactSchema.extend({ familyId: z.string(), email: z.string() }),
  guardian: contactSchema.nullable(),
  emergency: contactSchema,
  health: z.object({ dietary: z.string(), medical: z.string(), requests: z.string() }),
  installments: z.array(installmentSchema),
  money: z.object({ total: piastres, discount: piastres, paid: piastres, outstanding: piastres, lateFees: piastres }),
  addons: z.array(z.object({ id: z.string(), name: z.string(), price: piastres })),
  document: z.object({
    id: z.string(),
    status: documentStatusSchema,
    type: z.enum(["national_id", "passport"]),
    submittedAt: isoDateTime.nullable(),
    deadline: isoDateTime.nullable(),
    rejectionReason: z.string().nullable(),
  }),
  slip: z.object({
    signedBy: z.string().nullable(),
    signedAt: isoDateTime.nullable(),
    termsVersion: z.string().nullable(),
    /** Only while the guardian has not signed. Copied exactly as it comes (design 10.1). */
    guardianLink: z.string().nullable(),
  }),
  room: roomPickSchema,
  roomName: z.string().nullable(),
  busSeat: z.string().nullable(),
  boardingCode: z.string().nullable(),
  /** The open request to cancel, if the family sent one. */
  cancellationId: z.string().nullable(),
  notes: z.array(z.object({ id: z.string(), at: isoDateTime, by: z.string(), text: z.string() })),
  messages: z.array(z.object({ id: z.string(), at: isoDateTime, name: z.string(), channel: z.enum(["whatsapp", "email"]), status: z.enum(["sent", "failed"]) })),
  history: z.array(historySchema),
  allowedActions: z.array(bookingActionSchema),
});
export type BookingDetail = z.infer<typeof bookingDetailSchema>;

/** One group of facts at a time, always with the version it started from and a reason. */
export interface BookingEdit {
  version: number;
  reason: string;
  traveller?: Partial<BookingDetail["traveller"]>;
  emergency?: BookingDetail["emergency"];
  guardian?: BookingDetail["guardian"];
  health?: Partial<BookingDetail["health"]>;
}

export interface PaymentInput {
  installmentId: string;
  method: Exclude<PaymentMethod, "card">;
  amount: number;
  receivedOn: string;
  note: string;
}
