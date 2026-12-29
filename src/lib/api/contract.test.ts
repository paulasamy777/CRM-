// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { httpApi } from "./http";
import { mockApi } from "./mock";
import { REPORT_KINDS } from "./schemas/report";

afterEach(() => vi.unstubAllGlobals());

const page = { page: 1, pageSize: 200 };
type Api = typeof httpApi;

/** Every read in the app. The mock answers it, and the real client has to accept that answer (design 14.2). */
const reads: Record<string, (api: Api) => Promise<unknown>> = {
  me: (api) => api.session.me(),
  tasks: (api) => api.overview.tasks("everyone"),
  overview: (api) => api.overview.get({}),
  requests: (api) => api.requests.list(page),
  "request options": (api) => api.requests.options(),
  bookings: (api) => api.bookings.list(page),
  "booking options": (api) => api.bookings.options(),
  booking: (api) => api.bookings.get("bkg-10452"),
  installments: (api) => api.payments.list(page),
  receipts: (api) => api.payments.receipts(page),
  issues: (api) => api.payments.issues(page),
  cancellations: (api) => api.cancellations.list(page),
  trips: (api) => api.trips.list(page),
  "trip options": (api) => api.trips.options(),
  trip: (api) => api.trips.get("trp-fayoum-desert-escape"),
  schools: (api) => api.directory.schools(page),
  school: (api) => api.directory.school("sch-riverside"),
  families: (api) => api.directory.families(page),
  family: (api) => api.directory.family("fam-10452"),
  settings: (api) => api.settings.get(),
  templates: (api) => api.settings.templates(),
  estimates: (api) => api.settings.estimates(),
  content: (api) => api.content.get(),
  team: (api) => api.team.get(),
  roles: (api) => api.roles.list(),
  audit: (api) => api.audit.list(page),
  ...Object.fromEntries(REPORT_KINDS.map((kind) => [`report ${kind}`, (api: Api) => api.reports.get(kind, {})])),
};

it.each(Object.entries(reads))("%s: the mock keeps the contract, with nothing extra", async (_name, read) => {
  const answer = JSON.parse(JSON.stringify(await read(mockApi as Api)));
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(answer))));
  expect(await read(httpApi)).toEqual(answer);
});
