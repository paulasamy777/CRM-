import { z } from "zod";
import { pageOf } from "../list";
import { historySchema, isoDate, isoDateTime, personRef, piastres } from "./common";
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
  /** Offered to the families on top of the price, so they are not in the total. */
  extras: z.array(z.object({ id: z.string(), name: z.string(), price: piastres, offered: z.boolean() })),
  days: z.array(tripDaySchema),
  sentAt: isoDateTime.nullable(),
  /** The page the school opens. Copied exactly as the API returns it. */
  link: z.string().nullable(),
  /** What the school asked to change. */
  schoolNote: z.string().nullable(),
  tripId: z.string().nullable(),
});
export type Quote = z.infer<typeof quoteSchema>;

/** What staff fill in. The rest of a quote belongs to the server. */
export const quoteInputSchema = quoteSchema.pick({ pricePerStudent: true, students: true, freeTeacherSeats: true, validUntil: true, installments: true, extras: true, days: true });
export type QuoteInput = z.infer<typeof quoteInputSchema>;

const rangeSchema = z.object({ min: piastres, max: piastres });

export const requestRowSchema = z.object({
  id: z.string(),
  schoolName: z.string(),
  contactName: z.string(),
  destination: z.string(),
  /** The first day of the month they asked for. */
  month: isoDate,
  days: z.number().int(),
  students: z.number().int(),
  source: requestSourceSchema,
  receivedAt: isoDateTime,
  /** null once somebody has answered. */
  replyDueAt: isoDateTime.nullable(),
  stage: requestStageSchema,
  lostReason: z.string().nullable(),
  owner: personRef.nullable(),
  quote: z.object({ status: quoteStatusSchema, total: piastres }).nullable(),
});
export type RequestRow = z.infer<typeof requestRowSchema>;
export const requestPageSchema = pageOf(requestRowSchema);

export const requestDetailSchema = requestRowSchema.extend({
  version: z.number().int(),
  contact: z.object({ name: z.string(), role: z.string(), email: z.string(), phone: z.string() }),
  teachers: z.number().int(),
  grades: z.string(),
  budget: rangeSchema.nullable(),
  extras: z.array(z.string()),
  pickup: z.string(),
  notes: z.string(),
  estimate: rangeSchema.nullable(),
  quote: quoteSchema.nullable(),
  /** Filled in from the request and the estimate rule, for a request without a quote. */
  suggestion: quoteInputSchema,
  /** The stages staff may move it to from here. The server decides. */
  allowedStages: z.array(requestStageSchema),
  history: z.array(historySchema),
});
export type RequestDetail = z.infer<typeof requestDetailSchema>;

export const requestOptionsSchema = z.object({ owners: z.array(personRef), destinations: z.array(z.string()), schools: z.array(personRef) });
export type RequestOptions = z.infer<typeof requestOptionsSchema>;

export interface LeadInput {
  schoolName: string;
  contact: RequestDetail["contact"];
  source: RequestSource;
  destination: string;
  month: string;
  days: number;
  students: number;
  teachers: number;
  grades: string;
  budget: { min: number; max: number } | null;
  notes: string;
  ownerId: string | null;
}

export interface ConvertInput {
  name: string;
  startDate: string;
  endDate: string;
}
