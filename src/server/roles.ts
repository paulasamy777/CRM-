import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, eq, ne, sql } from "drizzle-orm";
import type { Role, RoleInput, Scope } from "@/lib/api/schemas/admin";
import { describePermissions } from "@/lib/auth/features";
import { lockAccess, roleManagers } from "./access";
import { addAudit } from "./audit";
import { db, type Executor, type Tx } from "./db";
import { conflict, invalid, notFound } from "./errors";
import { families, roles, staffUsers } from "./schema";
import type { Staff } from "./session";

const SCOPES: Record<Scope, string> = { all: "Every trip", assigned: "Only trips given to them", school: "Their own school", own: "Their own bookings" };

type RoleRow = typeof roles.$inferSelect;

export async function listRoles(tx: Executor = db()): Promise<Role[]> {
  const rows = await tx
    .select({ role: roles, people: count(staffUsers.id) })
    .from(roles)
    .leftJoin(staffUsers, and(eq(staffUsers.roleId, roles.id), ne(staffUsers.status, "inactive")))
    .groupBy(roles.id)
    .orderBy(roles.position);
  // Families and coordinators are no staff: they have accounts on the website.
  const [website] = await tx
    .select({
      own: count(),
      school: sql<number>`count(*) filter (where ${families.emailConfirmed} and exists (select 1 from schools, jsonb_array_elements(schools.coordinators) as person where lower(person->>'email') = ${families.email}))`.mapWith(Number),
    })
    .from(families);
  return rows.map(({ role: { id, version, name, isDefault, scope, permissions, locked, usesCrm }, people }) => ({ id, version, name, isDefault, scope, permissions, locked, people: scope === "own" || scope === "school" ? website[scope] : people, usesCrm }));
}

async function roleOf(tx: Executor, id: string): Promise<Role> {
  const role = (await listRoles(tx)).find((item) => item.id === id);
  if (!role) throw notFound("this role");
  return role;
}

async function openRole(tx: Tx, id: string): Promise<RoleRow> {
  await lockAccess(tx);
  const [role] = await tx.select().from(roles).where(eq(roles.id, id));
  if (!role) throw notFound("this role");
  return role;
}

async function checkName(tx: Tx, name: string, id = "") {
  const [taken] = await tx.select({ id: roles.id }).from(roles).where(and(eq(sql`lower(${roles.name})`, name.toLowerCase()), ne(roles.id, id)));
  if (taken) throw invalid(`There is already a role called ${name}.`);
}

/** The CRM knows two scopes. The other two belong to roles that sign in on the website. */
function checkScope(scope: Scope) {
  if (scope !== "all" && scope !== "assigned") throw invalid("Pick which trips this role sees.");
}

export function createRole(staff: Staff, input: RoleInput): Promise<Role> {
  return db().transaction(async (tx) => {
    await lockAccess(tx);
    checkScope(input.scope);
    await checkName(tx, input.name);
    const id = `role-${randomUUID()}`;
    await tx.insert(roles).values({ ...input, id });
    await addAudit(tx, staff, { area: "role", record: { id, label: input.name }, action: "Role added", after: describePermissions(input.permissions) });
    return roleOf(tx, id);
  });
}

export function saveRole(staff: Staff, id: string, { version, ...input }: RoleInput & { version: number }): Promise<Role> {
  return db().transaction(async (tx) => {
    const role = await openRole(tx, id);
    if (role.version !== version) throw conflict();
    await checkName(tx, input.name, id);
    if (role.locked.some((key) => !input.permissions.includes(key))) throw invalid(`${role.name} always keeps role management.`);
    if (role.usesCrm) checkScope(input.scope);
    else if (input.permissions.length || input.scope !== role.scope) throw invalid("This role signs in on the website, so only its name can change.");
    if (role.locked.length && input.scope !== "all") throw invalid(`${role.name} always sees every trip.`);

    await tx.update(roles).set({ ...input, version: version + 1 }).where(eq(roles.id, id));
    const managers = await roleManagers(tx);
    if (!managers.includes(staff.user.id)) throw invalid("You cannot take away your own role management.");

    const record = { id, label: input.name };
    const added = input.permissions.filter((key) => !role.permissions.includes(key));
    const removed = role.permissions.filter((key) => !input.permissions.includes(key));
    if (added.length) await addAudit(tx, staff, { area: "role", record, action: "Turned on", after: describePermissions(added) });
    if (removed.length) await addAudit(tx, staff, { area: "role", record, action: "Turned off", after: describePermissions(removed) });
    if (input.scope !== role.scope) await addAudit(tx, staff, { area: "role", record, action: "Trips and bookings they see", before: SCOPES[role.scope], after: SCOPES[input.scope] });
    if (input.name !== role.name) await addAudit(tx, staff, { area: "role", record, action: "Name", before: role.name, after: input.name });
    return roleOf(tx, id);
  });
}

export function deleteRole(staff: Staff, id: string): Promise<void> {
  return db().transaction(async (tx) => {
    const role = await openRole(tx, id);
    if (role.isDefault) throw invalid("This role comes with the system and cannot be deleted.");
    const [{ people }] = await tx.select({ people: count() }).from(staffUsers).where(eq(staffUsers.roleId, id));
    if (people) throw invalid(`${people === 1 ? "1 person still has" : `${people} people still have`} this role. Give them another one first.`);
    await tx.delete(roles).where(eq(roles.id, id));
    await addAudit(tx, staff, { area: "role", record: { id, label: role.name }, action: "Role deleted" });
  });
}
