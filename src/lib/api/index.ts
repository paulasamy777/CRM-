import { IS_MIXED, USE_MOCK } from "../env";
import { httpApi, type AdminApi } from "./http";
import { mockApi } from "./mock";

/** What the backend has so far. Move an area here when its endpoints are done (see "Going live" in the contract). */
const mixedApi: AdminApi = {
  ...mockApi,
  // The counts come from requests and documents, which are still mock data.
  session: { ...httpApi.session, navCounts: mockApi.session.navCounts },
  trips: httpApi.trips,
  requests: httpApi.requests,
  bookings: httpApi.bookings,
  documents: httpApi.documents,
  payments: httpApi.payments,
  logistics: httpApi.logistics,
  cancellations: httpApi.cancellations,
  directory: httpApi.directory,
  content: httpApi.content,
  settings: httpApi.settings,
  team: httpApi.team,
  roles: httpApi.roles,
  audit: httpApi.audit,
};

/** The only way the app reads or writes data. Screens cannot tell which adapter is running. */
export const api: AdminApi = USE_MOCK ? mockApi : IS_MIXED ? mixedApi : httpApi;

export { ApiError, getErrorMessage, isApiError } from "./errors";
export { PAGE_SIZE, type BulkTarget, type ListParams, type Page } from "./list";
