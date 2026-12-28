import { z } from "zod";
import { isoDate, isoDateTime, piastres } from "./common";
import { tripDaySchema } from "./trip";

export const requestStageSchema = z.enum(["new", "contacted", "quoted", "won", "lost"]);
export type RequestStage = z.infer<typeof requestStageSchema>;

export const requestSourceSchema = z.enum(["website", "phone", "whatsapp", "email", "referral"]);
export type RequestSource = z.infer<typeof requestSourceSchema>;

export const quoteStatusSchema = z.enum(["draft", "sent", "changes_requested", "approved", "converted"]);
export type QuoteStatus = z.infer<typeof quoteStatusSchema>;

export const quoteInstallmentSchema = z.object({ label: z.string(), dueDate: isoDate.nullable(), amount: piastres });
export type QuoteInstallment = z.infer<typeof quoteInstallmentSchema>;

export const quoteSchema = z.object({
  id: z.string(),
  version: z.number().int(),
  status: quoteStatusSchema,
  pricePerStudent: piastres,
  students: z.number().int(),
  freeTeacherSeats: z.number().int(),
  validUntil: isoDate,
  installments: z.array(quoteInstallmentSchema),
  extras: z.array(z.object({ id: z.string(), name: z.string(), price: piastres, included: z.boolean() })),
  days: z.array(tripDaySchema),
  sentAt: isoDateTime.nullable(),
  /** The page the school opens. Copied exactly as the API returns it. */
  link: z.string().nullable(),
  /** What the school asked to change. */
  schoolNote: z.string().nullable(),
  tripId: z.string().nullable(),
});
export type Quote = z.infer<typeof quoteSchema>;
