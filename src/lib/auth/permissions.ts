import { z } from "zod";

/**
 * Per-feature permission keys (RBAC-05, design 5.3). Code checks a key, never a role name.
 * The final list is to be agreed with the backend (design Q3).
 */
export const PERMISSIONS = [
  "today.view",
  "requests.view",
  "requests.manage",
  "bookings.view",
  "bookings.manage",
  "documents.review",
  "payments.view",
  "payments.record",
  "payments.waive",
  "payments.refund",
  "finance.view",
  "trips.view",
  "trips.manage",
  "logistics.view",
  "logistics.manage",
  "schools.view",
  "families.view",
  "directory.manage",
  "reports.view",
  "exports.run",
  "content.manage",
  "settings.manage",
  "team.manage",
  "roles.manage",
  "audit.view",
  "field.use",
] as const;

export const permissionSchema = z.enum(PERMISSIONS);
export type PermissionKey = z.infer<typeof permissionSchema>;

/** What the default Staff and Trip manager roles start with (SRS 2). An Admin can change them. */
export const STAFF: PermissionKey[] = [
  "today.view",
  "requests.view",
  "requests.manage",
  "bookings.view",
  "bookings.manage",
  "documents.review",
  "payments.view",
  "payments.record",
  "trips.view",
  "trips.manage",
  "logistics.view",
  "logistics.manage",
  "schools.view",
  "families.view",
  "directory.manage",
  "reports.view",
  "exports.run",
];
export const TRIP_MANAGER: PermissionKey[] = ["today.view", "bookings.view", "trips.view", "logistics.view", "logistics.manage", "field.use"];
