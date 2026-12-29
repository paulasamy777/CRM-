import { z } from "zod";
import { toQuery, type ListParams } from "./list";
import { bookingDetailSchema, bookingOptionsSchema, bookingPageSchema, type BookingEdit, type BookingPatch, type BulkStatusInput, type PaymentInput } from "./schemas/booking";
import { bulkResultSchema } from "./schemas/bulk";
import { documentDetailSchema, documentPageSchema, type Side } from "./schemas/document";
import { nothing } from "./schemas/common";
import { navCountsSchema, preferencesSchema, staffSessionSchema, type Preferences } from "./schemas/session";
import { exportSchema, type ExportInput } from "./schemas/export";
import { overviewSchema, tasksSchema, type TaskScope } from "./schemas/overview";
import { cancellationDetailSchema, cancellationPageSchema, installmentPageSchema, issuePageSchema, paymentCountsSchema, receiptPageSchema, type RefundInput } from "./schemas/payment";
import { reminderPreviewSchema, type ReminderInput } from "./schemas/reminder";
import { requestDetailSchema, requestOptionsSchema, requestPageSchema, type ConvertInput, type LeadInput, type QuoteInput, type RequestStage } from "./schemas/request";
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
  requests: {
    list: (params: ListParams, signal?: AbortSignal) => request(`/requests${toQuery(params)}`, { schema: requestPageSchema, signal }),
    options: (signal?: AbortSignal) => request("/requests/options", { schema: requestOptionsSchema, signal }),
    /** The new request with the closest reply deadline (DSH-31). */
    next: () => request("/requests/next", { schema: z.object({ id: z.string().nullable() }) }),
    get: (id: string, signal?: AbortSignal) => request(`/requests/${id}`, { schema: requestDetailSchema, signal }),
    create: (input: LeadInput) => request("/requests", { method: "POST", body: input, schema: z.object({ id: z.string() }) }),
    setStage: (id: string, input: { version: number; stage: RequestStage; reason?: string }) => request(`/requests/${id}/stage`, { method: "POST", body: input, schema: requestDetailSchema }),
    assign: (id: string, input: { version: number; ownerId: string | null }) => request(`/requests/${id}/owner`, { method: "PUT", body: input, schema: requestDetailSchema }),
    saveQuote: (id: string, input: { version: number; quote: QuoteInput }) => request(`/requests/${id}/quote`, { method: "PUT", body: input, schema: requestDetailSchema }),
    sendQuote: (id: string, input: { version: number; quote: QuoteInput }) => request(`/requests/${id}/quote/send`, { method: "POST", body: input, schema: requestDetailSchema }),
    convert: (id: string, input: ConvertInput) => request(`/requests/${id}/convert`, { method: "POST", body: input, schema: z.object({ tripId: z.string() }) }),
  },
  bookings: {
    list: (params: ListParams, signal?: AbortSignal) => request(`/bookings${toQuery(params)}`, { schema: bookingPageSchema, signal }),
    update: (id: string, input: BookingPatch) => request(`/bookings/${id}`, { method: "PATCH", body: input, schema: nothing }),
    get: (id: string, signal?: AbortSignal) => request(`/bookings/${id}`, { schema: bookingDetailSchema, signal }),
    edit: (id: string, input: BookingEdit) => request(`/bookings/${id}`, { method: "PATCH", body: input, schema: bookingDetailSchema }),
    addNote: (id: string, text: string) => request(`/bookings/${id}/notes`, { method: "POST", body: { text }, schema: bookingDetailSchema }),
    extendHold: (id: string, input: { version: number; hours: number; reason: string }) => request(`/bookings/${id}/hold`, { method: "POST", body: input, schema: bookingDetailSchema }),
    bulkStatus: (input: BulkStatusInput) => request("/bookings/bulk", { method: "POST", body: { action: "status", ...input }, schema: bulkResultSchema }),
    options: (signal?: AbortSignal) => request("/bookings/options", { schema: bookingOptionsSchema, signal }),
  },
  documents: {
    list: (params: ListParams, signal?: AbortSignal) => request(`/documents${toQuery(params)}`, { schema: documentPageSchema, signal }),
    /** Every waiting upload, oldest first, for the one-by-one review. */
    queue: (signal?: AbortSignal) => request("/documents/queue", { schema: z.object({ ids: z.array(z.string()) }), signal }),
    get: (id: string, signal?: AbortSignal) => request(`/documents/${id}`, { schema: documentDetailSchema, signal }),
    approve: (id: string, input: { version: number }) => request(`/documents/${id}/approve`, { method: "POST", body: input, schema: documentDetailSchema }),
    /** The family gets the reason on WhatsApp and retakes only these sides (DSH-63, WEB-93). */
    reject: (id: string, input: { version: number; reason: string; sides: Side[] }) => request(`/documents/${id}/reject`, { method: "POST", body: input, schema: documentDetailSchema }),
    bulkApprove: (ids: string[]) => request("/documents/bulk", { method: "POST", body: { action: "approve", ids }, schema: bulkResultSchema }),
  },
  payments: {
    list: (params: ListParams, signal?: AbortSignal) => request(`/installments${toQuery(params)}`, { schema: installmentPageSchema, signal }),
    counts: (signal?: AbortSignal) => request("/payments/counts", { schema: paymentCountsSchema, signal }),
    receipts: (params: ListParams, signal?: AbortSignal) => request(`/receipts${toQuery(params)}`, { schema: receiptPageSchema, signal }),
    /** Records the InstaPay payment for the expected amount. */
    acceptReceipt: (id: string, idempotencyKey: string) => request(`/receipts/${id}/accept`, { method: "POST", idempotencyKey, schema: nothing }),
    rejectReceipt: (id: string, reason: string) => request(`/receipts/${id}/reject`, { method: "POST", body: { reason }, schema: nothing }),
    issues: (params: ListParams, signal?: AbortSignal) => request(`/payment-issues${toQuery(params)}`, { schema: issuePageSchema, signal }),
    resolveIssue: (id: string, reason: string) => request(`/payment-issues/${id}/resolve`, { method: "POST", body: { reason }, schema: nothing }),
    /** Always for the next unpaid installment, because they are paid in order (PAY-04). */
    record: (bookingId: string, input: PaymentInput, idempotencyKey: string) => request(`/bookings/${bookingId}/payments`, { method: "POST", body: input, idempotencyKey, schema: bookingDetailSchema }),
    waiveLateFee: (bookingId: string, installmentId: string, input: { reason: string }, idempotencyKey: string) =>
      request(`/bookings/${bookingId}/installments/${installmentId}/waive`, { method: "POST", body: input, idempotencyKey, schema: bookingDetailSchema }),
  },
  cancellations: {
    list: (params: ListParams, signal?: AbortSignal) => request(`/cancellations${toQuery(params)}`, { schema: cancellationPageSchema, signal }),
    get: (id: string, signal?: AbortSignal) => request(`/cancellations/${id}`, { schema: cancellationDetailSchema, signal }),
    /** Staff open a request for a family that called. Nothing is cancelled until the refund is decided. */
    open: (bookingId: string, reason: string) => request("/cancellations", { method: "POST", body: { bookingId, reason }, schema: z.object({ id: z.string() }) }),
    decline: (id: string, input: { version: number; reason: string }) => request(`/cancellations/${id}/decline`, { method: "POST", body: input, schema: cancellationDetailSchema }),
    refund: (input: RefundInput, idempotencyKey: string) => request("/refunds", { method: "POST", body: input, idempotencyKey, schema: cancellationDetailSchema }),
  },
  search: (q: string, signal?: AbortSignal) => request(`/search?${new URLSearchParams({ q })}`, { schema: searchSchema, signal }),
};

export type AdminApi = typeof httpApi;
