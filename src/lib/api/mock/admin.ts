import { cairoDate } from "../../dates";
import { FEATURES } from "../../auth/features";
import type { AdminApi } from "../http";
import type { AuditRow, Member, Role } from "../schemas/admin";
import { addAudit, checkVersion, codeOf, db, newId, type RoleRecord, type StaffRecord } from "./db";
import { now } from "./db/clock";
import { invalid, listRows, mustFind, respond } from "./runtime";
import { currentMockStaff } from "./session";

const write = { write: true };
const roleOf = (staff: StaffRecord) => mustFind(db().roles, staff.roleId, "this role");
const canManageRoles = (staff: StaffRecord) => staff.status === "active" && roleOf(staff).permissions.includes("roles.manage");
const isYou = (staff: StaffRecord) => staff.id === currentMockStaff().user.id;

/** Nobody can lock themselves out, and somebody must always be able to give access back (design 10.7). */
function keepReason(staff: StaffRecord): string | null {
  if (isYou(staff)) return "You cannot take away your own access.";
  if (canManageRoles(staff) && db().staff.filter(canManageRoles).length === 1) return `${staff.name} is the last Admin.`;
  return null;
}

const openTrips = () => db().trips.filter((trip) => trip.status !== "archived" && trip.basics.endDate >= cairoDate());

function toMember(staff: StaffRecord): Member {
  const role = roleOf(staff);
  const { id, version, name, email, status, lastSeenAt } = staff;
  return {
    id,
    version,
    name,
    email,
    status,
    lastSeenAt,
    role: { id: role.id, name: role.name },
    scope: role.scope,
    trips: openTrips().filter((trip) => trip.basics.manager?.id === id).map((trip) => ({ id: trip.id, name: trip.basics.name })),
    isYou: isYou(staff),
    keepReason: keepReason(staff),
  };
}

const peopleIn = (role: RoleRecord) => db().staff.filter((staff) => staff.roleId === role.id && staff.status !== "inactive").length;
const toRole = (role: RoleRecord): Role => ({ ...role, people: role.usesCrm ? peopleIn(role) : role.people });

function assignTrips(staff: StaffRecord, tripIds: string[]) {
  for (const trip of openTrips()) {
    const wasTheirs = trip.basics.manager?.id === staff.id;
    const isTheirs = tripIds.includes(trip.id);
    if (wasTheirs === isTheirs) continue;
    trip.basics.manager = isTheirs ? { id: staff.id, name: staff.name } : null;
    trip.version += 1;
  }
}

function checkName(name: string, id?: string) {
  if (!name.trim()) throw invalid("Give the role a name.");
  if (db().roles.some((role) => role.id !== id && role.name.toLowerCase() === name.trim().toLowerCase())) throw invalid(`There is already a role called ${name.trim()}.`);
}

const NAMES = new Map(FEATURES.flatMap(({ features }) => features.flatMap(({ label, toggles }) => toggles.map((toggle) => [toggle.key, `${label}: ${toggle.label.toLowerCase()}`] as const))));
const describe = (keys: string[]) => keys.map((key) => NAMES.get(key as never) ?? key).join(", ") || null;

export const teamMock: AdminApi["team"] = {
  get: (signal) =>
    respond(
      () => ({
        members: db().staff.map(toMember).toSorted((a, b) => Number(a.status === "inactive") - Number(b.status === "inactive") || a.name.localeCompare(b.name)),
        roles: db().roles.filter((role) => role.usesCrm).map(({ id, name, scope }) => ({ id, name, scope })),
        trips: openTrips().map((trip) => ({ id: trip.id, name: trip.basics.name, startDate: trip.basics.startDate, endDate: trip.basics.endDate, manager: trip.basics.manager })),
      }),
      { signal },
    ),
  invite: ({ email, name, roleId, tripIds }) =>
    respond(() => {
      if (db().staff.some((staff) => staff.email.toLowerCase() === email.toLowerCase())) throw invalid(`${email} is already in the team.`);
      const staff: StaffRecord = { id: newId("usr"), version: 1, name, email, roleId, status: "invited", lastSeenAt: null };
      db().staff.push(staff);
      assignTrips(staff, tripIds);
      addAudit({ area: "team", record: { id: staff.id, label: name }, action: "Invited", after: roleOf(staff).name });
      return toMember(staff);
    }, write),
  save: (id, { version, name, roleId, tripIds }) =>
    respond(() => {
      const staff = mustFind(db().staff, id, "this person");
      checkVersion(staff, version);
      const next = mustFind(db().roles, roleId, "this role");
      const reason = keepReason(staff);
      if (canManageRoles(staff) && !next.permissions.includes("roles.manage") && reason) throw invalid(isYou(staff) ? "You cannot take away your own Admin role." : reason);
      if (roleId !== staff.roleId) addAudit({ area: "team", record: { id, label: name }, action: "Role", before: roleOf(staff).name, after: next.name });
      Object.assign(staff, { name, roleId, version: version + 1 });
      assignTrips(staff, tripIds);
      return toMember(staff);
    }, write),
  setActive: (id, { version, active }) =>
    respond(() => {
      const staff = mustFind(db().staff, id, "this person");
      checkVersion(staff, version);
      const reason = keepReason(staff);
      if (!active && reason) throw invalid(reason);
      addAudit({ area: "team", record: { id, label: staff.name }, action: "Access", before: active ? "Off" : "On", after: active ? "On" : "Off" });
      Object.assign(staff, { status: active ? (staff.lastSeenAt ? "active" : "invited") : "inactive", version: version + 1 });
      return toMember(staff);
    }, write),
  resendInvite: (id) =>
    respond(() => {
      if (mustFind(db().staff, id, "this person").status !== "invited") throw invalid("This person already has an account.");
      return undefined;
    }, write),
};

export const rolesMock: AdminApi["roles"] = {
  list: (signal) => respond(() => db().roles.map(toRole), { signal }),
  create: (input) =>
    respond(() => {
      checkName(input.name);
      const role: RoleRecord = { ...input, id: newId("role"), version: 1, isDefault: false, locked: [], usesCrm: true, people: 0 };
      db().roles.push(role);
      addAudit({ area: "role", record: { id: role.id, label: role.name }, action: "Role added" });
      return toRole(role);
    }, write),
  save: (id, { version, ...input }) =>
    respond(() => {
      const role = mustFind(db().roles, id, "this role");
      checkVersion(role, version);
      checkName(input.name, id);
      if (role.locked.some((key) => !input.permissions.includes(key))) throw invalid(`${role.name} always keeps role management.`);
      const added = input.permissions.filter((key) => !role.permissions.includes(key));
      const removed = role.permissions.filter((key) => !input.permissions.includes(key));
      const record = { id, label: input.name };
      if (added.length) addAudit({ area: "role", record, action: "Turned on", after: describe(added) });
      if (removed.length) addAudit({ area: "role", record, action: "Turned off", after: describe(removed) });
      if (input.name !== role.name) addAudit({ area: "role", record, action: "Name", before: role.name, after: input.name });
      Object.assign(role, input, { version: version + 1 });
      return toRole(role);
    }, write),
  remove: (id) =>
    respond(() => {
      const role = mustFind(db().roles, id, "this role");
      if (role.isDefault) throw invalid("This role comes with the system and cannot be deleted.");
      const people = db().staff.filter((staff) => staff.roleId === id).length;
      if (people) throw invalid(`${people === 1 ? "1 person still has" : `${people} people still have`} this role. Give them another one first.`);
      db().roles = db().roles.filter((item) => item !== role);
      addAudit({ area: "role", record: { id, label: role.name }, action: "Role deleted" });
      return undefined;
    }, write),
};

/** The real log is one table. Here the bookings and requests already keep theirs, so the two are joined. */
function auditRows(): AuditRow[] {
  return [
    ...db().audit,
    ...db().bookings.flatMap((booking) => booking.history.map((entry) => ({ ...entry, area: "booking" as const, record: { id: booking.id, label: `${codeOf(booking)}, ${booking.traveller.name}` } }))),
    ...db().requests.flatMap((request) => request.history.map((entry) => ({ ...entry, area: "request" as const, record: { id: request.id, label: request.schoolName } }))),
  ].filter((row) => row.at <= now() || Date.parse(row.at) <= Date.parse(now()));
}

export const auditMock: AdminApi["audit"] = {
  list: (params, signal) =>
    respond(
      () =>
        listRows(auditRows(), params, {
          search: (row) => [row.record.label, row.action, row.reason],
          filters: { person: (row, value) => row.by === value, area: (row, value) => row.area === value, record: (row, value) => row.record.id === value },
          sorts: { at: (row) => row.at },
          defaultSort: "-at",
          date: (row) => cairoDate(new Date(row.at)),
        }),
      { signal },
    ),
  people: (signal) => respond(() => [...new Set([...db().staff.map((staff) => staff.name), "TripIt"])], { signal }),
};
