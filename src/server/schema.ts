import { sql } from "drizzle-orm";
import { bigserial, boolean, check, customType, date, index, integer, jsonb, pgEnum, pgSequence, pgTable, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { AUDIT_AREAS } from "../lib/api/schemas/admin";
import type { BookingDetail, DocumentStatus, Gender, Installment, PaymentMethod, PermissionStatus } from "../lib/api/schemas/booking";
import type { Coordinator } from "../lib/api/schemas/directory";
import type { Side } from "../lib/api/schemas/document";
import type { BoardKind } from "../lib/api/schemas/logistics";
import type { CancellationDetail, CancellationStatus, PaymentIssue, Receipt } from "../lib/api/schemas/payment";
import type { Quote, RequestDetail, RequestSource, RequestStage } from "../lib/api/schemas/request";
import type { Preferences, TableLayout } from "../lib/api/schemas/session";
import type { EstimateRule, Template } from "../lib/api/schemas/settings";
import type { Discount, LateFeeRule, RefundTier, Terms, Trip } from "../lib/api/schemas/trip";
import type { PermissionKey } from "../lib/auth/permissions";

const moment = (name: string) => timestamp(name, { withTimezone: true });
/** A save sends the version it started from. An old one is refused with a 409. */
const version = () => integer("version").notNull().default(1);

type IdType = BookingDetail["document"]["type"];
/** The address of a photo is worked out when it is read, so it can move without a change here. */
export type StoredPhoto = { id: string; alt: string };
export type StoredTerms = Terms & { fileId: string };
export type StoredDocuments = Pick<Trip["documents"], "required" | "deadline" | "requireGuardian"> & { schoolTerms: StoredTerms | null };

export type RefundPart = { transactionId: string; amount: number; state: "waiting" | "sent" | "done" };

export const bookingStatus = pgEnum("booking_status", ["held", "confirmed", "cancelled", "expired"]);
export const scope = pgEnum("scope", ["all", "assigned", "school", "own"]);
export const staffStatus = pgEnum("staff_status", ["active", "invited", "inactive"]);
export const tripStatus = pgEnum("trip_status", ["draft", "published", "archived"]);

/** Roles are data, not code (SRS 2). */
export const roles = pgTable(
  "roles",
  {
    id: text("id").primaryKey(),
    version: version(),
    name: text("name").notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    scope: scope("scope").notNull(),
    permissions: text("permissions").array().$type<PermissionKey[]>().notNull(),
    locked: text("locked").array().$type<PermissionKey[]>().notNull().default(sql`'{}'`),
    usesCrm: boolean("uses_crm").notNull().default(true),
    position: bigserial("position", { mode: "number" }).notNull(),
  },
  (table) => [uniqueIndex("roles_name_unique").on(sql`lower(${table.name})`)],
);

export const staffUsers = pgTable(
  "staff_users",
  {
    id: text("id").primaryKey(),
    version: version(),
    name: text("name").notNull(),
    /** Always lower case, so one address cannot be there twice. */
    email: text("email").notNull().unique(),
    roleId: text("role_id")
      .notNull()
      .references(() => roles.id),
    status: staffStatus("status").notNull(),
    /** argon2id. null until the person has used the invitation. */
    passwordHash: text("password_hash"),
    preferences: jsonb("preferences").$type<Partial<Preferences>>().notNull().default({}),
    lastSeenAt: moment("last_seen_at"),
  },
  (table) => [check("staff_users_email_lower", sql`${table.email} = lower(${table.email})`)],
);

/** Only hashes are kept, so a copy of the database signs nobody in. */
export const staffSessions = pgTable(
  "staff_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    csrfHash: text("csrf_hash").notNull(),
    staffId: text("staff_id")
      .notNull()
      .references(() => staffUsers.id, { onDelete: "cascade" }),
    expiresAt: moment("expires_at").notNull(),
  },
  (table) => [index("staff_sessions_staff").on(table.staffId)],
);

/** The link in an invitation email. One per person: a new one replaces the old one. */
export const staffInvites = pgTable("staff_invites", {
  staffId: text("staff_id")
    .primaryKey()
    .references(() => staffUsers.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: moment("expires_at").notNull(),
});

/** Tries per key in one time window (ENG-03). */
export const rateBuckets = pgTable("rate_buckets", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetsAt: moment("resets_at").notNull(),
});

/** Uploaded files. The bytes are on disk, under UPLOADS_DIR, or in `file_bytes`. */
export const files = pgTable("files", {
  id: text("id").primaryKey(),
  /** Public photos open for everyone. Private files only open with a signed link (ENG-04). */
  isPublic: boolean("is_public").notNull(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  size: integer("size").notNull(),
  /** A picture that comes with the app instead of an upload. Demo data only. */
  staticUrl: text("static_url"),
  /** For files that are made to be downloaded once, such as an export. */
  expiresAt: moment("expires_at"),
  createdAt: moment("created_at").notNull().defaultNow(),
});

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });
/** Only used with FILES_IN_DATABASE. */
export const fileBytes = pgTable("file_bytes", { id: text("id").primaryKey().references(() => files.id, { onDelete: "cascade" }), bytes: bytea("bytes").notNull() });

export const schools = pgTable(
  "schools",
  {
    id: text("id").primaryKey(),
    version: version(),
    name: text("name").notNull(),
    /** Capitals, without spaces. */
    code: text("code").notNull().unique(),
    coordinators: jsonb("coordinators").$type<Coordinator[]>().notNull().default([]),
  },
  (table) => [uniqueIndex("schools_name_unique").on(sql`lower(${table.name})`)],
);

/** The parts of a trip that are read and saved whole are JSON. What is searched, counted or checked has a column. */
export const trips = pgTable(
  "trips",
  {
    id: text("id").primaryKey(),
    version: version(),
    /** Part of the address on the website, so it never changes. */
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    status: tripStatus("status").notNull().default("draft"),
    destination: text("destination").notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    /** "07:00" in Cairo, for the boarding pass. */
    departureTime: text("departure_time"),
    description: text("description").notNull().default(""),
    photos: jsonb("photos").$type<StoredPhoto[]>().notNull().default([]),
    managerId: text("manager_id").references(() => staffUsers.id),
    itinerary: jsonb("itinerary").$type<Trip["itinerary"]>().notNull(),
    pricing: jsonb("pricing").$type<Trip["pricing"]>().notNull(),
    payments: jsonb("payments").$type<Trip["payments"]>().notNull(),
    documents: jsonb("documents").$type<StoredDocuments>().notNull(),
    reviewerId: text("reviewer_id").references(() => staffUsers.id),
    room: jsonb("room").$type<Trip["room"]>().notNull(),
    /** Set for a trip of one school. Everyone sees the others. */
    schoolId: text("school_id").references(() => schools.id),
    isSchoolOnly: boolean("is_school_only").notNull().default(false),
    code: text("code"),
    seats: integer("seats").notNull().default(0),
    bookingClosesAt: moment("booking_closes_at"),
    showSpotsLeft: boolean("show_spots_left").notNull().default(true),
    updatedAt: moment("updated_at").notNull().defaultNow(),
  },
  (table) => [index("trips_manager").on(table.managerId), index("trips_school").on(table.schoolId), check("trips_dates", sql`${table.endDate} >= ${table.startDate}`)],
);

/** What staff or the trip manager told the families (WEB-37, OFF-03). */
export const tripUpdates = pgTable(
  "trip_updates",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id").notNull().references(() => trips.id),
    kind: text("kind").$type<"arrived" | "leaving" | "custom">().notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    /** Also in the Updates of the trip page (WEB-37). The families of the trip see all of them in My trips. */
    isPublic: boolean("is_public").notNull().default(false),
    by: text("by").notNull(),
    postedAt: moment("posted_at").notNull().defaultNow(),
  },
  (table) => [index("trip_updates_trip").on(table.tripId)],
);

/** Things there is one of: settings, website content, estimate adjustments and the TripIt terms. */
export const singletons = pgTable("singletons", { key: text("key").primaryKey(), version: version(), data: jsonb("data").notNull() });

export const templates = pgTable("templates", { id: text("id").primaryKey(), version: version(), subject: text("subject"), body: text("body").notNull() });

export const estimateRules = pgTable("estimate_rules", {
  id: text("id").primaryKey(),
  version: version(),
  destination: text("destination").notNull(),
  days: integer("days").notNull(),
  minSize: integer("min_size"),
  maxSize: integer("max_size"),
  price: integer("price").notNull(),
  status: text("status").$type<EstimateRule["status"]>().notNull().default("active"),
  position: bigserial("position", { mode: "number" }).notNull(),
});

/** People who sign in on the website: parents and students alike (RBAC-04). */
export const families = pgTable(
  "families",
  {
    id: text("id").primaryKey(),
    version: version(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    email: text("email").notNull().unique(),
    /** +20 and ten digits. */
    phone: text("phone").notNull().unique(),
    instagram: text("instagram"),
    gender: text("gender").$type<Gender>(),
    emailConfirmed: boolean("email_confirmed").notNull().default(false),
    /** null for an older account that has only a phone (WEB-42). */
    passwordHash: text("password_hash"),
    createdAt: moment("created_at").notNull().defaultNow(),
  },
  (table) => [check("families_email_lower", sql`${table.email} = lower(${table.email})`)],
);

export const familySessions = pgTable(
  "family_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    familyId: text("family_id").notNull().references(() => families.id, { onDelete: "cascade" }),
    expiresAt: moment("expires_at").notNull(),
  },
  (table) => [index("family_sessions_family").on(table.familyId)],
);

/** One-time codes, hashed, with a count of wrong tries (ENG-03). The key says what it is for and for whom. */
export const codes = pgTable("codes", { key: text("key").primaryKey(), codeHash: text("code_hash").notNull(), tries: integer("tries").notNull().default(0), expiresAt: moment("expires_at").notNull() });

/** One visit to the checkout. Brothers and sisters are booked together and paid once. */
export const orders = pgTable("orders", { id: text("id").primaryKey(), familyId: text("family_id").notNull().references(() => families.id), tripId: text("trip_id").notNull().references(() => trips.id), createdAt: moment("created_at").notNull().defaultNow() });

export const bookingNumber = pgSequence("booking_number", { startWith: 10421 });

/** One traveller on one trip. */
export const bookings = pgTable(
  "bookings",
  {
    id: text("id").primaryKey(),
    version: version(),
    /** TP-<number> is what people see. */
    number: integer("number").notNull().unique().default(sql`nextval('booking_number')`),
    orderId: text("order_id").notNull().references(() => orders.id),
    tripId: text("trip_id").notNull().references(() => trips.id),
    familyId: text("family_id").notNull().references(() => families.id),
    status: bookingStatus("status").notNull(),
    createdAt: moment("created_at").notNull().defaultNow(),
    holdExpiresAt: moment("hold_expires_at"),
    travellerName: text("traveller_name").notNull(),
    dateOfBirth: date("date_of_birth").notNull(),
    gender: text("gender").$type<Gender>().notNull(),
    nationality: text("nationality").notNull(),
    idType: text("id_type").$type<IdType>().notNull(),
    idNumber: text("id_number").notNull(),
    email: text("email").notNull(),
    schoolId: text("school_id").references(() => schools.id),
    grade: text("grade"),
    health: jsonb("health").$type<BookingDetail["health"]>().notNull(),
    emergency: jsonb("emergency").$type<BookingDetail["emergency"]>().notNull(),
    paymentOption: text("payment_option").$type<"full" | "deposit">().notNull(),
    /** The rules this family booked under. A later change to the trip does not reach them. */
    lateFee: jsonb("late_fee").$type<LateFeeRule>().notNull(),
    refundTiers: jsonb("refund_tiers").$type<RefundTier[]>().notNull(),
    /** Off the rest when it is paid at once later (DSH-86). null when the trip does not offer it. */
    payoffDiscount: jsonb("payoff_discount").$type<Discount>(),
    discount: integer("discount").notNull().default(0),
    addons: jsonb("addons").$type<BookingDetail["addons"]>().notNull().default([]),
    permission: text("permission").$type<PermissionStatus>().notNull(),
    signedBy: text("signed_by"),
    signedAt: moment("signed_at"),
    termsVersion: text("terms_version"),
    guardian: jsonb("guardian").$type<{ name: string; phone: string }>(),
    guardianSignature: jsonb("guardian_signature").$type<{ name: string; relation: string; idLast4: string | null; at: string }>(),
    /** The address of the signing page, the same for brothers and sisters. The guardian also needs a code from WhatsApp. */
    signToken: text("sign_token"),
    /** The booking they want to share a room with. It is a match when the other one picked them too. */
    roomPick: text("room_pick"),
    /** Other families may see this traveller in the photos of the trip. Off until their own family says so (WEB-75). */
    photoConsent: boolean("photo_consent").notNull().default(false),
  },
  (table) => [
    index("bookings_trip").on(table.tripId),
    index("bookings_family").on(table.familyId),
    index("bookings_order").on(table.orderId),
    index("bookings_sign_token").on(table.signToken),
    index("bookings_hold").on(table.holdExpiresAt).where(sql`${table.status} = 'held'`),
    /** The last word on "already booked, don't pay again" (WEB-51). */
    uniqueIndex("bookings_once_per_trip").on(table.tripId, sql`upper(${table.idNumber})`).where(sql`${table.status} in ('held', 'confirmed')`),
  ],
);

export const installments = pgTable(
  "installments",
  {
    id: text("id").primaryKey(),
    bookingId: text("booking_id").notNull().references(() => bookings.id),
    sequence: integer("sequence").notNull(),
    label: text("label").notNull(),
    /** Face amount. The late fee and the card fee are never part of it. */
    amount: integer("amount").notNull(),
    dueDate: date("due_date").notNull(),
    /** What was paid on top. Until then the rule and the day decide. */
    lateFee: integer("late_fee").notNull().default(0),
    waived: jsonb("waived").$type<Installment["waived"]>(),
    paidAt: moment("paid_at"),
  },
  (table) => [uniqueIndex("installments_order").on(table.bookingId, table.sequence), index("installments_due").on(table.dueDate).where(sql`${table.paidAt} is null`), check("installments_amount", sql`${table.amount} >= 0`)],
);

/** Money that arrived. Never changed, never deleted. */
export const payments = pgTable(
  "payments",
  {
    id: text("id").primaryKey(),
    bookingId: text("booking_id").notNull().references(() => bookings.id),
    /** One payment for one installment, also when two calls come at the same moment. */
    installmentId: text("installment_id").notNull().unique().references(() => installments.id),
    method: text("method").$type<PaymentMethod>().notNull(),
    amount: integer("amount").notNull(),
    cardFee: integer("card_fee").notNull().default(0),
    receivedAt: moment("received_at").notNull(),
    /** null when Paymob confirmed it. */
    recordedBy: text("recorded_by"),
    note: text("note"),
    chargeId: text("charge_id"),
  },
  (table) => [index("payments_booking").on(table.bookingId), index("payments_received").on(table.receivedAt)],
);

/** One try to pay by card at Paymob. */
export const charges = pgTable(
  "charges",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id").notNull().references(() => orders.id),
    familyId: text("family_id").notNull().references(() => families.id),
    /** TRIP-<booking>-<installment>-<attempt>. Comes back in the callback. */
    reference: text("reference").notNull().unique(),
    lines: jsonb("lines").$type<{ installmentId: string; bookingId: string; amount: number; lateFee: number; cardFee: number }[]>().notNull(),
    amount: integer("amount").notNull(),
    cardFee: integer("card_fee").notNull(),
    status: text("status").$type<"pending" | "paid" | "failed">().notNull().default("pending"),
    redirectUrl: text("redirect_url").notNull(),
    /** Paymob's own number. Each one counts once (PAY-09). */
    transactionId: text("transaction_id").unique(),
    createdAt: moment("created_at").notNull().defaultNow(),
  },
  (table) => [index("charges_order").on(table.orderId)],
);

/** Every callback as it came, for when a payment has to be explained later. */
export const paymentEvents = pgTable("payment_events", { id: bigserial("id", { mode: "number" }).primaryKey(), at: moment("at").notNull().defaultNow(), reference: text("reference"), transactionId: text("transaction_id"), outcome: text("outcome").notNull(), body: jsonb("body").notNull() });

export const receipts = pgTable("receipts", {
  id: text("id").primaryKey(),
  bookingId: text("booking_id").notNull().references(() => bookings.id),
  installmentId: text("installment_id").notNull().references(() => installments.id),
  fileId: text("file_id").notNull().references(() => files.id),
  claimed: integer("claimed").notNull(),
  reference: text("reference"),
  submittedAt: moment("submitted_at").notNull().defaultNow(),
  status: text("status").$type<Receipt["status"]>().notNull().default("waiting"),
  rejectionReason: text("rejection_reason"),
  reviewedBy: text("reviewed_by"),
});

export const paymentIssues = pgTable("payment_issues", {
  id: text("id").primaryKey(),
  bookingId: text("booking_id").notNull().references(() => bookings.id),
  kind: text("kind").$type<PaymentIssue["kind"]>().notNull(),
  expected: integer("expected").notNull(),
  received: integer("received").notNull(),
  currency: text("currency").notNull(),
  receivedAt: moment("received_at").notNull().defaultNow(),
  transactionId: text("transaction_id"),
  status: text("status").$type<PaymentIssue["status"]>().notNull().default("open"),
  resolution: text("resolution"),
  resolvedBy: text("resolved_by"),
});

export const cancellations = pgTable(
  "cancellations",
  {
    id: text("id").primaryKey(),
    version: version(),
    bookingId: text("booking_id").notNull().references(() => bookings.id),
    requestedAt: moment("requested_at").notNull().defaultNow(),
    familyNote: text("family_note").notNull(),
    status: text("status").$type<CancellationStatus>().notNull().default("requested"),
    refund: jsonb("refund").$type<CancellationDetail["decision"]>(),
    /** One entry for each Paymob transaction that gives money back. "sent" means nobody knows yet what became of it. */
    refundParts: jsonb("refund_parts").$type<RefundPart[]>().notNull().default([]),
  },
  (table) => [uniqueIndex("cancellations_one_open").on(table.bookingId).where(sql`${table.status} in ('requested', 'processing', 'failed')`)],
);

/** The ID or passport of one traveller. */
export const documents = pgTable("documents", {
  id: text("id").primaryKey(),
  bookingId: text("booking_id").notNull().unique().references(() => bookings.id),
  status: text("status").$type<DocumentStatus>().notNull(),
  type: text("type").$type<IdType>().notNull(),
  frontId: text("front_id").references(() => files.id),
  backId: text("back_id").references(() => files.id),
  submittedAt: moment("submitted_at"),
  resubmitted: boolean("resubmitted").notNull().default(false),
  rejection: jsonb("rejection").$type<{ reason: string; sides: Side[] }>(),
  reviewedBy: text("reviewed_by"),
  reviewedAt: moment("reviewed_at"),
});

export const bookingNotes = pgTable("booking_notes", { id: text("id").primaryKey(), bookingId: text("booking_id").notNull().references(() => bookings.id), at: moment("at").notNull().defaultNow(), by: text("by").notNull(), text: text("text").notNull() }, (table) => [index("booking_notes_booking").on(table.bookingId)]);

/** Everything sent to a family, with what became of it (MSG-04). */
export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(),
    bookingId: text("booking_id").references(() => bookings.id),
    /** Stops the same reminder from going out twice. */
    onceKey: text("once_key").unique(),
    name: text("name").notNull(),
    channel: text("channel").$type<Template["channel"]>().notNull(),
    recipient: text("recipient").notNull(),
    subject: text("subject"),
    body: text("body").notNull(),
    status: text("status").$type<"waiting" | "sent" | "failed">().notNull().default("waiting"),
    at: moment("at").notNull().defaultNow(),
  },
  (table) => [index("messages_booking").on(table.bookingId)],
);

/** Rooms and buses of a trip (OFF-04). */
export const units = pgTable("units", { id: text("id").primaryKey(), tripId: text("trip_id").notNull().references(() => trips.id), kind: text("kind").$type<BoardKind>().notNull(), name: text("name").notNull(), capacity: integer("capacity").notNull(), position: bigserial("position", { mode: "number" }).notNull() }, (table) => [uniqueIndex("units_name").on(table.tripId, table.kind, sql`lower(${table.name})`)]);

export const places = pgTable(
  "places",
  { bookingId: text("booking_id").notNull().references(() => bookings.id), kind: text("kind").$type<BoardKind>().notNull(), unitId: text("unit_id").notNull().references(() => units.id, { onDelete: "cascade" }), seat: integer("seat") },
  (table) => [primaryKey({ columns: [table.bookingId, table.kind] }), uniqueIndex("places_seat").on(table.unitId, table.seat)],
);

export const savedViews = pgTable("saved_views", { id: text("id").primaryKey(), staffId: text("staff_id").notNull().references(() => staffUsers.id, { onDelete: "cascade" }), table: text("table_name").notNull(), name: text("name").notNull(), query: text("query").notNull(), layout: jsonb("layout").$type<TableLayout>(), position: bigserial("position", { mode: "number" }).notNull() }, (table) => [uniqueIndex("saved_views_name").on(table.staffId, table.table, sql`lower(${table.name})`)]);

/** A trip a school asks for, with its quote (DSH-30). */
export const requests = pgTable("requests", {
  id: text("id").primaryKey(),
  version: version(),
  stage: text("stage").$type<RequestStage>().notNull().default("new"),
  source: text("source").$type<RequestSource>().notNull(),
  schoolName: text("school_name").notNull(),
  schoolId: text("school_id").references(() => schools.id),
  ownerId: text("owner_id").references(() => staffUsers.id),
  receivedAt: moment("received_at").notNull().defaultNow(),
  replyDueAt: moment("reply_due_at"),
  lostReason: text("lost_reason"),
  destination: text("destination").notNull(),
  month: date("month").notNull(),
  days: integer("days").notNull(),
  students: integer("students").notNull(),
  teachers: integer("teachers").notNull(),
  details: jsonb("details").$type<Pick<RequestDetail, "contact" | "grades" | "budget" | "extras" | "pickup" | "notes" | "estimate">>().notNull(),
  quote: jsonb("quote").$type<Quote>(),
  /** The key in the link that the school opens. */
  quoteKey: text("quote_key").unique(),
});

export const doneTasks = pgTable("done_tasks", { id: text("id").primaryKey(), title: text("title").notNull(), by: text("by").notNull(), at: moment("at").notNull().defaultNow() });

/** Boarding scans. The phone makes the id, so a scan that is sent twice counts once (OFF-11). */
/** One row for each scan or tap. The phone makes the id, so a batch that is sent twice counts once. The latest row of a stop wins (OFF-11). */
export const scans = pgTable(
  "scans",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id").notNull().references(() => trips.id),
    bookingId: text("booking_id").notNull().references(() => bookings.id),
    stop: text("stop").notNull(),
    /** false when someone was marked by mistake. */
    present: boolean("present").notNull().default(true),
    scannedAt: moment("scanned_at").notNull(),
    by: text("by").notNull(),
  },
  (table) => [index("scans_trip").on(table.tripId)],
);

/** `bookingIds` are the travellers that can be recognised. Everyone who may not see the photo gets `blurredFileId` (OFF-05). */
export const albumPhotos = pgTable(
  "album_photos",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id").notNull().references(() => trips.id),
    fileId: text("file_id").notNull().references(() => files.id),
    blurredFileId: text("blurred_file_id").notNull().references(() => files.id),
    bookingIds: jsonb("booking_ids").$type<string[]>().notNull().default([]),
    createdAt: moment("created_at").notNull().defaultNow(),
  },
  (table) => [index("album_photos_trip").on(table.tripId)],
);

/** The answer to a call that must not act twice, by its Idempotency-Key. */
export const idempotencyKeys = pgTable("idempotency_keys", { key: text("key").primaryKey(), answer: jsonb("answer"), createdAt: moment("created_at").notNull().defaultNow() });

/** Work for after a change is saved. It is written with the change, so neither happens without the other. */
export const jobs = pgTable(
  "jobs",
  { id: bigserial("id", { mode: "number" }).primaryKey(), kind: text("kind").$type<"revalidate" | "message" | "refund">().notNull(), payload: jsonb("payload").$type<Record<string, unknown>>().notNull(), runAt: moment("run_at").notNull().defaultNow(), tries: integer("tries").notNull().default(0), error: text("error") },
  (table) => [index("jobs_run").on(table.runAt)],
);

/** Who, when, before, after and why (RBAC-06). Triggers refuse every update, delete and truncate. */
export const auditLog = pgTable(
  "audit_log",
  {
    seq: bigserial("seq", { mode: "number" }).primaryKey(),
    at: moment("at").notNull().defaultNow(),
    actorId: text("actor_id"),
    /** The name at that time. */
    by: text("by").notNull(),
    area: text("area").$type<(typeof AUDIT_AREAS)[number]>().notNull(),
    recordId: text("record_id").notNull(),
    recordLabel: text("record_label").notNull(),
    action: text("action").notNull(),
    before: text("before"),
    after: text("after"),
    reason: text("reason"),
  },
  (table) => [index("audit_log_at").on(table.at), index("audit_log_record").on(table.recordId)],
);
