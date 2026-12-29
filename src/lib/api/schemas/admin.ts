import { z } from "zod";
import { permissionSchema } from "../../auth/permissions";
import { pageOf } from "../list";
import { isoDate, isoDateTime, personRef } from "./common";

export const scopeSchema = z.enum(["all", "assigned", "school", "own"]);
export type Scope = z.infer<typeof scopeSchema>;

export const roleSchema = z.object({
  id: z.string(),
  version: z.number().int(),
  name: z.string(),
  /** One of the five that ship with the system. It can change, but it cannot be deleted. */
  isDefault: z.boolean(),
  scope: scopeSchema,
  permissions: z.array(permissionSchema),
  /** Always on, whatever the matrix says. Admin keeps `roles.manage`. */
  locked: z.array(permissionSchema),
  /** People whose access changes with this role. */
  people: z.number().int(),
  /** False for roles that sign in on the website and never see the CRM. */
  usesCrm: z.boolean(),
});
export type Role = z.infer<typeof roleSchema>;
export type RoleInput = Pick<Role, "name" | "scope" | "permissions">;

export const memberSchema = z.object({
  id: z.string(),
  version: z.number().int(),
  name: z.string(),
  email: z.string(),
  role: personRef,
  scope: scopeSchema,
  status: z.enum(["active", "invited", "inactive"]),
  /** For roles that only see the trips given to them. */
  trips: z.array(personRef),
  lastSeenAt: isoDateTime.nullable(),
  isYou: z.boolean(),
  /** Why access cannot be taken away now, or null when it can. */
  keepReason: z.string().nullable(),
});
export type Member = z.infer<typeof memberSchema>;
export const teamSchema = z.object({
  members: z.array(memberSchema),
  roles: z.array(personRef.extend({ scope: scopeSchema })),
  /** Trips that have not ended, and who runs each one now. */
  trips: z.array(personRef.extend({ startDate: isoDate, endDate: isoDate, manager: personRef.nullable() })),
});
export type Team = z.infer<typeof teamSchema>;
export interface MemberInput {
  name: string;
  roleId: string;
  tripIds: string[];
}

export const AUDIT_AREAS = ["booking", "request", "trip", "school", "family", "team", "role", "settings", "content"] as const;
export const auditRowSchema = z.object({
  id: z.string(),
  at: isoDateTime,
  by: z.string(),
  area: z.enum(AUDIT_AREAS),
  /** The id opens the record. The label is what it was called then. */
  record: z.object({ id: z.string(), label: z.string() }),
  action: z.string(),
  before: z.string().nullable(),
  after: z.string().nullable(),
  reason: z.string().nullable(),
});
export type AuditRow = z.infer<typeof auditRowSchema>;
export const auditPageSchema = pageOf(auditRowSchema);
