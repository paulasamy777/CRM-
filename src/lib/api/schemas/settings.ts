import { z } from "zod";
import { piastres } from "./common";
import { termsSchema } from "./trip";

export const settingsSchema = z.object({
  version: z.number().int(),
  /** Who gets an email for each new trip request. */
  requestEmails: z.array(z.string()),
  payments: z.object({
    /** Card on the site. InstaPay and cash are recorded by staff. */
    methods: z.object({ card: z.boolean(), instapay: z.boolean(), cash: z.boolean() }),
    /** How long a seat waits for the first payment. */
    holdHours: z.object({ card: z.number().int(), cash: z.number().int() }),
  }),
  reminders: z.object({
    /** Days before the due date. */
    installmentDays: z.array(z.number().int()),
    installmentOverdue: z.boolean(),
    /** Days before the upload deadline. */
    documentDays: z.array(z.number().int()),
  }),
  /** ID photos are deleted this many days after the trip ends. */
  retentionDays: z.number().int(),
  /** What a school can add to a trip in Plan a Trip. The price is for one student. */
  planExtras: z.array(z.object({ id: z.string(), name: z.string(), price: piastres })),
});
export type Settings = z.infer<typeof settingsSchema>;
export const agencyTermsSchema = z.object({ terms: termsSchema.nullable(), url: z.string().nullable() });
export type AgencyTerms = z.infer<typeof agencyTermsSchema>;
export type SettingsPatch = Partial<Omit<Settings, "version">>;

export const templateSchema = z.object({
  id: z.string(),
  version: z.number().int(),
  name: z.string(),
  /** When it is sent. */
  when: z.string(),
  channel: z.enum(["whatsapp", "email"]),
  subject: z.string().nullable(),
  body: z.string(),
  /** The only fields this message can be filled with. */
  fields: z.array(z.object({ key: z.string(), label: z.string(), sample: z.string() })),
});
export type Template = z.infer<typeof templateSchema>;

export const estimateRuleSchema = z.object({
  id: z.string(),
  version: z.number().int(),
  destination: z.string(),
  days: z.number().int(),
  /** Both null for any size. Only `maxSize` null for "81 or more". */
  minSize: z.number().int().nullable(),
  maxSize: z.number().int().nullable(),
  /** For one student, for the whole trip. */
  price: piastres,
  status: z.enum(["active", "paused"]),
});
export type EstimateRule = z.infer<typeof estimateRuleSchema>;
export type EstimateRuleInput = Omit<EstimateRule, "id" | "version" | "status">;

export const adjustmentsSchema = z.object({
  /** Percent on top of the base price, for example 12 or -6. */
  under30: z.number(),
  over80: z.number(),
  peak: z.number(),
  /** 1 to 12. */
  peakMonths: z.array(z.number().int()),
  /** The range shown is this many percent either side. */
  range: z.number(),
});
export type Adjustments = z.infer<typeof adjustmentsSchema>;

export const estimatesSchema = z.object({ rules: z.array(estimateRuleSchema), adjustments: adjustmentsSchema, version: z.number().int() });
export type Estimates = z.infer<typeof estimatesSchema>;
