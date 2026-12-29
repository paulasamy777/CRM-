import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import type { Adjustments, AgencyTerms, Estimates, EstimateRule, EstimateRuleInput, Settings, SettingsPatch, Template } from "@/lib/api/schemas/settings";
import { defaultSettings, defaultTemplates } from "@/lib/defaults";
import { formatEgp } from "@/lib/money";
import { templateProblem } from "@/lib/template";
import { addAudit } from "./audit";
import { db, type Executor } from "./db";
import { conflict, invalid, notFound } from "./errors";
import { filesById, PDF, privateUrl, readForm, saveUpload } from "./files";
import { newId } from "./ids";
import { refreshWebsite } from "./jobs";
import { TEMPLATES } from "./messages";
import { estimateRules, singletons, templates, type StoredTerms } from "./schema";
import type { Staff } from "./session";
import { readSingleton, saveSingleton } from "./singletons";
import { agencyTerms } from "./trips";

const ESTIMATES = { id: "estimate-rules", label: "Estimate rules" };
const SECTIONS: Record<keyof SettingsPatch, { id: string; label: string }> = {
  requestEmails: { id: "general", label: "New requests go to" },
  payments: { id: "payments", label: "Payments" },
  reminders: { id: "messages", label: "Automatic reminders" },
  retentionDays: { id: "documents", label: "Days that ID photos are kept" },
  planExtras: { id: "estimate-rules", label: "Extras of Plan a Trip" },
};

const days = (list: number[]) => (list.length ? `${list.join(", ")} days before` : "None");
/** What the audit log says about each part. */
const WORDS: { [K in keyof SettingsPatch]-?: (value: Settings[K]) => string } = {
  requestEmails: (value) => value.join(", "),
  payments: ({ methods, holdHours }) => `${[methods.card && "card", methods.instapay && "InstaPay", methods.cash && "cash"].filter(Boolean).join(", ")}; held ${holdHours.card} h for card, ${holdHours.cash} h for cash`,
  reminders: ({ installmentDays, installmentOverdue, documentDays }) => `Installments: ${days(installmentDays)}${installmentOverdue ? " and once overdue" : ""}; IDs: ${days(documentDays)}`,
  retentionDays: String,
  planExtras: (value) => value.map(({ name, price }) => `${name} ${formatEgp(price)}`).join(", ") || "None",
};

export async function getSettings(tx: Executor = db()): Promise<Settings> {
  const { version, data } = (await readSingleton<Omit<Settings, "version">>(tx, "settings"))!;
  // A setting that is newer than the saved ones starts with its default.
  return { ...defaultSettings(), ...data, version };
}

export function saveSettings(staff: Staff, { version, ...patch }: SettingsPatch & { version: number }): Promise<Settings> {
  if (patch.payments && !Object.values(patch.payments.methods).some(Boolean)) throw invalid("Keep at least one way to pay on.");
  const names = patch.planExtras?.map((extra) => extra.name.toLowerCase());
  if (names && new Set(names).size !== names.length) throw invalid("Two extras have the same name.");
  if (patch.requestEmails && !patch.requestEmails.length) throw invalid("Someone has to get new requests.");
  return db().transaction(async (tx) => {
    const { version: _version, ...before } = await getSettings(tx);
    await saveSingleton(tx, "settings", version, { ...before, ...patch });
    for (const key of Object.keys(patch) as (keyof SettingsPatch)[]) {
      const say = WORDS[key] as (value: unknown) => string;
      await addAudit(tx, staff, { area: "settings", record: SECTIONS[key], action: "Changed", before: say(before[key]), after: say(patch[key]) });
    }
    if (patch.planExtras) await refreshWebsite(tx, ["site"]);
    return getSettings(tx);
  });
}

/** The PDF behind every permission slip (DSH-87). */
export async function getAgencyTerms(tx: Executor = db()): Promise<AgencyTerms> {
  const stored = await agencyTerms(tx);
  const file = stored && (await filesById(tx, [stored.fileId])).get(stored.fileId);
  return { terms: stored && { version: stored.version, updatedAt: stored.updatedAt, fileName: stored.fileName }, url: file ? privateUrl(file) : null };
}

/** A new file is a new version. Slips that are already signed keep the version they were signed with. */
export async function uploadAgencyTerms(staff: Staff, request: Request): Promise<AgencyTerms> {
  const form = await readForm(request);
  return db().transaction(async (tx) => {
    // Two uploads at the same moment become two versions.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('agency-terms'))`);
    const last = await agencyTerms(tx);
    const file = await saveUpload(tx, form.get("file"), PDF, false);
    const data: StoredTerms = { version: String(Number(last?.version ?? 0) + 1), updatedAt: new Date().toISOString(), fileName: file.name, fileId: file.id };
    await tx.insert(singletons).values({ key: "agency-terms", data }).onConflictDoUpdate({ target: singletons.key, set: { data, version: sql`${singletons.version} + 1` } });
    await addAudit(tx, staff, { area: "settings", record: { id: "documents", label: "TripIt terms" }, action: "New version", before: last && `Version ${last.version}`, after: `Version ${data.version}` });
    return getAgencyTerms(tx);
  });
}

export async function listTemplates(tx: Executor = db()): Promise<Template[]> {
  const stored = new Map((await tx.select().from(templates)).map((row) => [row.id, row]));
  return defaultTemplates().map((template) => ({ ...template, ...stored.get(template.id) }));
}

export function saveTemplate(staff: Staff, id: string, { version, subject, body }: { version: number; subject: string | null; body: string }): Promise<Template> {
  const template = TEMPLATES.get(id);
  if (!template) throw notFound("this message");
  const problem = templateProblem(body, template.fields) ?? templateProblem(subject ?? "", template.fields);
  if (problem) throw invalid(`${problem}.`);
  if (!body.trim()) throw invalid("Write the message.");
  if (template.channel === "email" && !subject?.trim()) throw invalid("Write the subject.");
  return db().transaction(async (tx) => {
    const [before] = await tx.select().from(templates).where(eq(templates.id, id)).for("update");
    if (before.version !== version) throw conflict();
    const next = { subject: template.channel === "email" ? subject : null, body, version: version + 1 };
    await tx.update(templates).set(next).where(eq(templates.id, id));
    await addAudit(tx, staff, { area: "settings", record: { id: "messages", label: "Messages" }, action: template.name, before: before.body, after: body });
    return { ...template, ...next };
  });
}

type RuleRow = typeof estimateRules.$inferSelect;
const toRule = ({ position: _position, ...rule }: RuleRow): EstimateRule => rule;

export async function getEstimates(tx: Executor = db()): Promise<Estimates> {
  const rules = await tx.select().from(estimateRules).orderBy(asc(estimateRules.position));
  const { version, data } = (await readSingleton<Adjustments>(tx, "estimate-adjustments"))!;
  return { version, rules: rules.map(toRule), adjustments: data };
}

function checkRule(input: EstimateRuleInput) {
  if (!input.destination.trim() || input.days < 1 || input.price <= 0) throw invalid("Fill in the destination, length and price.");
  if (input.minSize !== null && input.maxSize !== null && input.minSize > input.maxSize) throw invalid("The smallest group is bigger than the largest.");
}

export function createRule(staff: Staff, input: EstimateRuleInput): Promise<EstimateRule> {
  checkRule(input);
  return db().transaction(async (tx) => {
    const [rule] = await tx.insert(estimateRules).values({ ...input, id: newId("rul") }).returning();
    await addAudit(tx, staff, { area: "settings", record: ESTIMATES, action: "Rule added", after: `${rule.destination}, ${formatEgp(rule.price)}` });
    await refreshWebsite(tx, ["site"]);
    return toRule(rule);
  });
}

export function saveRule(staff: Staff, id: string, { version, ...patch }: Partial<EstimateRuleInput> & { version: number; status?: EstimateRule["status"] }): Promise<EstimateRule> {
  return db().transaction(async (tx) => {
    const [before] = await tx.select().from(estimateRules).where(eq(estimateRules.id, id)).for("update");
    if (!before) throw notFound("this rule");
    if (before.version !== version) throw conflict();
    checkRule({ ...before, ...patch });
    const [after] = await tx.update(estimateRules).set({ ...patch, version: version + 1 }).where(and(eq(estimateRules.id, id))).returning();
    const status = (rule: RuleRow) => (rule.status === "active" ? "In use" : "Paused");
    const scope = (rule: RuleRow) => `${rule.destination}, ${rule.days === 1 ? "1 day" : `${rule.days} days`}, ${rule.minSize === null && rule.maxSize === null ? "any size" : `${rule.minSize ?? 1} to ${rule.maxSize ?? "any number of"} students`}`;
    if (after.price !== before.price) await addAudit(tx, staff, { area: "settings", record: ESTIMATES, action: `${after.destination}, base price`, before: formatEgp(before.price), after: formatEgp(after.price) });
    if (after.status !== before.status) await addAudit(tx, staff, { area: "settings", record: ESTIMATES, action: after.destination, before: status(before), after: status(after) });
    if (scope(after) !== scope(before)) await addAudit(tx, staff, { area: "settings", record: ESTIMATES, action: "Rule changed", before: scope(before), after: scope(after) });
    await refreshWebsite(tx, ["site"]);
    return toRule(after);
  });
}

export function saveAdjustments(staff: Staff, { version, ...next }: Adjustments & { version: number }): Promise<Estimates> {
  return db().transaction(async (tx) => {
    const { adjustments: before } = await getEstimates(tx);
    await saveSingleton(tx, "estimate-adjustments", version, next);
    const say = ({ under30, over80, peak, peakMonths, range }: Adjustments) => `Under 30: ${under30}%, over 80: ${over80}%, peak: ${peak}% (months ${peakMonths.join(", ") || "none"}), range: ${range}%`;
    await addAudit(tx, staff, { area: "settings", record: ESTIMATES, action: "Adjustments", before: say(before), after: say(next) });
    await refreshWebsite(tx, ["site"]);
    return getEstimates(tx);
  });
}
