import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { listRows } from "@/lib/api/listRows";
import type { ListParams, Page } from "@/lib/api/list";
import type { ConvertInput, LeadInput, Quote, QuoteInput, RequestDetail, RequestOptions, RequestRow, RequestStage } from "@/lib/api/schemas/request";
import { blankTrip } from "@/lib/blankTrip";
import { cairoDate, formatDate } from "@/lib/dates";
import { estimateFor, ruleFor } from "@/lib/estimate";
import { formatEgp } from "@/lib/money";
import { suggestQuote } from "@/lib/quote";
import { addAudit } from "./audit";
import { db, type Executor, type Tx } from "./db";
import { serverEnv } from "./env";
import { conflict, invalid, notFound } from "./errors";
import { newId } from "./ids";
import { queueMessage } from "./messages";
import { once } from "./once";
import { staffById } from "./people";
import { slugOf } from "./public-trips";
import { countTry } from "./rate-limit";
import { auditLog, requests, roles, schools, staffUsers, trips } from "./schema";
import { newToken } from "./secrets";
import type { Staff } from "./session";
import { getEstimates, getSettings } from "./settings";
import { agencyTerms, insertTrip } from "./trips";

const STAGES: Record<RequestStage, string> = { new: "New", contacted: "Contacted", quoted: "Quoted", won: "Won", lost: "Lost" };
/** Quoted and Won are never set by hand. Sending a quote and the school's answer do that. */
const ALLOWED: Record<RequestStage, RequestStage[]> = { new: ["contacted", "lost"], contacted: ["lost"], quoted: ["lost"], won: [], lost: ["contacted"] };
/** The website promises an answer within 30 minutes. A lead that staff write down has more time. */
const REPLY_MINUTES = { website: 30, byHand: 240 };

type Row = typeof requests.$inferSelect;
type Change = { action: string; before?: string | null; after?: string | null; reason?: string | null };

function toRow(row: Row, owners: Map<string, { id: string; name: string }>): RequestRow {
  const { id, schoolName, details, destination, month, days, students, source, receivedAt, replyDueAt, stage, lostReason, quote } = row;
  return {
    id,
    schoolName,
    contactName: details.contact.name,
    destination,
    month,
    days,
    students,
    source,
    receivedAt: receivedAt.toISOString(),
    replyDueAt: stage === "new" ? (replyDueAt?.toISOString() ?? null) : null,
    stage,
    lostReason,
    owner: owners.get(row.ownerId ?? "") ?? null,
    quote: quote && { status: quote.status, total: quote.pricePerStudent * quote.students },
  };
}

async function toDetail(tx: Executor, row: Row): Promise<RequestDetail> {
  const { details, teachers, destination, days, students } = row;
  const history = await tx.select().from(auditLog).where(and(eq(auditLog.area, "request"), eq(auditLog.recordId, row.id))).orderBy(desc(auditLog.seq));
  return {
    ...toRow(row, await staffById(tx, [row.ownerId])),
    ...details,
    version: row.version,
    teachers,
    quote: row.quote,
    suggestion: suggestQuote({ ...details, teachers, destination, days, students }, (await getSettings(tx)).planExtras),
    allowedStages: ALLOWED[row.stage],
    history: history.map(({ seq, at, by, action, before, after, reason }) => ({ id: `aud-${seq}`, at: at.toISOString(), by, action, before, after, reason })),
  };
}

export async function listRequests(params: ListParams): Promise<Page<RequestRow>> {
  const all = await db().select().from(requests);
  const owners = await staffById(db(), all.map((row) => row.ownerId));
  const phones = new Map(all.map((row) => [row.id, row.details.contact.phone]));
  return listRows(all.map((row) => toRow(row, owners)), params, {
    search: (row) => [row.schoolName, row.contactName, row.destination, phones.get(row.id)],
    filters: { source: (row, value) => row.source === value, owner: (row, value) => (row.owner?.id ?? "none") === value, destination: (row, value) => row.destination === value },
    views: Object.fromEntries(Object.keys(STAGES).map((stage) => [stage, (row: RequestRow) => row.stage === stage])),
    sorts: {
      // The closest deadline first, then the one that has waited longest.
      reply: (row) => `${row.replyDueAt ?? "9"} ${row.receivedAt}`,
      received: (row) => row.receivedAt,
      school: (row) => row.schoolName,
      owner: (row) => row.owner?.name,
      students: (row) => row.students,
    },
    defaultSort: "reply",
    date: (row) => cairoDate(new Date(row.receivedAt)),
  });
}

export async function requestOptions(): Promise<RequestOptions> {
  const name = sql`lower(${staffUsers.name})`;
  const [asked, planned] = [await db().selectDistinct({ destination: requests.destination }).from(requests), await db().selectDistinct({ destination: trips.destination }).from(trips)];
  return {
    // People whose role can work on requests.
    owners: await db().select({ id: staffUsers.id, name: staffUsers.name }).from(staffUsers).innerJoin(roles, eq(roles.id, staffUsers.roleId)).where(and(eq(staffUsers.status, "active"), sql`'requests.manage' = any(${roles.permissions})`)).orderBy(name),
    destinations: [...new Set([...asked, ...planned].map((row) => row.destination))].toSorted(),
    schools: await db().select({ id: schools.id, name: schools.name }).from(schools).orderBy(sql`lower(${schools.name})`),
  };
}

export async function nextRequest(): Promise<{ id: string | null }> {
  const [row] = await db().select({ id: requests.id }).from(requests).where(eq(requests.stage, "new")).orderBy(asc(requests.replyDueAt), asc(requests.receivedAt)).limit(1);
  return { id: row?.id ?? null };
}

export async function getRequest(id: string, tx: Executor = db()): Promise<RequestDetail> {
  const [row] = await tx.select().from(requests).where(eq(requests.id, id));
  if (!row) throw notFound("this request");
  return toDetail(tx, row);
}

const line = (tx: Tx, by: Staff | string, { id, schoolName }: Pick<Row, "id" | "schoolName">, change: Change) => addAudit(tx, by, { area: "request", record: { id, label: schoolName }, ...change });
const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000);

async function schoolByName(tx: Tx, name: string): Promise<string | null> {
  const [school] = await tx.select({ id: schools.id }).from(schools).where(eq(sql`lower(${schools.name})`, name.toLowerCase()));
  return school?.id ?? null;
}

export function createLead(staff: Staff, { contact, grades, budget, notes, ownerId, ...input }: LeadInput): Promise<{ id: string }> {
  return db().transaction(async (tx) => {
    if (ownerId && !(await staffById(tx, [ownerId])).size) throw notFound("this person");
    const row = { ...input, ownerId, id: newId("req"), schoolId: await schoolByName(tx, input.schoolName), replyDueAt: minutesFromNow(REPLY_MINUTES.byHand), details: { contact, grades, budget, notes, extras: [], pickup: "School gate", estimate: null } };
    await tx.insert(requests).values(row);
    await line(tx, staff, row, { action: "Added by hand" });
    return { id: row.id };
  });
}

/** Locks a request, changes it, and gives it back with a new version. */
function change(id: string, version: number, work: (tx: Tx, row: Row) => Promise<Partial<typeof requests.$inferInsert>>): Promise<RequestDetail> {
  return db().transaction(async (tx) => {
    const [row] = await tx.select().from(requests).where(eq(requests.id, id)).for("update");
    if (!row) throw notFound("this request");
    if (row.version !== version) throw conflict();
    await tx.update(requests).set({ ...(await work(tx, row)), version: version + 1 }).where(eq(requests.id, id));
    return getRequest(id, tx);
  });
}

export const setStage = (staff: Staff, id: string, { version, stage, reason }: { version: number; stage: RequestStage; reason?: string }) =>
  change(id, version, async (tx, row) => {
    if (!ALLOWED[row.stage].includes(stage)) throw invalid("The request cannot move to this stage.");
    if (stage === "lost" && !reason) throw invalid("Write a reason.");
    await line(tx, staff, row, { action: "Stage", before: STAGES[row.stage], after: STAGES[stage], reason });
    // The school can no longer approve the quote of a request that is lost.
    return { stage, lostReason: stage === "lost" ? reason : null, ...(stage === "lost" ? { quoteKey: null } : {}) };
  });

export const assignRequest = (staff: Staff, id: string, { version, ownerId }: { version: number; ownerId: string | null }) =>
  change(id, version, async (tx, row) => {
    const names = await staffById(tx, [row.ownerId, ownerId]);
    if (ownerId && !names.has(ownerId)) throw notFound("this person");
    await line(tx, staff, row, { action: "Owner", before: names.get(row.ownerId ?? "")?.name ?? "Nobody", after: names.get(ownerId ?? "")?.name ?? "Nobody" });
    return { ownerId };
  });

function draft({ stage, quote: before }: Row, input: QuoteInput): Quote {
  if (stage === "won" || stage === "lost") throw invalid("This request is closed.");
  if (input.installments.reduce((sum, item) => sum + item.amount, 0) !== input.pricePerStudent) throw invalid("The installments do not add up to the price.");
  // The school keeps the version it has seen. A change after that starts a new one.
  const isNew = !before || before.status !== "draft";
  return { ...input, id: before?.id ?? newId("quo"), version: isNew ? (before?.version ?? 0) + 1 : before.version, status: "draft", sentAt: null, link: null, schoolNote: before?.schoolNote ?? null, tripId: null };
}

export const saveQuote = (_staff: Staff, id: string, { version, quote }: { version: number; quote: QuoteInput }) => change(id, version, async (_tx, row) => ({ quote: draft(row, quote), quoteKey: null }));

export const sendQuote = (staff: Staff, id: string, { version, quote }: { version: number; quote: QuoteInput }) =>
  change(id, version, async (tx, row) => {
    if (quote.validUntil < cairoDate()) throw invalid("The quote is valid until a day that has passed.");
    const { contact } = row.details;
    if (!contact.email && !contact.phone) throw invalid("Write an email or a phone number first.");
    const quoteKey = newToken();
    const link = new URL(`/quotes/${quoteKey}`, serverEnv().WEBSITE_ORIGIN).href;
    const next: Quote = { ...draft(row, quote), status: "sent", sentAt: new Date().toISOString(), schoolNote: null, link };
    const price = formatEgp(next.pricePerStudent);
    await line(tx, staff, row, { action: `Quote version ${next.version} sent`, after: `${price} for ${next.students} students, valid until ${formatDate(next.validUntil)}` });
    const fields = { contact_name: contact.name, school_name: row.schoolName, destination: row.destination, price, students: String(next.students), valid_until: formatDate(next.validUntil), link };
    if (contact.phone) await queueMessage(tx, { templateId: "tpl-quote-whatsapp", to: contact.phone, fields });
    if (contact.email) await queueMessage(tx, { templateId: "tpl-quote", to: contact.email, fields });
    return { quote: next, quoteKey, stage: "quoted" };
  });

/** DSH-33: an approved quote becomes a draft trip with the details copied. */
export async function convertRequest(staff: Staff, id: string, input: ConvertInput): Promise<{ tripId: string }> {
  if (input.startDate > input.endDate) throw invalid("The trip ends before it starts.");
  if (input.startDate < cairoDate()) throw invalid("This day has passed.");
  return db().transaction(async (tx) => {
    const [row] = await tx.select().from(requests).where(eq(requests.id, id)).for("update");
    if (!row) throw notFound("this request");
    const { quote } = row;
    if (quote?.status !== "approved") throw invalid("Only an approved quote can become a trip.");
    const [school] = row.schoolId ? await tx.select().from(schools).where(eq(schools.id, row.schoolId)) : [];
    const tripId = newId("trp");
    const trip = blankTrip(tripId, await agencyTerms(tx), { ...input, destination: row.destination });
    trip.pricing = { ...trip.pricing, price: quote.pricePerStudent, freeTeacherSeats: quote.freeTeacherSeats, addons: quote.extras.filter((extra) => extra.offered).map((extra) => ({ id: newId("add"), name: extra.name, price: extra.price, limit: null, enabled: true })) };
    trip.itinerary.days = trip.itinerary.days.map((empty, index) => (quote.days[index] ? { ...quote.days[index], id: empty.id } : empty));
    trip.payments.deposit = quote.installments.length > 1;
    trip.payments.installments = quote.installments.map(({ label, dueDate, amount }) => ({ id: newId("plan"), label, dueDate, kind: "amount", value: amount }));
    trip.visibility = { ...trip.visibility, audience: "school", school: school ? { id: school.id, name: school.name } : null, code: school?.code ?? null, seats: quote.students, showSpotsLeft: false };
    await insertTrip(tx, trip);
    await addAudit(tx, staff, { area: "trip", record: { id: tripId, label: input.name }, action: "Trip added", reason: `Quote of ${row.schoolName}` });
    await tx.update(requests).set({ quote: { ...quote, status: "converted", tripId }, stage: "won", version: sql`${requests.version} + 1` }).where(eq(requests.id, id));
    await line(tx, staff, row, { action: "Turned into a draft trip", after: input.name });
    return { tripId };
  });
}

/* ---- The website ---- */

/** WEB-101: what the live price is worked out from. Only the rules that are in use. */
export async function publicEstimates() {
  const { rules, adjustments } = await getEstimates();
  return {
    rules: rules.filter((rule) => rule.status === "active").map(({ id, destination, days, minSize, maxSize, price }) => ({ id, destinationId: slugOf(destination), destinationName: destination, days, minSize, maxSize, price })),
    adjustments,
    extras: (await getSettings()).planExtras.map(({ id, name, price }) => ({ id, name, perStudent: price })),
  };
}

export interface PlanInput {
  school: string;
  destinationId: string | null;
  customDestination: string | null;
  preferredMonth: string;
  days: number;
  groupSize: number;
  teachers: number;
  grades: string;
  budgetPerStudent: number | null;
  extraIds: string[];
  contact: { name: string; role: string; email: string; phone: string };
  notes: string;
}

/** WEB-103: a request for staff, and an email to the people in Settings. */
export async function submitPlan(input: PlanInput, key: string, ip: string): Promise<{ requestId: string }> {
  await countTry(`plan:${ip}`, 30);
  return db().transaction((tx) =>
    once(tx, `plan:${key}`, async () => {
      const { rules, adjustments } = await getEstimates(tx);
      const places = [...rules.map((rule) => rule.destination), ...(await tx.selectDistinct({ name: trips.destination }).from(trips)).map((row) => row.name)];
      const destination = input.destinationId ? places.find((name) => slugOf(name) === input.destinationId) : input.customDestination;
      if (!destination) throw invalid("Pick a destination.", { destinationId: "Pick a destination." });
      const isSure = input.preferredMonth !== "not_sure";
      const month = `${isSure ? input.preferredMonth : cairoDate().slice(0, 7)}-01`;
      const rule = ruleFor(rules, { destination, days: input.days, students: input.groupSize });
      const extras = (await getSettings(tx)).planExtras.filter((extra) => input.extraIds.includes(extra.id));
      const more = extras.reduce((sum, extra) => sum + extra.price, 0);
      const range = rule && estimateFor(rule, adjustments, { students: input.groupSize, month: isSure ? Number(input.preferredMonth.slice(5)) : 0 });
      const row = {
        id: newId("req"),
        source: "website" as const,
        schoolName: input.school,
        // The form adds the area after a comma.
        schoolId: (await schoolByName(tx, input.school)) ?? (await schoolByName(tx, input.school.split(",")[0].trim())),
        replyDueAt: minutesFromNow(REPLY_MINUTES.website),
        destination,
        month,
        days: input.days,
        students: input.groupSize,
        teachers: input.teachers,
        details: {
          contact: input.contact,
          grades: input.grades,
          budget: input.budgetPerStudent === null ? null : { min: input.budgetPerStudent, max: input.budgetPerStudent },
          extras: extras.map((extra) => extra.name),
          pickup: "School gate",
          notes: [input.notes, !isSure && "They are not sure about the month yet."].filter(Boolean).join("\n\n"),
          estimate: range && { min: range.low + more, max: range.high + more },
        },
      };
      await tx.insert(requests).values(row);
      await line(tx, input.contact.name, row, { action: "Sent the Plan a Trip form" });
      const fields = { school_name: row.schoolName, contact_name: input.contact.name, destination, students: String(input.groupSize), link: new URL(`/requests/${row.id}`, serverEnv().APP_ORIGIN).href };
      for (const to of (await getSettings(tx)).requestEmails) await queueMessage(tx, { templateId: "tpl-request", to, fields });
      return { requestId: row.id };
    }),
  );
}

async function byKey(tx: Executor, key: string, lock = false): Promise<Row & { quote: Quote }> {
  const query = tx.select().from(requests).where(eq(requests.quoteKey, key));
  const [row] = await (lock ? query.for("update") : query);
  if (!row?.quote) throw new ApiError(404, "not_found", "This quote is not there any more. Ask TripIt for the newest one.");
  return row as Row & { quote: Quote };
}

/** The page a school opens from the link. It has nothing about who works on it. */
export async function openQuote(key: string, tx: Executor = db()) {
  const { schoolName, destination, quote, details } = await byKey(tx, key);
  const { version, status, pricePerStudent, students, freeTeacherSeats, validUntil, installments, extras, days, schoolNote } = quote;
  return {
    schoolName,
    contactName: details.contact.name,
    destination,
    version,
    status: status === "converted" ? "approved" : status,
    pricePerStudent,
    students,
    freeTeacherSeats,
    total: pricePerStudent * students,
    validUntil,
    isOver: validUntil < cairoDate(),
    installments,
    extras: extras.filter((extra) => extra.offered).map(({ name, price }) => ({ name, price })),
    days: days.map(({ title, stops, meals, overnight }) => ({ title, stops, meals, overnight })),
    schoolNote,
  };
}

/** DSH-32: the school approves, or asks for changes. */
export async function answerQuote(key: string, input: { answer: "approve" } | { answer: "changes"; note: string }, ip: string) {
  await countTry(`quote:${ip}`, 60);
  return db().transaction(async (tx) => {
    const row = await byKey(tx, key, true);
    const { quote } = row;
    const status = input.answer === "approve" ? ("approved" as const) : ("changes_requested" as const);
    if (quote.status === status || quote.status === "converted") return openQuote(key, tx);
    if (quote.status === "approved") throw invalid("This quote is already approved. Call us to change it.");
    if (quote.validUntil < cairoDate()) throw invalid("This quote is not valid any more. Ask TripIt for a new one.");
    await tx.update(requests).set({ quote: { ...quote, status, schoolNote: input.answer === "changes" ? input.note : null }, version: sql`${requests.version} + 1` }).where(eq(requests.id, row.id));
    await line(tx, row.details.contact.name, row, input.answer === "approve" ? { action: `Quote version ${quote.version} approved` } : { action: "Asked for changes", reason: input.note });
    return openQuote(key, tx);
  });
}

export const countNew = async () => (await db().select({ count: sql<number>`count(*)::int` }).from(requests).where(inArray(requests.stage, ["new"])))[0].count;
