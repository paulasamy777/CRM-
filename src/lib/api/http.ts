import { toQuery, type ListParams } from "./list";
import { bookingOptionsSchema, bookingPageSchema, type BookingPatch, type BulkStatusInput } from "./schemas/booking";
import { bulkResultSchema } from "./schemas/bulk";
import { nothing } from "./schemas/common";
import { navCountsSchema, preferencesSchema, staffSessionSchema, type Preferences } from "./schemas/session";
import { exportSchema, type ExportInput } from "./schemas/export";
import { overviewSchema, tasksSchema, type TaskScope } from "./schemas/overview";
import { reminderPreviewSchema, type ReminderInput } from "./schemas/reminder";
import { savedViewSchema, savedViewsSchema, type SavedViewInput } from "./schemas/saved-view";
import { searchSchema } from "./schemas/search";
import { request } from "./request";

/** The staff API (SRS 7.4). One entry per resource. The mock implements the same shape. */
export const httpApi = {
  session: {
    signIn: (input: { email: string; password: string }) => request("/auth/login", { method: "POST", body: input, schema: nothing }),
    signOut: () => request("/auth/sign-out", { method: "POST", schema: nothing }),
    me: (signal?: AbortSignal) => request("/me", { schema: staffSessionSchema, signal }),
    savePreferences: (input: Partial<Preferences>) =>
      request("/me/preferences", { method: "PATCH", body: input, schema: preferencesSchema }),
    navCounts: (signal?: AbortSignal) => request("/nav-counts", { schema: navCountsSchema, signal }),
  },
  overview: {
    /** Tasks never follow the date filter, so waiting work is never hidden (design 8.2). */
    tasks: (scope: TaskScope, signal?: AbortSignal) => request(`/tasks?${new URLSearchParams({ scope })}`, { schema: tasksSchema, signal }),
    completeTask: (id: string) => request(`/tasks/${id}/complete`, { method: "POST", schema: nothing }),
    get: (dates: Pick<ListParams, "from" | "to">, signal?: AbortSignal) => request(`/overview${toQuery(dates)}`, { schema: overviewSchema, signal }),
  },
  reminders: {
    preview: (input: ReminderInput, signal?: AbortSignal) => request("/reminders/preview", { method: "POST", body: input, schema: reminderPreviewSchema, signal }),
    send: (input: ReminderInput, idempotencyKey: string) => request("/reminders", { method: "POST", body: input, idempotencyKey, schema: bulkResultSchema }),
  },
  savedViews: {
    list: (table: string, signal?: AbortSignal) => request(`/saved-views?${new URLSearchParams({ table })}`, { schema: savedViewsSchema, signal }),
    create: (input: SavedViewInput) => request("/saved-views", { method: "POST", body: input, schema: savedViewSchema }),
    update: (id: string, input: Partial<Pick<SavedViewInput, "query" | "layout">>) =>
      request(`/saved-views/${id}`, { method: "PATCH", body: input, schema: savedViewSchema }),
    remove: (id: string) => request(`/saved-views/${id}`, { method: "DELETE", schema: nothing }),
  },
  exports: {
    create: ({ kind, format, params, columns, target }: ExportInput) =>
      target
        ? request(`/exports/${kind}`, { method: "POST", body: { format, params, columns, target }, schema: exportSchema })
        : request(`/exports/${kind}${toQuery({ ...params, page: undefined, pageSize: undefined, filters: { ...params.filters, format: [format], columns: columns ?? [] } })}`, { schema: exportSchema }),
  },
  bookings: {
    list: (params: ListParams, signal?: AbortSignal) => request(`/bookings${toQuery(params)}`, { schema: bookingPageSchema, signal }),
    update: (id: string, input: BookingPatch) => request(`/bookings/${id}`, { method: "PATCH", body: input, schema: nothing }),
    bulkStatus: (input: BulkStatusInput) => request("/bookings/bulk", { method: "POST", body: { action: "status", ...input }, schema: bulkResultSchema }),
    options: (signal?: AbortSignal) => request("/bookings/options", { schema: bookingOptionsSchema, signal }),
  },
  search: (q: string, signal?: AbortSignal) => request(`/search?${new URLSearchParams({ q })}`, { schema: searchSchema, signal }),
};

export type AdminApi = typeof httpApi;
