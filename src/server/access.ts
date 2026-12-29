import "server-only";
import { and, arrayContains, eq, sql } from "drizzle-orm";
import type { Role } from "@/lib/api/schemas/admin";
import type { Executor, Tx } from "./db";
import { forbidden } from "./errors";
import { roles, staffUsers } from "./schema";
import { can, type Staff } from "./session";

/**
 * Changes to people and roles wait for each other. Without this, two Admins who take each
 * other's access away at the same moment would both succeed.
 */
export const lockAccess = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('tripit:access'))`);

/** Active people who can give access back. There must always be one (design 10.7). */
export async function roleManagers(tx: Executor): Promise<string[]> {
  const rows = await tx
    .select({ id: staffUsers.id })
    .from(staffUsers)
    .innerJoin(roles, eq(roles.id, staffUsers.roleId))
    .where(and(eq(staffUsers.status, "active"), arrayContains(roles.permissions, ["roles.manage"])));
  return rows.map(({ id }) => id);
}

/** Someone who manages the team but not the roles cannot use that to get, or give, more than they have. */
export function assertMayGive(staff: Staff, role: Pick<Role, "permissions" | "scope">) {
  if (can(staff, "roles.manage")) return;
  const fits = role.permissions.every((key) => can(staff, key)) && (staff.scope === "all" || role.scope === staff.scope);
  if (!fits) throw forbidden("This role can do more than yours, so only an Admin can give it or change the people in it.");
}
