import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import { db } from "@/server/db";
import { auditLog, staffUsers, trips } from "@/server/schema";
import { failsWith, MANAGER, signInAs, STAFF, url, useBrowser, useRealApi } from "./browser";

const find = async (id: string) => (await api.roles.list()).find((role) => role.id === id)!;

describe.skipIf(!url)("roles", () => {
  useRealApi();

  it("checks the permission on every call", async () => {
    await signInAs(STAFF);
    const calls = [() => api.roles.list(), () => api.audit.list({}), () => api.audit.people(), () => api.roles.remove("role-staff"), () => api.roles.create({ name: "Mine", scope: "all", permissions: ["roles.manage"] })];
    for (const call of calls) await expect(call()).rejects.toEqual(failsWith(403));
    useBrowser({});
    for (const call of calls) await expect(call()).rejects.toEqual(failsWith(401));
  });

  it("takes effect on the next call, and is in the audit log", async () => {
    const staff = await find("role-staff");
    await api.roles.save(staff.id, { version: staff.version, name: "Staff", scope: "all", permissions: [...staff.permissions, "audit.view"] });
    await signInAs(STAFF);
    expect((await api.audit.list({})).rows[0]).toMatchObject({ by: "Mariam Adel", action: "Turned on", after: "Audit log: see" });
  });

  it("protects the defaults, the names and the Admin role", async () => {
    const admin = await find("role-admin");
    await expect(api.roles.save(admin.id, { ...admin, permissions: ["today.view"] })).rejects.toEqual(failsWith(422));
    await expect(api.roles.save(admin.id, { ...admin, scope: "assigned" })).rejects.toEqual(failsWith(422));
    await expect(api.roles.remove("role-staff")).rejects.toEqual(failsWith(422));
    await expect(api.roles.create({ name: "staff", scope: "all", permissions: [] })).rejects.toEqual(failsWith(422));
    const family = await find("role-family");
    await expect(api.roles.save(family.id, { ...family, permissions: ["today.view"] })).rejects.toEqual(failsWith(422));
    expect((await api.roles.save(family.id, { ...family, name: "Families" })).name).toBe("Families");
  });

  it("refuses an old version", async () => {
    const staff = await find("role-staff");
    await api.roles.save(staff.id, { ...staff, name: "Office" });
    await expect(api.roles.save(staff.id, { ...staff, name: "Desk" })).rejects.toEqual(failsWith(409));
  });

  it("deletes a role only when nobody has it", async () => {
    const created = await api.roles.create({ name: "Photographer", scope: "assigned", permissions: ["field.use"] });
    const give = (roleId: string) => db().update(staffUsers).set({ roleId }).where(eq(staffUsers.email, STAFF));
    await give(created.id);
    await expect(api.roles.remove(created.id)).rejects.toEqual(failsWith(422, "1 person still has this role. Give them another one first."));
    await give("role-staff");
    await api.roles.remove(created.id);
    expect(await api.roles.list()).toHaveLength(5);
  });
});

describe.skipIf(!url)("the audit log", () => {
  useRealApi();

  it("searches, filters, sorts and pages", async () => {
    for (const name of ["Guide 100%", "Photo-grapher", "Nurse"]) await api.roles.create({ name, scope: "all", permissions: [] });
    const labels = async (params: Parameters<typeof api.audit.list>[0]) => (await api.audit.list({ ...params, filters: { area: ["role"], ...params.filters } })).rows.map((row) => row.record.label);
    expect(await labels({})).toEqual(["Nurse", "Photo-grapher", "Guide 100%"]);
    expect(await labels({ sort: "at", page: 2, pageSize: 2 })).toEqual(["Nurse"]);
    expect(await labels({ q: "photogr" })).toEqual(["Photo-grapher"]);
    expect(await labels({ q: "%" })).toEqual(["Guide 100%"]);
    expect(await labels({ filters: { area: ["school"] } })).toEqual([]);
    expect(await labels({ filters: { person: ["Mariam Adel"] } })).toHaveLength(3);
    expect(await labels({ from: "2020-01-01", to: "2020-12-31" })).toEqual([]);
    expect(await api.audit.people()).toEqual(["Aya Mounir", "Dina Magdy", "Hany Rushdy", "Karim Fouad", "Mariam Adel", "Salma Nabil", "TripIt"]);
  });

  it("uses the day in Cairo", async () => {
    await db().insert(auditLog).values({ at: new Date("2026-01-31T22:30:00Z"), by: "TripIt", area: "trip", recordId: "x", recordLabel: "Late", action: "Status" });
    expect((await api.audit.list({ q: "Late", from: "2026-02-01", to: "2026-02-01" })).rowCount).toBe(1);
    expect((await api.audit.list({ q: "Late", from: "2026-01-31", to: "2026-01-31" })).rowCount).toBe(0);
  });

  it("shows someone with their own trips only those", async () => {
    const manager = await find("role-manager");
    await api.roles.save(manager.id, { ...manager, permissions: [...manager.permissions, "audit.view"] });
    for (const { id, name } of await db().select().from(trips)) await db().insert(auditLog).values({ by: "TripIt", area: "trip", recordId: id, recordLabel: name, action: "Status" });
    await signInAs(MANAGER);
    const labels = (await api.audit.list({ pageSize: 200 })).rows.map((row) => row.record.label);
    expect(labels).toContain("Sokhna Sea Days");
    // Karim runs that one.
    expect(labels).not.toContain("Ras Sudr Seniors");
  });
});
