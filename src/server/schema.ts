import { sql } from "drizzle-orm";
import { bigserial, boolean, check, date, index, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { AUDIT_AREAS } from "../lib/api/schemas/admin";
import type { Preferences } from "../lib/api/schemas/session";
import type { PermissionKey } from "../lib/auth/permissions";

const moment = (name: string) => timestamp(name, { withTimezone: true });
/** A save sends the version it started from. An old one is refused with a 409. */
const version = () => integer("version").notNull().default(1);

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

/** What the Team page needs. The trip editor adds the rest of the trip in phase 2. */
export const trips = pgTable(
  "trips",
  {
    id: text("id").primaryKey(),
    version: version(),
    name: text("name").notNull(),
    status: tripStatus("status").notNull().default("draft"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    managerId: text("manager_id").references(() => staffUsers.id),
  },
  (table) => [index("trips_manager").on(table.managerId), check("trips_dates", sql`${table.endDate} >= ${table.startDate}`)],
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
