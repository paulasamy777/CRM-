import { z } from "zod";
import { pageOf, type BulkTarget } from "../list";
import { isoDate, isoDateTime, personRef, piastres } from "./common";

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
