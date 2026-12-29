import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, gte, ne, sql } from "drizzle-orm";
import { cairoDate } from "@/lib/dates";
import type { Member, MemberInput, Team } from "@/lib/api/schemas/admin";
import { assertMayGive, lockAccess, roleManagers } from "./access";
import { addAudit } from "./audit";
import { db, type Executor, type Tx } from "./db";
import { serverEnv } from "./env";
import { conflict, invalid, notFound } from "./errors";
import { sendMail } from "./mail";
import { roles, staffInvites, staffSessions, staffUsers, trips } from "./schema";
import { hashToken, newToken } from "./secrets";
import type { Staff } from "./session";

const INVITE_DAYS = 7;

const openTrips = (tx: Executor) =>
  tx
    .select({ id: trips.id, name: trips.name, startDate: trips.startDate, endDate: trips.endDate, managerId: trips.managerId, managerName: staffUsers.name })
    .from(trips)
    .leftJoin(staffUsers, eq(staffUsers.id, trips.managerId))
    .where(and(ne(trips.status, "archived"), gte(trips.endDate, cairoDate())))
    .orderBy(asc(trips.startDate), asc(trips.name));

async function membersOf(tx: Executor, staff: Staff): Promise<Member[]> {
  const people = await tx
    .select({ user: staffUsers, role: roles })
    .from(staffUsers)
    .innerJoin(roles, eq(roles.id, staffUsers.roleId))
    .orderBy(sql`${staffUsers.status} = 'inactive'`, sql`lower(${staffUsers.name})`, asc(staffUsers.id));
  const [managers, open] = [await roleManagers(tx), await openTrips(tx)];
  return people.map(({ user, role }) => {
    const isYou = user.id === staff.user.id;
    const isLast = managers.length === 1 && managers[0] === user.id;
    return {
      id: user.id,
      version: user.version,
      name: user.name,
      email: user.email,
      status: user.status,
      lastSeenAt: user.lastSeenAt?.toISOString() ?? null,
      role: { id: role.id, name: role.name },
      scope: role.scope,
      trips: open.filter((trip) => trip.managerId === user.id).map(({ id, name }) => ({ id, name })),
      isYou,
      keepReason: isYou ? "You cannot take away your own access." : isLast ? `${user.name} is the last Admin.` : null,
    };
  });
}

async function memberOf(tx: Executor, staff: Staff, id: string): Promise<Member> {
  const member = (await membersOf(tx, staff)).find((item) => item.id === id);
  if (!member) throw notFound("this person");
  return member;
}

export async function getTeam(staff: Staff): Promise<Team> {
  const members = await membersOf(db(), staff);
  const crmRoles = await db().select({ id: roles.id, name: roles.name, scope: roles.scope }).from(roles).where(eq(roles.usesCrm, true)).orderBy(roles.position);
  const open = await openTrips(db());
  return {
    members,
    roles: crmRoles,
    trips: open.map(({ managerId, managerName, ...trip }) => ({ ...trip, manager: managerId && managerName ? { id: managerId, name: managerName } : null })),
  };
}

/** A role that signs in on the website is never given to staff. */
async function crmRole(tx: Tx, id: string) {
  const [role] = await tx.select().from(roles).where(and(eq(roles.id, id), eq(roles.usesCrm, true)));
  if (!role) throw notFound("this role");
  return role;
}

/** A trip has one manager, so giving it to someone takes it from the person who had it. */
async function assignTrips(tx: Tx, staff: Staff, person: { id: string; name: string }, tripIds: string[]) {
  for (const trip of await openTrips(tx)) {
    const isTheirs = tripIds.includes(trip.id);
    if (isTheirs === (trip.managerId === person.id)) continue;
    await tx.update(trips).set({ managerId: isTheirs ? person.id : null, version: sql`${trips.version} + 1` }).where(eq(trips.id, trip.id));
    await addAudit(tx, staff, { area: "trip", record: { id: trip.id, label: trip.name }, action: "Trip manager", before: trip.managerName, after: isTheirs ? person.name : null });
  }
}

async function sendInvite(tx: Tx, person: { id: string; name: string; email: string }) {
  const token = newToken();
  const values = { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) };
  await tx.insert(staffInvites).values({ staffId: person.id, ...values }).onConflictDoUpdate({ target: staffInvites.staffId, set: values });
  // After the "#", so the token never reaches a server log.
  const link = `${new URL("/set-password", serverEnv().APP_ORIGIN)}#${token}`;
  await sendMail({
    to: person.email,
    subject: "Your TripIt back office account",
    text: `Hello ${person.name},\n\nYou can now use the TripIt back office. Set your password here:\n${link}\n\nThe link works once, for ${INVITE_DAYS} days.`,
  });
}

export function inviteMember(staff: Staff, { name, email, roleId, tripIds }: MemberInput & { email: string }): Promise<Member> {
  return db().transaction(async (tx) => {
    await lockAccess(tx);
    const role = await crmRole(tx, roleId);
    assertMayGive(staff, role);
    const person = { id: `usr-${randomUUID()}`, name, email: email.toLowerCase() };
    const added = await tx.insert(staffUsers).values({ ...person, roleId, status: "invited" }).onConflictDoNothing({ target: staffUsers.email }).returning();
    if (!added.length) throw invalid(`${email} is already in the team.`);
    await assignTrips(tx, staff, person, tripIds);
    await addAudit(tx, staff, { area: "team", record: { id: person.id, label: name }, action: "Invited", after: role.name });
    const member = await memberOf(tx, staff, person.id);
    // Last, so a failed email leaves nothing behind.
    await sendInvite(tx, person);
    return member;
  });
}

async function openMember(tx: Tx, staff: Staff, id: string, version?: number) {
  await lockAccess(tx);
  const member = await memberOf(tx, staff, id);
  if (version !== undefined && member.version !== version) throw conflict();
  const role = await crmRole(tx, member.role.id);
  assertMayGive(staff, role);
  return { member, role };
}

export function saveMember(staff: Staff, id: string, { version, name, roleId, tripIds }: MemberInput & { version: number }): Promise<Member> {
  return db().transaction(async (tx) => {
    const { member, role } = await openMember(tx, staff, id, version);
    const next = await crmRole(tx, roleId);
    assertMayGive(staff, next);
    const losesRoles = role.permissions.includes("roles.manage") && !next.permissions.includes("roles.manage");
    if (losesRoles && member.keepReason) throw invalid(member.isYou ? "You cannot take away your own Admin role." : member.keepReason);
    await tx.update(staffUsers).set({ name, roleId, version: version + 1 }).where(eq(staffUsers.id, id));
    const record = { id, label: name };
    if (name !== member.name) await addAudit(tx, staff, { area: "team", record, action: "Name", before: member.name, after: name });
    if (roleId !== role.id) await addAudit(tx, staff, { area: "team", record, action: "Role", before: role.name, after: next.name });
    await assignTrips(tx, staff, { id, name }, tripIds);
    return memberOf(tx, staff, id);
  });
}

export function setMemberActive(staff: Staff, id: string, { version, active }: { version: number; active: boolean }): Promise<Member> {
  return db().transaction(async (tx) => {
    const { member } = await openMember(tx, staff, id, version);
    if (active === (member.status !== "inactive")) return member;
    if (!active && member.keepReason) throw invalid(member.keepReason);
    // Someone who never set a password goes back to "invited".
    const status = active ? sql`(case when ${staffUsers.passwordHash} is null then 'invited' else 'active' end)::staff_status` : ("inactive" as const);
    await tx.update(staffUsers).set({ status, version: version + 1 }).where(eq(staffUsers.id, id));
    if (!active) {
      await tx.delete(staffSessions).where(eq(staffSessions.staffId, id));
      await tx.delete(staffInvites).where(eq(staffInvites.staffId, id));
    }
    await addAudit(tx, staff, { area: "team", record: { id, label: member.name }, action: "Access", before: active ? "Off" : "On", after: active ? "On" : "Off" });
    return memberOf(tx, staff, id);
  });
}

export function resendInvite(staff: Staff, id: string): Promise<void> {
  return db().transaction(async (tx) => {
    const { member } = await openMember(tx, staff, id);
    if (member.status !== "invited") throw invalid(member.status === "inactive" ? "Give this person access first." : "This person already has an account.");
    await addAudit(tx, staff, { area: "team", record: { id, label: member.name }, action: "Invitation sent again" });
    await sendInvite(tx, member);
  });
}
