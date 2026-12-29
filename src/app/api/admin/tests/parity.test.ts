import { beforeAll, describe, expect, it, vi } from "vitest";
import { REPORT_KINDS } from "@/lib/api/schemas/report";
import { addDays, cairoDate } from "@/lib/dates";
import { httpApi } from "@/lib/api/http";
import { mockApi } from "@/lib/api/mock";
import { start } from "@/server/start";
import { pool } from "@/server/db";
import { ADMIN, connect, signInAs, url } from "./browser";

type Api = typeof httpApi;
const page = { page: 1, pageSize: 200 };

/**
 * The demo data in the database is the data of the mock, so both have to give the same answer.
 * This is what "the screens keep working" means when an area moves from the mock to the real API.
 */
const reads: Record<string, (api: Api) => Promise<unknown>> = {
  trips: (api) => api.trips.list(page),
  "trips, sorted and searched": (api) => api.trips.list({ ...page, q: "sokhna", sort: "-collected" }),
  "trips, one view": (api) => api.trips.list({ ...page, view: "draft" }),
  "trip options": (api) => api.trips.options(),
  trip: (api) => api.trips.get("trp-fayoum-desert-escape"),
  "draft trip": (api) => api.trips.get("trp-siwa-oasis-weekend"),
  "room pairs": (api) => api.trips.pairs("trp-fayoum-desert-escape"),
  schools: (api) => api.directory.schools(page),
  school: (api) => api.directory.school("sch-riverside"),
  bookings: (api) => api.bookings.list(page),
  "bookings, page 2": (api) => api.bookings.list({ page: 2, pageSize: 40, sort: "-created" }),
  "bookings, filtered": (api) => api.bookings.list({ ...page, q: "0102", view: "overdue", filters: { school: ["sch-riverside"], payment: ["overdue", "paid"], gender: ["female"] }, sort: "due" }),
  "booking options": (api) => api.bookings.options(),
  "a booking": (api) => api.bookings.get("bkg-10452"),
  "a booking that is held": (api) => api.bookings.get("bkg-10462"),
  "a booking that is cancelled": async (api) => api.bookings.get((await api.bookings.list({ ...page, filters: { status: ["cancelled"] } })).rows[0].id),
  installments: (api) => api.payments.list(page),
  "installments, filtered": (api) => api.payments.list({ ...page, view: "paid", q: "ali", filters: { method: ["instapay"] }, sort: "-received" }),
  "payment counts": (api) => api.payments.counts(),
  receipts: (api) => api.payments.receipts(page),
  "payment issues": (api) => api.payments.issues(page),
  cancellations: (api) => api.cancellations.list({ ...page, view: "waiting" }),
  "a cancellation": async (api) => api.cancellations.get((await api.cancellations.list({ ...page, view: "waiting", sort: "name" })).rows[0].id),
  documents: (api) => api.documents.list({ ...page, view: "submitted" }),
  "documents that were rejected": (api) => api.documents.list({ ...page, view: "rejected", sort: "-deadline" }),
  "document queue": (api) => api.documents.queue(),
  rooms: (api) => api.logistics.board("rooms", "trp-fayoum-desert-escape"),
  buses: (api) => api.logistics.board("buses", "trp-fayoum-desert-escape"),
  requests: (api) => api.requests.list(page),
  "requests, filtered": (api) => api.requests.list({ ...page, view: "new", filters: { owner: ["none", "usr-karim"] }, sort: "school" }),
  "request options": (api) => api.requests.options(),
  "next request": (api) => api.requests.next(),
  "a request": (api) => api.requests.get("req-1"),
  "a request with a quote": (api) => api.requests.get("req-9"),
  "sidebar counts": (api) => api.session.navCounts(),
  overview: (api) => api.overview.get({}),
  "overview of some days": (api) => api.overview.get({ from: addDays(cairoDate(), -20), to: addDays(cairoDate(), 20) }),
  ...Object.fromEntries(REPORT_KINDS.map((kind) => [`${kind} report`, (api: Api) => api.reports.get(kind, {})])),
  "revenue of some days": (api) => api.reports.get("revenue", { from: addDays(cairoDate(), -40), to: cairoDate() }),
  search: (api) => api.search("sokhna"),
  "search by phone": (api) => api.search("0102 000 7919"),
  families: (api) => api.directory.families(page),
  "families, searched": (api) => api.directory.families({ ...page, q: "0102", sort: "-outstanding" }),
  family: (api) => api.directory.family("fam-10452"),
  settings: (api) => api.settings.get(),
  templates: (api) => api.settings.templates(),
  estimates: (api) => api.settings.estimates(),
  content: (api) => api.content.get(),
};

/** Links have another address and time stamps another way of writing the same moment. */
function normal(value: unknown, key = ""): unknown {
  // The mock shows samples of what a reader could find. The real API has no reader yet.
  if (key === "checks") return null;
  // The mock also has a made-up task that comes from no data.
  if (key === "needsAttention") return null;
  // The lines come from the audit log, which numbers them itself.
  if (key === "history") return (value as object[]).map((line) => normal({ ...line, id: undefined }));
  if (["privateLink", "siteUrl", "updatedAt", "guardianLink", "link"].includes(key)) return value ? key : value;
  if (typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value)) return new Date(value).toISOString();
  if (Array.isArray(value)) return value.map((item) => normal(item));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined).map(([name, item]) => [name, normal(item, name)]));
  return value;
}

/** Rows and names that are equal in the sort can come in any order. */
const sorted = (value: unknown): unknown => (Array.isArray(value) ? value.map(sorted).toSorted((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sorted(item)])) : value);

describe.skipIf(!url)("the real API answers like the mock", () => {
  connect();
  beforeAll(async () => {
    vi.stubEnv("DEMO_PASSWORD", "a-demo-password");
    await pool().query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public");
    await start();
    await signInAs(ADMIN);
  });

  it.each(Object.entries(reads))("%s", async (_name, read) => {
    const [real, mock] = [normal(await read(httpApi)), normal(await read(mockApi as Api))];
    expect(sorted(real)).toEqual(sorted(mock));
  });
});
