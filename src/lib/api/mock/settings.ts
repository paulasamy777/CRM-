import { templateProblem } from "../../template";
import type { AdminApi } from "../http";
import { formatEgp } from "../../money";
import type { EstimateRuleInput, SettingsPatch } from "../schemas/settings";
import { addAudit, checkVersion, db, newId } from "./db";
import { AGENCY_TERMS } from "./db/trips";
import { invalid, mustFind, respond } from "./runtime";

const ESTIMATES = { id: "estimate-rules", label: "Estimate rules" };
const SECTION_OF: Record<keyof SettingsPatch, { id: string; label: string }> = {
  requestEmails: { id: "general", label: "New requests go to" },
  payments: { id: "payments", label: "Payments" },
  reminders: { id: "messages", label: "Automatic reminders" },
  retentionDays: { id: "documents", label: "Days that ID photos are kept" },
  planExtras: { id: "estimate-rules", label: "Extras of Plan a Trip" },
};
/** Enough for a mock: "card on, cash off, 24, 48". The server writes better sentences. */
const describe = (value: unknown): string => {
  if (Array.isArray(value)) return value.join(", ") || "None";
  if (value && typeof value === "object") return Object.entries(value).map(([key, item]) => (typeof item === "object" ? describe(item) : `${key} ${typeof item === "boolean" ? (item ? "on" : "off") : item}`)).join(", ");
  return String(value);
};

const write = { write: true };

function checkRule(input: EstimateRuleInput) {
  if (!input.destination.trim() || input.days < 1 || input.price <= 0) throw invalid("Fill in the destination, length and price.");
  if (input.minSize !== null && input.maxSize !== null && input.minSize > input.maxSize) throw invalid("The smallest group is bigger than the largest.");
}

export const settingsMock: AdminApi["settings"] = {
  get: (signal) => respond(() => db().settings, { signal }),
  save: ({ version, ...patch }) =>
    respond(() => {
      const { settings } = db();
      checkVersion(settings, version);
      if (patch.payments && !Object.values(patch.payments.methods).some(Boolean)) throw invalid("Keep at least one way to pay on.");
      if (patch.requestEmails && !patch.requestEmails.length) throw invalid("Someone has to get new requests.");
      for (const key of Object.keys(patch) as (keyof typeof patch)[]) addAudit({ area: "settings", record: { id: SECTION_OF[key].id, label: SECTION_OF[key].label }, action: "Changed", before: describe(settings[key]), after: describe(patch[key]) });
      return (db().settings = { ...settings, ...patch, version: version + 1 });
    }, write),
  terms: (signal) => respond(() => ({ terms: AGENCY_TERMS, url: "/images/mock/receipt.svg" }), { signal }),
  uploadTerms: (file) =>
    respond(() => {
      Object.assign(AGENCY_TERMS, { version: String(Number(AGENCY_TERMS.version) + 1), updatedAt: new Date().toISOString(), fileName: file.name });
      addAudit({ area: "settings", record: { id: "documents", label: "TripIt terms" }, action: "New version", after: `Version ${AGENCY_TERMS.version}` });
      return { terms: AGENCY_TERMS, url: "/images/mock/receipt.svg" };
    }, write),
  templates: (signal) => respond(() => db().templates, { signal }),
  saveTemplate: (id, { version, subject, body }) =>
    respond(() => {
      const template = mustFind(db().templates, id, "this message");
      checkVersion(template, version);
      const problem = templateProblem(body, template.fields) ?? templateProblem(subject ?? "", template.fields);
      if (problem) throw invalid(`${problem}.`);
      if (!body.trim()) throw invalid("Write the message.");
      addAudit({ area: "settings", record: { id: "messages", label: "Messages" }, action: template.name, before: template.body, after: body });
      return Object.assign(template, { subject, body, version: version + 1 });
    }, write),
  estimates: (signal) => respond(() => db().estimates, { signal }),
  createRule: (input) =>
    respond(() => {
      checkRule(input);
      const rule = { ...input, id: newId("rul"), version: 1, status: "active" as const };
      db().estimates.rules.push(rule);
      addAudit({ area: "settings", record: ESTIMATES, action: "Rule added", after: `${rule.destination}, ${formatEgp(rule.price)}` });
      return rule;
    }, write),
  saveRule: (id, { version, ...patch }) =>
    respond(() => {
      const rule = mustFind(db().estimates.rules, id, "this rule");
      checkVersion(rule, version);
      checkRule({ ...rule, ...patch });
      if (patch.price !== undefined && patch.price !== rule.price) addAudit({ area: "settings", record: ESTIMATES, action: `${rule.destination}, base price`, before: formatEgp(rule.price), after: formatEgp(patch.price) });
      if (patch.status && patch.status !== rule.status) addAudit({ area: "settings", record: ESTIMATES, action: rule.destination, before: patch.status === "paused" ? "In use" : "Paused", after: patch.status === "paused" ? "Paused" : "In use" });
      return Object.assign(rule, patch, { version: version + 1 });
    }, write),
  saveAdjustments: ({ version, ...adjustments }) =>
    respond(() => {
      const { estimates } = db();
      checkVersion(estimates, version);
      addAudit({ area: "settings", record: ESTIMATES, action: "Adjustments", before: describe(estimates.adjustments), after: describe(adjustments) });
      Object.assign(estimates, { adjustments, version: version + 1 });
      return estimates;
    }, write),
};

