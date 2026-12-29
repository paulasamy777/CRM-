import { USE_MOCK } from "../env";
import { httpApi, type AdminApi } from "./http";
import { mockApi } from "./mock";

/** The only way the app reads or writes data. Screens cannot tell which adapter is running. */
export const api: AdminApi = USE_MOCK ? mockApi : httpApi;

export { ApiError, getErrorMessage, isApiError } from "./errors";
export { PAGE_SIZE, type BulkTarget, type ListParams, type Page } from "./list";
