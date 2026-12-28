import { z } from "zod";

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
