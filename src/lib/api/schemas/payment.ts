import { z } from "zod";
import { pageOf } from "../list";
import { installmentSchema, paymentMethodSchema } from "./booking";
import { isoDate, isoDateTime, piastres } from "./common";
import { refundTierSchema } from "./trip";

const bookingRef = { bookingId: z.string(), code: z.string(), travellerName: z.string(), bookerName: z.string(), tripName: z.string() };

export const installmentRowSchema = z.object({
  id: z.string(),
  ...bookingRef,
  label: z.string(),
  amount: piastres,
  lateFee: piastres,
  dueDate: isoDate,
  status: installmentSchema.shape.status,
  method: paymentMethodSchema.nullable(),
  receivedAt: isoDateTime.nullable(),
  /** Left out by the server for people without finance.view (design 10.2). */
  cardFee: piastres.optional(),
  charged: piastres.optional(),
  /** Payments go in order, so only the next unpaid installment of a booking can be recorded (PAY-04). */
  allowedActions: z.array(z.enum(["record_payment", "waive_late_fee", "remind"])),
});
export type InstallmentRow = z.infer<typeof installmentRowSchema>;
export const installmentPageSchema = pageOf(installmentRowSchema);

export const paymentCountsSchema = z.object({ receipts: z.number().int(), issues: z.number().int(), cancellations: z.number().int() });
export type PaymentCounts = z.infer<typeof paymentCountsSchema>;

export const receiptSchema = z.object({
  id: z.string(),
  ...bookingRef,
  label: z.string(),
  /** What the family typed next to the photo. */
  claimed: piastres,
  /** The installment with its late fee, today. */
  expected: piastres,
  reference: z.string().nullable(),
  submittedAt: isoDateTime,
  status: z.enum(["waiting", "accepted", "rejected"]),
  file: z.object({ url: z.string(), kind: z.enum(["image", "pdf"]) }),
  rejectionReason: z.string().nullable(),
  reviewedBy: z.string().nullable(),
});
export type Receipt = z.infer<typeof receiptSchema>;
export const receiptPageSchema = pageOf(receiptSchema);

export const issueSchema = z.object({
  id: z.string(),
  ...bookingRef,
  kind: z.enum(["amount", "currency", "late"]),
  expected: piastres,
  /** In the smallest unit of `currency`. */
  received: z.number().int(),
  currency: z.string(),
  receivedAt: isoDateTime,
  status: z.enum(["open", "resolved"]),
  resolution: z.string().nullable(),
  resolvedBy: z.string().nullable(),
});
export type PaymentIssue = z.infer<typeof issueSchema>;
export const issuePageSchema = pageOf(issueSchema);

export const cancellationStatusSchema = z.enum(["requested", "processing", "refunded", "failed", "closed", "declined"]);
export type CancellationStatus = z.infer<typeof cancellationStatusSchema>;

export const cancellationRowSchema = z.object({
  id: z.string(),
  ...bookingRef,
  requestedAt: isoDateTime,
  departure: isoDate,
  paid: piastres,
  /** The refund that was decided, or the suggested one. */
  refund: piastres,
  status: cancellationStatusSchema,
});
export type CancellationRow = z.infer<typeof cancellationRowSchema>;
export const cancellationPageSchema = pageOf(cancellationRowSchema);

export const cancellationDetailSchema = cancellationRowSchema.extend({
  version: z.number().int(),
  familyNote: z.string(),
  daysBefore: z.number().int(),
  tiers: z.array(refundTierSchema),
  /** The one that applies today. */
  tier: refundTierSchema.nullable(),
  suggested: piastres,
  /** Only card money can go back to a card. */
  paidByCard: piastres,
  paidByHand: piastres,
  decision: z.object({ amount: piastres, method: z.enum(["card", "hand"]), reason: z.string(), by: z.string(), at: isoDateTime, failure: z.string().nullable() }).nullable(),
  allowedActions: z.array(z.enum(["refund", "decline"])),
});
export type CancellationDetail = z.infer<typeof cancellationDetailSchema>;

export interface RefundInput {
  cancellationId: string;
  version: number;
  /** Zero cancels the booking without a refund. */
  amount: number;
  method: "card" | "hand";
  reason: string;
}
