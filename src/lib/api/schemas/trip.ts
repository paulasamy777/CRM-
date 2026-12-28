import { z } from "zod";
import { isoDate, isoDateTime, personRef, piastres } from "./common";

/**
 * The trip as the editor sees it, one schema per section (design 9.5).
 * It starts from `Trip` in the website repo and adds what staff need (design 11.2).
 */
export const tripStatusSchema = z.enum(["draft", "published", "archived"]);
export type TripStatus = z.infer<typeof tripStatusSchema>;

export const photoSchema = z.object({ id: z.string(), url: z.string(), alt: z.string() });
export type Photo = z.infer<typeof photoSchema>;

export const mealSchema = z.enum(["breakfast", "lunch", "dinner"]);
export type Meal = z.infer<typeof mealSchema>;

export const tripDaySchema = z.object({
  id: z.string(),
  title: z.string(),
  stops: z.array(z.string()),
  meals: z.array(mealSchema),
  /** Where the group sleeps, null on the last day. */
  overnight: z.string().nullable(),
});
export type TripDay = z.infer<typeof tripDaySchema>;

export const addonSchema = z.object({
  id: z.string(),
  name: z.string(),
  price: piastres,
  /** How many students can take it. null means no limit. */
  limit: z.number().int().nullable(),
  enabled: z.boolean(),
});
export type Addon = z.infer<typeof addonSchema>;

/** Applies when a family cancels at least this many days before departure (DSH-83). */
export const refundTierSchema = z.object({ minDays: z.number().int(), percent: z.number() });
export type RefundTier = z.infer<typeof refundTierSchema>;

export const planInstallmentSchema = z.object({
  id: z.string(),
  label: z.string(),
  /** null on the first one, which is paid when booking. */
  dueDate: isoDate.nullable(),
  kind: z.enum(["amount", "percent"]),
  /** Piastres, or a percentage of the price. */
  value: z.number(),
});
export type PlanInstallment = z.infer<typeof planInstallmentSchema>;

/** DSH-85. "growing" has a first amount and then an amount per day or week. */
export const lateFeeRuleSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }),
  z.object({ kind: z.literal("fixed"), amount: piastres, graceDays: z.number().int() }),
  z.object({ kind: z.literal("percentage"), percent: z.number(), graceDays: z.number().int(), cap: piastres.nullable() }),
  z.object({
    kind: z.literal("growing"),
    initial: piastres,
    amount: piastres,
    per: z.enum(["day", "week"]),
    graceDays: z.number().int(),
    cap: piastres.nullable(),
  }),
]);
export type LateFeeRule = z.infer<typeof lateFeeRuleSchema>;

/** `value` is a percentage, or piastres when the kind is "fixed" (DSH-86). */
export const discountSchema = z.object({ kind: z.enum(["percent", "fixed"]), value: z.number() });
export type Discount = z.infer<typeof discountSchema>;

export const termsSchema = z.object({ version: z.string(), updatedAt: isoDateTime, fileName: z.string() });
export type Terms = z.infer<typeof termsSchema>;

export const basicsSchema = z.object({
  name: z.string(),
  destination: z.string(),
  startDate: isoDate,
  endDate: isoDate,
  description: z.string(),
  photos: z.array(photoSchema),
  manager: personRef.nullable(),
});
export const itinerarySchema = z.object({
  days: z.array(tripDaySchema),
  transportAndStay: z.array(z.string()),
  included: z.array(z.string()),
  notIncluded: z.array(z.string()),
  importantInfo: z.array(z.string()),
});
export const pricingSchema = z.object({
  price: piastres,
  freeTeacherSeats: z.number().int(),
  addons: z.array(addonSchema),
  refundTiers: z.array(refundTierSchema),
});
export const paymentsSchema = z.object({
  payInFull: z.boolean(),
  deposit: z.boolean(),
  installments: z.array(planInstallmentSchema),
  lateFee: lateFeeRuleSchema,
  payInFullDiscount: discountSchema.nullable(),
  /** Also give the pay-in-full discount when the rest is paid early. */
  discountOnEarlyPayoff: z.boolean(),
  siblingDiscount: discountSchema.nullable(),
  siblingStacks: z.boolean(),
  methods: z.object({ card: z.boolean(), instapay: z.boolean(), cash: z.boolean() }),
});
export const documentsSchema = z.object({
  required: z.boolean(),
  deadline: isoDateTime.nullable(),
  reviewer: personRef.nullable(),
  agencyTerms: termsSchema.nullable(),
  schoolTerms: termsSchema.nullable(),
  requireGuardian: z.boolean(),
});
export const roomSchema = z.object({
  enabled: z.boolean(),
  opensAt: isoDateTime.nullable(),
  closesAt: isoDateTime.nullable(),
  peerLimit: z.number().int(),
  closedByStaff: z.boolean(),
});
export const visibilitySchema = z.object({
  audience: z.enum(["public", "school"]),
  school: personRef.nullable(),
  code: z.string().nullable(),
  /** Copied exactly as the API returns it. */
  privateLink: z.string().nullable(),
  seats: z.number().int(),
  bookingClosesAt: isoDateTime.nullable(),
  showSpotsLeft: z.boolean(),
});

export const tripSchema = z.object({
  id: z.string(),
  /** Sent back with every save. An old one is refused with a 409 (design 6.5). */
  version: z.number().int(),
  status: tripStatusSchema,
  seatsBooked: z.number().int(),
  updatedAt: isoDateTime,
  basics: basicsSchema,
  itinerary: itinerarySchema,
  pricing: pricingSchema,
  payments: paymentsSchema,
  documents: documentsSchema,
  room: roomSchema,
  visibility: visibilitySchema,
});
export type Trip = z.infer<typeof tripSchema>;
