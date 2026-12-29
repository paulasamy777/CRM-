import { z } from "zod";
import { pageOf } from "../list";
import { documentStatusSchema } from "./booking";
import { isoDate, isoDateTime } from "./common";

export const sideSchema = z.enum(["front", "back"]);
export type Side = z.infer<typeof sideSchema>;

/** What software found, if anything reads the IDs. null means a person has to look (design 9.4, Q2). */
export const documentChecksSchema = z.object({ name: z.boolean(), dateOfBirth: z.boolean(), readable: z.boolean() });
export type DocumentChecks = z.infer<typeof documentChecksSchema>;

export const documentRowSchema = z.object({
  id: z.string(),
  bookingId: z.string(),
  travellerName: z.string(),
  type: z.enum(["national_id", "passport"]),
  status: documentStatusSchema,
  /** Sent again after a rejection. */
  resubmitted: z.boolean(),
  tripId: z.string(),
  tripName: z.string(),
  submittedAt: isoDateTime,
  deadline: isoDateTime.nullable(),
  checks: documentChecksSchema.nullable(),
  rejectionReason: z.string().nullable(),
  reviewedBy: z.string().nullable(),
  reviewedAt: isoDateTime.nullable(),
});
export type DocumentRow = z.infer<typeof documentRowSchema>;
export const documentPageSchema = pageOf(documentRowSchema);

export const documentDetailSchema = documentRowSchema.extend({
  version: z.number().int(),
  /** Private links that stop working after a few minutes. Never stored and never passed through next/image. */
  files: z.array(z.object({ side: sideSchema, url: z.string(), kind: z.enum(["image", "pdf"]) })),
  traveller: z.object({ name: z.string(), dateOfBirth: isoDate, idNumber: z.string(), grade: z.string().nullable(), schoolName: z.string().nullable() }),
  rejectedSides: z.array(sideSchema),
});
export type DocumentDetail = z.infer<typeof documentDetailSchema>;
