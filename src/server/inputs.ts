import "server-only";
import { z } from "zod";
import { scopeSchema } from "@/lib/api/schemas/admin";
import { isoDate } from "@/lib/api/schemas/common";
import { contentSchema } from "@/lib/api/schemas/content";
import { adjustmentsSchema, estimateRuleSchema, settingsSchema } from "@/lib/api/schemas/settings";
import { basicsSchema, documentsSchema, itinerarySchema, paymentsSchema, pricingSchema, roomSchema, visibilitySchema } from "@/lib/api/schemas/trip";
import { preferencesSchema } from "@/lib/api/schemas/session";
import { permissionSchema } from "@/lib/auth/permissions";

const name = z.string().trim().min(1, "Write the name").max(200);
const version = z.number().int();
const password = z.string().min(10, "Use at least 10 characters").max(200);

export const signInInput = z.object({ email: z.string().max(320), password: z.string().max(200) });
export const setPasswordInput = z.object({ token: z.string().min(1).max(200), password });
export const preferencesInput = preferencesSchema.partial();

const member = z.object({ name, roleId: z.string(), tripIds: z.array(z.string()).max(1000) });
export const inviteInput = member.extend({ email: z.email("Write an email, such as name@example.com").max(320) });
export const memberInput = member.extend({ version });
export const accessInput = z.object({ version, active: z.boolean() });

export const roleInput = z.object({ name, scope: scopeSchema, permissions: z.array(permissionSchema).transform((keys) => [...new Set(keys)]) });
export const roleSaveInput = roleInput.extend({ version });

export const versionInput = z.object({ version });

/** A coordinator can have a landline or a number from abroad, so only the obvious mistakes are refused. */
const phone = z.string().trim().regex(/^[+\d][\d\s()-]{6,24}$/, "Check this phone number");
const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{4,20}$/, "Use 4 to 20 letters, numbers or dashes");
export const schoolInput = z.object({ name, code, coordinators: z.array(z.object({ name, email: z.email("Check this email"), phone })).max(50) });
export const schoolSaveInput = schoolInput.partial().extend({ version });

export const tripInput = z.object({ name, destination: name, startDate: isoDate, endDate: isoDate });
export const tripSectionInputs = {
  basics: basicsSchema.partial().extend({ version }),
  itinerary: itinerarySchema.partial().extend({ version }),
  pricing: pricingSchema.partial().extend({ version }),
  payments: paymentsSchema.partial().extend({ version }),
  documents: documentsSchema.partial().extend({ version }),
  room: roomSchema.partial().extend({ version }),
  visibility: visibilitySchema.extend({ code: code.nullable() }).partial().extend({ version }),
};

/** Only web addresses, so a link on the website can never run code. */
const link = z.url({ protocol: /^https?$/, message: "Write the whole address, starting with https://" });
const content = contentSchema.omit({ version: true });
export const contentInput = content
  .extend({
    films: z.array(content.shape.films.element.extend({ url: link })),
    contact: content.shape.contact.extend({ instagram: link.nullable(), tiktok: link.nullable() }),
  })
  .partial()
  .extend({ version });

const dayList = z.array(z.number().int().min(1).max(365)).max(10);
export const settingsInput = settingsSchema
  .omit({ version: true })
  .extend({
    requestEmails: z.array(z.email("Check this email")).max(20),
    payments: z.object({ methods: settingsSchema.shape.payments.shape.methods, holdHours: z.object({ card: z.number().int().min(1).max(720), cash: z.number().int().min(1).max(720) }) }),
    reminders: z.object({ installmentDays: dayList, installmentOverdue: z.boolean(), documentDays: dayList }),
    retentionDays: z.number().int().min(1).max(3650),
  })
  .partial()
  .extend({ version });
export const templateInput = z.object({ version, subject: z.string().max(300).nullable(), body: z.string().max(5000) });
export const ruleInput = estimateRuleSchema.omit({ id: true, version: true, status: true });
export const ruleSaveInput = estimateRuleSchema.omit({ id: true }).partial().extend({ version });
export const adjustmentsInput = adjustmentsSchema.extend({ version, peakMonths: z.array(z.number().int().min(1).max(12)) });

/* ---- Public website ---- */

export const schoolCodeInput = z.object({ code: z.string().max(40) });
