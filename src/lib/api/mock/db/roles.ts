import { PERMISSIONS } from "../../../auth/permissions";
import type { AuditRow, Role } from "../../schemas/admin";
import { STAFF, TRIP_MANAGER } from "../session";
import { at } from "./clock";

export type RoleRecord = Role;

const role = (id: string, name: string, scope: Role["scope"], permissions: readonly Role["permissions"][number][], more: Partial<Role> = {}): RoleRecord => ({ id: `role-${id}`, version: 1, name, isDefault: true, scope, permissions: [...permissions], locked: [], people: 0, usesCrm: true, ...more });

/** The five defaults (SRS 2). */
export const seedRoles = (families: number, coordinators: number): RoleRecord[] => [
  role("admin", "Admin", "all", PERMISSIONS, { locked: ["roles.manage"] }),
  role("staff", "Staff", "all", STAFF),
  role("manager", "Trip manager", "assigned", TRIP_MANAGER),
  role("coordinator", "School coordinator", "school", [], { usesCrm: false, people: coordinators }),
  role("family", "Family", "own", [], { usesCrm: false, people: families }),
];

export const seedAudit = (): AuditRow[] => [
  { id: "aud-1", at: at(-1, "12:10"), by: "Mariam Adel", area: "settings", record: { id: "estimate-rules", label: "Estimate rules" }, action: "Galala, day trip", before: "In use", after: "Paused", reason: null },
  { id: "aud-2", at: at(-3, "15:42"), by: "Mariam Adel", area: "team", record: { id: "usr-hany", label: "Hany Rushdy" }, action: "Invited", before: null, after: "Trip manager", reason: null },
  { id: "aud-3", at: at(-6, "11:05"), by: "Karim Fouad", area: "trip", record: { id: "trp-fayoum-desert-escape", label: "Fayoum Desert Escape" }, action: "Status", before: "Draft", after: "Published", reason: null },
  { id: "aud-4", at: at(-70, "12:30"), by: "Mariam Adel", area: "team", record: { id: "usr-aya", label: "Aya Mounir" }, action: "Access", before: "On", after: "Off", reason: null },
];
