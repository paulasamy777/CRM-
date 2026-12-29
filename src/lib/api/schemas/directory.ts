import { z } from "zod";
import { pageOf } from "../list";
import { isoDate, isoDateTime, piastres } from "./common";
import { genderSchema } from "./booking";
import { tripStatusSchema } from "./trip";

export const coordinatorSchema = z.object({ name: z.string(), email: z.string(), phone: z.string() });
export type Coordinator = z.infer<typeof coordinatorSchema>;

export const schoolRowSchema = z.object({ id: z.string(), name: z.string(), code: z.string(), coordinatorName: z.string().nullable(), trips: z.number().int(), students: z.number().int() });
export type SchoolRow = z.infer<typeof schoolRowSchema>;
export const schoolPageSchema = pageOf(schoolRowSchema);

export const schoolDetailSchema = z.object({
  id: z.string(),
  version: z.number().int(),
  name: z.string(),
  code: z.string(),
  coordinators: z.array(coordinatorSchema),
  trips: z.array(z.object({ id: z.string(), name: z.string(), startDate: isoDate, endDate: isoDate, status: tripStatusSchema, seats: z.number().int(), seatsBooked: z.number().int(), privateLink: z.string().nullable() })),
  canEdit: z.boolean(),
});
export type SchoolDetail = z.infer<typeof schoolDetailSchema>;
export type SchoolInput = Pick<SchoolDetail, "name" | "code" | "coordinators">;

export const familyRowSchema = z.object({ id: z.string(), name: z.string(), email: z.string(), phone: z.string(), travellers: z.array(z.string()), bookings: z.number().int(), outstanding: piastres, createdAt: isoDateTime });
export type FamilyRow = z.infer<typeof familyRowSchema>;
export const familyPageSchema = pageOf(familyRowSchema);

export const familyDetailSchema = z.object({
  id: z.string(),
  version: z.number().int(),
  name: z.string(),
  /** They sign in with it, so staff cannot change it. */
  email: z.string(),
  phone: z.string(),
  createdAt: isoDateTime,
  paid: piastres,
  outstanding: piastres,
  travellers: z.array(z.object({ name: z.string(), dateOfBirth: isoDate, gender: genderSchema, nationality: z.string(), schoolName: z.string().nullable(), grade: z.string().nullable() })),
  canEdit: z.boolean(),
});
export type FamilyDetail = z.infer<typeof familyDetailSchema>;
