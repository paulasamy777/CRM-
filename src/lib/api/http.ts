import { z } from "zod";
import { toQuery, type ListParams } from "./list";
import { bookingDetailSchema, bookingOptionsSchema, bookingPageSchema, type BookingEdit, type BookingPatch, type BulkStatusInput, type PaymentInput } from "./schemas/booking";
import { bulkResultSchema } from "./schemas/bulk";
import { auditPageSchema, memberSchema, roleSchema, teamSchema, type MemberInput, type RoleInput } from "./schemas/admin";
import { contentSchema, type ContentPatch } from "./schemas/content";
import { agencyTermsSchema, estimateRuleSchema, estimatesSchema, settingsSchema, templateSchema, type Adjustments, type EstimateRule, type EstimateRuleInput, type SettingsPatch } from "./schemas/settings";
import { familyDetailSchema, familyPageSchema, schoolDetailSchema, schoolPageSchema, type SchoolInput } from "./schemas/directory";
import { documentDetailSchema, documentPageSchema, type Side } from "./schemas/document";
import { boardSchema, type BoardKind } from "./schemas/logistics";
import { nothing } from "./schemas/common";
import { navCountsSchema, preferencesSchema, staffSessionSchema, type Preferences } from "./schemas/session";
import { exportSchema, type ExportInput } from "./schemas/export";
import { overviewSchema, tasksSchema, type TaskScope } from "./schemas/overview";
import { cancellationDetailSchema, cancellationPageSchema, installmentPageSchema, issuePageSchema, paymentCountsSchema, receiptPageSchema, type RefundInput } from "./schemas/payment";
import { reminderPreviewSchema, type ReminderInput } from "./schemas/reminder";
import { reportSchema, type ReportKind } from "./schemas/report";
import { requestDetailSchema, requestOptionsSchema, requestPageSchema, type ConvertInput, type LeadInput, type QuoteInput, type RequestStage } from "./schemas/request";
import { savedViewSchema, savedViewsSchema, type SavedViewInput } from "./schemas/saved-view";
import { searchSchema } from "./schemas/search";
import { photoSchema, tripDetailSchema, tripOptionsSchema, tripPageSchema, tripPairsSchema, type TripAction, type TripPatch, type TripSection } from "./schemas/trip";
import { albumPhotoSchema, arrivalSchema, fieldTripSchema, rosterSchema, scanResultSchema, type ArrivalInput, type Scan } from "./schemas/field";
import { request, requestFile } from "./request";

function toForm(file: File, fields: Record<string, string> = {}): FormData {
  const form = new FormData();
  form.set("file", file);
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

/** The staff API (SRS 7.4). One entry per resource. The mock implements the same shape. */
export const httpApi = {
  session: {
    signIn: (input: { email: string; password: string }) => request("/auth/login", { method: "POST", body: input, schema: nothing }),
    /** Sends a link. The answer is the same for an address nobody has. */
    forgotPassword: (email: string) => request("/auth/forgot-password", { method: "POST", body: { email }, schema: nothing }),
    /** From the link in an email. It works once. */
    setPassword: (input: { token: string; password: string }) => request("/auth/set-password", { method: "POST", body: input, schema: nothing }),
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
  reports: {
    get: (kind: ReportKind, dates: Pick<ListParams, "from" | "to">, signal?: AbortSignal) => request(`/reports/${kind}${toQuery(dates)}`, { schema: reportSchema, signal }),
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
  trips: {
    list: (params: ListParams, signal?: AbortSignal) => request(`/trips${toQuery(params)}`, { schema: tripPageSchema, signal }),
    options: (signal?: AbortSignal) => request("/trips/options", { schema: tripOptionsSchema, signal }),
    create: (input: { name: string; destination: string; startDate: string; endDate: string }) => request("/trips", { method: "POST", body: input, schema: z.object({ id: z.string() }) }),
    get: (id: string, signal?: AbortSignal) => request(`/trips/${id}`, { schema: tripDetailSchema, signal }),
    /** Each section saves on its own, with only the fields that changed. */
    save: <S extends TripSection>(id: string, section: S, input: { version: number; values: TripPatch[S] }) =>
      request(`/trips/${id}/${section}`, { method: "PATCH", body: { version: input.version, ...input.values }, schema: tripDetailSchema }),
    setStatus: (id: string, input: { version: number; action: Exclude<TripAction, "edit"> }) => request(`/trips/${id}/${input.action}`, { method: "POST", body: { version: input.version }, schema: tripDetailSchema }),
    /** Stores the file. Saving the section puts it on the trip. */
    uploadPhoto: (id: string, file: File) => request(`/trips/${id}/photos`, { method: "POST", body: toForm(file), schema: photoSchema }),
    /** New terms are a new version. Slips that are already signed keep the old one. */
    uploadTerms: (id: string, input: { version: number; file: File }) => request(`/trips/${id}/school-terms`, { method: "POST", body: toForm(input.file, { version: String(input.version) }), schema: tripDetailSchema }),
    termsUrl: (id: string, kind: "agency" | "school") => request(`/trips/${id}/terms/${kind}`, { schema: z.object({ url: z.string() }) }),
    pairs: (id: string, signal?: AbortSignal) => request(`/trips/${id}/pairs`, { schema: tripPairsSchema, signal }),
  },
  logistics: {
    board: (kind: BoardKind, tripId: string, signal?: AbortSignal) => request(`/trips/${tripId}/${kind}`, { schema: boardSchema, signal }),
    addUnits: (kind: BoardKind, tripId: string, input: { names: string[]; capacity: number }) => request(`/trips/${tripId}/${kind}`, { method: "POST", body: input, schema: boardSchema }),
    updateUnit: (kind: BoardKind, tripId: string, unitId: string, input: { name: string; capacity: number }) => request(`/trips/${tripId}/${kind}/${unitId}`, { method: "PATCH", body: input, schema: boardSchema }),
    /** Everyone in it goes back to the list of people without a place. */
    removeUnit: (kind: BoardKind, tripId: string, unitId: string) => request(`/trips/${tripId}/${kind}/${unitId}`, { method: "DELETE", schema: boardSchema }),
    /** Refused when it breaks the capacity. The server picks bus seats unless one is named. */
    move: (kind: BoardKind, tripId: string, input: { bookingIds: string[]; unitId: string | null; seat?: number }) => request(`/trips/${tripId}/${kind}/assignments`, { method: "PUT", body: input, schema: boardSchema }),
  },
  /** The app of the trip day. It keeps the answers on the phone (SRS 6.4). */
  field: {
    trips: (signal?: AbortSignal) => request("/field/trips", { schema: z.array(fieldTripSchema), signal }),
    roster: (tripId: string, signal?: AbortSignal) => request(`/field/trips/${tripId}/roster`, { schema: rosterSchema, signal }),
    sendScans: (tripId: string, scans: Scan[]) => request(`/field/trips/${tripId}/scans`, { method: "POST", body: { scans }, schema: scanResultSchema }),
    sheet: (tripId: string, signal?: AbortSignal) => requestFile(`/field/trips/${tripId}/sheet`, signal),
    arrivals: (tripId: string, signal?: AbortSignal) => request(`/field/trips/${tripId}/arrivals`, { schema: z.array(arrivalSchema), signal }),
    sendArrival: (tripId: string, input: ArrivalInput) => request(`/field/trips/${tripId}/arrivals`, { method: "POST", body: input, schema: z.array(arrivalSchema) }),
    album: (tripId: string, signal?: AbortSignal) => request(`/field/trips/${tripId}/album`, { schema: z.array(albumPhotoSchema), signal }),
    /** `blurred` is a very small copy for families who may not see this photo (OFF-05). */
    addPhoto: (tripId: string, { id, file, blurred, bookingIds }: { id: string; file: File; blurred: File; bookingIds: string[] }) => {
      const form = toForm(file, { id });
      form.set("blurred", blurred);
      for (const bookingId of bookingIds) form.append("bookingIds", bookingId);
      return request(`/field/trips/${tripId}/album`, { method: "POST", body: form, schema: z.array(albumPhotoSchema) });
    },
    tagPhoto: (tripId: string, photoId: string, bookingIds: string[]) => request(`/field/trips/${tripId}/album/${photoId}`, { method: "PATCH", body: { bookingIds }, schema: z.array(albumPhotoSchema) }),
    removePhoto: (tripId: string, photoId: string) => request(`/field/trips/${tripId}/album/${photoId}`, { method: "DELETE", schema: z.array(albumPhotoSchema) }),
  },
  directory: {
    schools: (params: ListParams, signal?: AbortSignal) => request(`/schools${toQuery(params)}`, { schema: schoolPageSchema, signal }),
    school: (id: string, signal?: AbortSignal) => request(`/schools/${id}`, { schema: schoolDetailSchema, signal }),
    createSchool: (input: SchoolInput) => request("/schools", { method: "POST", body: input, schema: z.object({ id: z.string() }) }),
    saveSchool: (id: string, input: Partial<SchoolInput> & { version: number }) => request(`/schools/${id}`, { method: "PATCH", body: input, schema: schoolDetailSchema }),
    /** Finds a phone written as 01… and as +20…. */
    families: (params: ListParams, signal?: AbortSignal) => request(`/families${toQuery(params)}`, { schema: familyPageSchema, signal }),
    family: (id: string, signal?: AbortSignal) => request(`/families/${id}`, { schema: familyDetailSchema, signal }),
    saveFamily: (id: string, input: { version: number; name: string; phone: string; reason: string }) => request(`/families/${id}`, { method: "PATCH", body: input, schema: familyDetailSchema }),
  },
  settings: {
    get: (signal?: AbortSignal) => request("/settings", { schema: settingsSchema, signal }),
    save: (input: SettingsPatch & { version: number }) => request("/settings", { method: "PATCH", body: input, schema: settingsSchema }),
    /** The TripIt terms on every permission slip. A new file is a new version. */
    terms: (signal?: AbortSignal) => request("/settings/terms", { schema: agencyTermsSchema, signal }),
    uploadTerms: (file: File) => request("/settings/terms", { method: "POST", body: toForm(file), schema: agencyTermsSchema }),
    templates: (signal?: AbortSignal) => request("/settings/templates", { schema: z.array(templateSchema), signal }),
    /** Refused when the text uses a field this message does not have. */
    saveTemplate: (id: string, input: { version: number; subject: string | null; body: string }) => request(`/settings/templates/${id}`, { method: "PATCH", body: input, schema: templateSchema }),
    estimates: (signal?: AbortSignal) => request("/settings/estimate-rules", { schema: estimatesSchema, signal }),
    createRule: (input: EstimateRuleInput) => request("/settings/estimate-rules", { method: "POST", body: input, schema: estimateRuleSchema }),
    saveRule: (id: string, input: Partial<EstimateRuleInput> & { version: number; status?: EstimateRule["status"] }) => request(`/settings/estimate-rules/${id}`, { method: "PATCH", body: input, schema: estimateRuleSchema }),
    saveAdjustments: (input: Adjustments & { version: number }) => request("/settings/estimate-adjustments", { method: "PUT", body: input, schema: estimatesSchema }),
  },
  team: {
    get: (signal?: AbortSignal) => request("/team", { schema: teamSchema, signal }),
    /** Sends an email with a link to set a password. */
    invite: (input: MemberInput & { email: string }) => request("/team", { method: "POST", body: input, schema: memberSchema }),
    save: (id: string, input: MemberInput & { version: number }) => request(`/team/${id}`, { method: "PATCH", body: input, schema: memberSchema }),
    /** Refused for yourself and for the last Admin. Turning access off also ends their sessions. */
    setActive: (id: string, input: { version: number; active: boolean }) => request(`/team/${id}/access`, { method: "PUT", body: input, schema: memberSchema }),
    resendInvite: (id: string) => request(`/team/${id}/invite`, { method: "POST", schema: nothing }),
  },
  roles: {
    list: (signal?: AbortSignal) => request("/roles", { schema: z.array(roleSchema), signal }),
    create: (input: RoleInput) => request("/roles", { method: "POST", body: input, schema: roleSchema }),
    save: (id: string, input: RoleInput & { version: number }) => request(`/roles/${id}`, { method: "PATCH", body: input, schema: roleSchema }),
    remove: (id: string) => request(`/roles/${id}`, { method: "DELETE", schema: nothing }),
  },
  audit: {
    list: (params: ListParams, signal?: AbortSignal) => request(`/audit${toQuery(params)}`, { schema: auditPageSchema, signal }),
    people: (signal?: AbortSignal) => request("/audit/people", { schema: z.array(z.string()), signal }),
  },
  content: {
    get: (signal?: AbortSignal) => request("/content", { schema: contentSchema, signal }),
    /** Each section is saved whole, so an order change is one call. */
    save: (input: ContentPatch & { version: number }) => request("/content", { method: "PATCH", body: input, schema: contentSchema }),
    uploadPhoto: (file: File) => request("/content/photos", { method: "POST", body: toForm(file), schema: photoSchema }),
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
