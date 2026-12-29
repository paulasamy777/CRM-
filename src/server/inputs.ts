import "server-only";
import { z } from "zod";
import { scanSchema } from "@/lib/api/schemas/field";
import { scopeSchema } from "@/lib/api/schemas/admin";
import { isoDate } from "@/lib/api/schemas/common";
import { bookingDetailSchema, bookingStatusSchema, genderSchema } from "@/lib/api/schemas/booking";
import { sideSchema } from "@/lib/api/schemas/document";
import { contentSchema } from "@/lib/api/schemas/content";
import { quoteInputSchema, requestSourceSchema, requestStageSchema } from "@/lib/api/schemas/request";
import { adjustmentsSchema, estimateRuleSchema, settingsSchema } from "@/lib/api/schemas/settings";
import { basicsSchema, documentsSchema, itinerarySchema, paymentsSchema, pricingSchema, roomSchema, visibilitySchema } from "@/lib/api/schemas/trip";
import { preferencesSchema, tableLayoutSchema } from "@/lib/api/schemas/session";
import { cairoDate } from "@/lib/dates";
import { permissionSchema } from "@/lib/auth/permissions";
import { parseEgyptianMobile } from "@/lib/phone";

const name = z.string().trim().min(1, "Write the name").max(200);
const version = z.number().int();
const password = z.string().min(10, "Use at least 10 characters").max(200);

export const signInInput = z.object({ email: z.string().max(320), password: z.string().max(200) });
export const forgotStaffInput = z.object({ email: z.email("Enter your work email, such as name@example.com").max(320) });
export const setPasswordInput = z.object({ token: z.string().min(1).max(200), password });
export const preferencesInput = preferencesSchema.partial();

const member = z.object({ name, roleId: z.string(), tripIds: z.array(z.string()).max(1000) });
export const inviteInput = member.extend({ email: z.email("Write an email, such as name@example.com").max(320) });
export const memberInput = member.extend({ version });
export const accessInput = z.object({ version, active: z.boolean() });

export const roleInput = z.object({ name, scope: scopeSchema, permissions: z.array(permissionSchema).transform((keys) => [...new Set(keys)]) });
export const roleSaveInput = roleInput.extend({ version });

export const versionInput = z.object({ version });

const mobile = z.string().max(40).transform((text, context) => {
  const found = parseEgyptianMobile(text);
  if (!found) context.addIssue({ code: "custom", message: "Enter a mobile number like 01xxxxxxxxx or +20." });
  return found ?? z.NEVER;
});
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
    planExtras: z.array(z.object({ id: z.string().min(1).max(64), name: z.string().trim().min(1, "Write a name").max(80), price: z.number().int().min(1).max(100_000_000) })).max(30),
  })
  .partial()
  .extend({ version });
export const templateInput = z.object({ version, subject: z.string().max(300).nullable(), body: z.string().max(5000) });
export const ruleInput = estimateRuleSchema.omit({ id: true, version: true, status: true });
export const ruleSaveInput = estimateRuleSchema.omit({ id: true }).partial().extend({ version });
export const adjustmentsInput = adjustmentsSchema.extend({ version, peakMonths: z.array(z.number().int().min(1).max(12)) });

const reason = z.string().trim().min(1, "Write the reason").max(1000);
export const reasonInput = z.object({ reason });
const ids = z.array(z.string()).max(5000);
/** Ticked rows, or the filter that finds them. */
const listParams = z.object({ q: z.string().optional(), view: z.string().optional(), sort: z.string().optional(), from: isoDate.optional(), to: isoDate.optional(), filters: z.record(z.string(), z.array(z.string())).optional() });
export const targetInput = z.union([z.object({ ids }), z.object({ filter: listParams })]);

const optionalText = z.string().trim().max(1000);
const { traveller } = bookingDetailSchema.shape;
const bookingContact = z.object({ name, phone });
const bookingEdit = z.object({
  version,
  reason,
  traveller: traveller.extend({ name, nationality: name, idNumber: z.string().trim().min(4, "Check this number").max(30), email: z.email("Check this email"), grade: z.string().trim().max(50).nullable() }).partial().optional(),
  emergency: bookingContact.optional(),
  guardian: bookingContact.nullable().optional(),
  health: z.object({ dietary: optionalText, medical: optionalText, requests: optionalText }).partial().optional(),
});
/** One address for two saves: a field in the table, or a group of facts with a reason. */
export const bookingPatchInput = z.union([bookingEdit, z.object({ dietary: optionalText })]);
export const noteInput = z.object({ text: z.string().trim().min(1, "Write the note").max(5000) });
export const holdInput = z.object({ version, hours: z.number().int().min(1).max(720), reason });
export const bulkBookingsInput = z.object({ action: z.literal("status"), target: targetInput, status: bookingStatusSchema, reason });
export const familyInput = z.object({ version, name: name.regex(/\S\s+\S/, "Write the first and the last name"), phone: mobile, reason });

export const paymentInput = z.object({ installmentId: z.string(), method: z.enum(["instapay", "cash", "manual"]), amount: z.number().int().min(0).max(1_000_000_000), receivedOn: isoDate, note: z.string().trim().max(1000) });
export const cancellationInput = z.object({ bookingId: z.string(), reason });
export const declineInput = z.object({ version, reason });
export const refundInput = z.object({ cancellationId: z.string(), version, amount: z.number().int().min(0), method: z.enum(["card", "hand"]), reason });

export const rejectInput = z.object({ version, reason, sides: z.array(sideSchema).min(1, "Choose the side").transform((sides) => [...new Set(sides)]) });
export const approveManyInput = z.object({ action: z.literal("approve"), ids });
const capacity = z.number().int().min(1).max(200);
const unitName = z.string().trim().min(1, "Write the name").max(50);
export const unitsInput = z.object({ names: z.array(unitName).min(1).max(100), capacity });
export const unitInput = z.object({ name: unitName, capacity });
export const moveInput = z.object({ bookingIds: z.array(z.string()).min(1).max(200), unitId: z.string().nullable(), seat: z.number().int().min(1).optional() });

const amount = z.number().int().min(0).max(1_000_000_000);
const requestContact = z.object({ name, role: z.string().trim().max(100), email: z.union([z.literal(""), z.email("Check this email")]), phone: z.union([z.literal(""), phone]) });
const people = z.number().int().min(0).max(10_000);
export const leadInput = z.object({
  schoolName: name,
  contact: requestContact,
  source: requestSourceSchema,
  destination: name,
  month: isoDate.transform((day) => `${day.slice(0, 7)}-01`),
  days: z.number().int().min(1).max(60),
  students: people.min(1),
  teachers: people,
  grades: optionalText,
  budget: z.object({ min: amount, max: amount }).refine(({ min, max }) => min <= max, "The first amount is above the second").nullable(),
  notes: z.string().trim().max(5000),
  ownerId: z.string().nullable(),
});
export const stageInput = z.object({ version, stage: requestStageSchema, reason: z.string().trim().max(1000).optional() });
export const ownerInput = z.object({ version, ownerId: z.string().nullable() });
const quoteFields = quoteInputSchema.extend({ pricePerStudent: amount.min(1, "Write the price"), students: people.min(1), freeTeacherSeats: people, installments: z.array(quoteInputSchema.shape.installments.element.extend({ label: name, amount })).min(1).max(24), days: quoteInputSchema.shape.days.max(60) });
export const quoteInput = z.object({ version, quote: quoteFields });
export const convertInput = z.object({ name, startDate: isoDate, endDate: isoDate });

export const reminderInput = z.object({ kind: z.enum(["payment", "document"]), target: targetInput });
const viewFields = z.object({ query: z.string().max(4000), layout: tableLayoutSchema.nullable() });
export const viewInput = viewFields.extend({ table: z.string().min(1).max(50), name: name.max(60) });
export const viewSaveInput = viewFields.partial();

const format = z.enum(["xlsx", "pdf", "zip"]);
const columnIds = z.array(z.string().max(50)).max(100);
export const exportQueryInput = z.object({ format });
export const exportInput = z.object({ format, params: listParams.default({}), columns: columnIds.optional(), target: targetInput.optional() });

/* ---- Trip day ---- */
export const scansInput = z.object({ scans: z.array(scanSchema).max(1000) });
export const tagsInput = z.object({ bookingIds: z.array(z.string().max(64)).max(500) });

/* ---- Public website ---- */
export const photoConsentInput = z.object({ consent: z.boolean() });

const fullName = (message: string) => z.string().trim().max(200).regex(/\S\s+\S/, message);
const choice = (message: string) => z.string().trim().min(1, message).max(200);
const travellerInput = z
  .object({
    fullName: fullName("Enter the full name as on the ID, at least two names."),
    dateOfBirth: isoDate.refine((day) => day < cairoDate() && day > "1900-01-01", "Check the date of birth."),
    gender: genderSchema,
    nationality: choice("Enter the nationality."),
    idType: z.enum(["national_id", "passport"]),
    idNumber: z.string().max(40).transform((text) => text.replace(/\s/g, "").toUpperCase()),
    email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email.").max(320)),
    grade: z.string().trim().max(50).nullable(),
    health: z.object({ dietary: choice("Tell us the food needs."), medical: choice("Tell us about the condition or allergy."), specialRequests: z.string().trim().max(500, "Keep it under 500 characters.") }),
    emergencyContact: z.object({ name: choice("Enter the contact's name."), mobile }),
  })
  .refine(({ idType, idNumber }) => (idType === "national_id" ? /^\d{14}$/ : /^[A-Z0-9]{6,9}$/).test(idNumber), { path: ["idNumber"], message: "Check the ID number." });
export const bookingInput = z.object({
  tripSlug: z.string().max(200),
  schoolCode: z.string().max(40).nullable(),
  travellers: z.array(travellerInput).min(1).max(10, "Book up to 10 travellers at once."),
  addonIds: z.array(z.string()).max(50),
  paymentOption: z.enum(["full", "deposit"]),
});
const signature = fullName("Type your full name, at least two names.");
export const slipInput = z.object({ fullName: signature, guardian: z.object({ name: choice("Enter the guardian's full name."), whatsapp: mobile }).nullable() });
export const roomPickInput = z.object({ travellerId: z.string(), friendTravellerId: z.string() });

export const schoolCodeInput = z.object({ code: z.string().max(40) });

const familyEmail = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email.").max(320));
const familyPassword = z.string().min(8, "Use at least 8 characters.").max(200);
const oneTimeCode = z.string().max(20).transform((text) => text.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/, "Enter the 6-digit code."));
const instagram = z
  .string()
  .trim()
  .max(200, "Keep it under 200 characters.")
  .regex(/^$|^@?[\w.]{1,30}$|^(https?:\/\/)?(www\.)?instagram\.com\/[\w.]{1,30}\/?(\?.*)?$/i, "Enter your Instagram handle (like @name) or profile link.")
  .nullable()
  .transform((value) => value || null);

const account = z.object({
  firstName: z.string().trim().min(1, "Enter your first name.").max(100),
  lastName: z.string().trim().min(1, "Enter your last name.").max(100),
  email: familyEmail,
  phone: mobile,
  instagram,
  gender: genderSchema,
});
export const signUpInput = account.extend({ password: familyPassword });
export const accountInput = account.partial();
export const familySignInInput = z.object({ identifier: z.string().max(320), password: z.string().max(200) });
export const forgotInput = z.object({ email: familyEmail });
export const resetInput = z.object({ email: familyEmail, code: oneTimeCode, password: familyPassword });
export const setupCodeInput = z.object({ phone: mobile });
export const setupInput = z.object({ phone: mobile, code: oneTimeCode, password: familyPassword });
export const newPasswordInput = z.object({ current: z.string().max(200), password: familyPassword });
export const codeInput = z.object({ code: oneTimeCode });
export const guardianInput = z.object({ code: oneTimeCode, fullName: signature, relation: z.enum(["parent", "legal_guardian"]), idLast4: z.string().regex(/^\d{4}$/, "Enter the last 4 digits of your ID.").nullable() });
export const payInput = z.object({ settle: z.enum(["next", "balance"]) });
export const cancelRequestInput = z.object({ reason: z.string().trim().min(10, "Tell us a bit more, at least 10 characters.").max(1000, "Keep it under 1,000 characters.") });
export const planInput = z.object({
  school: choice("Enter your school's name."),
  destinationId: z.string().max(200).nullable(),
  customDestination: z.string().trim().max(200).nullable(),
  /** "2027-03", or "not_sure". */
  preferredMonth: z.union([z.literal("not_sure"), z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)]),
  days: z.number().int().min(1).max(60),
  groupSize: people.min(1),
  teachers: people.default(0),
  grades: z.string().trim().max(100).default(""),
  budgetPerStudent: amount.nullable(),
  extraIds: z.array(z.string()).max(50),
  contact: z.object({ name: choice("Enter your full name."), role: choice("Tell us your role."), email: familyEmail, phone: mobile }),
  notes: z.string().trim().max(3000),
});
export const answerInput = z.discriminatedUnion("answer", [z.object({ answer: z.literal("approve") }), z.object({ answer: z.literal("changes"), note: z.string().trim().min(5, "Tell us what to change.").max(2000) })]);
