import { verify } from "@node-rs/argon2";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db, pool } from "./db";
import { auditLog, roles, staffUsers, trips } from "./schema";
import { start } from "./start";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("the database", () => {
  beforeAll(() => {
    vi.stubEnv("DATABASE_URL", url);
  });
  beforeEach(async () => {
    for (const name of ["DEMO_PASSWORD", "FIRST_ADMIN_EMAIL", "FIRST_ADMIN_PASSWORD"]) vi.stubEnv(name, "");
    await pool().query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public");
  });
  afterAll(async () => {
    await pool().end();
    vi.unstubAllEnvs();
  });

  it("starts with the five default roles and nobody in them", async () => {
    await start();
    const rows = await db().select().from(roles).orderBy(roles.position);
    expect(rows.map(({ name, scope, usesCrm }) => [name, scope, usesCrm])).toEqual([
      ["Admin", "all", true],
      ["Staff", "all", true],
      ["Trip manager", "assigned", true],
      ["School coordinator", "school", false],
      ["Family", "own", false],
    ]);
    expect(await db().select().from(staffUsers)).toEqual([]);
  });

  it("keeps a role that was edited when it starts again, also two at a time", async () => {
    await start();
    await db().update(roles).set({ name: "Office" }).where(eq(roles.id, "role-staff"));
    await Promise.all([start(), start()]);
    const names = (await db().select({ name: roles.name }).from(roles)).map(({ name }) => name);
    expect(names).toHaveLength(5);
    expect(names).toContain("Office");
  });

  it("adds the first Admin once, and keeps no password that can be read", async () => {
    vi.stubEnv("FIRST_ADMIN_EMAIL", "Owner@Example.com");
    vi.stubEnv("FIRST_ADMIN_PASSWORD", "first-password");
    await start();
    vi.stubEnv("FIRST_ADMIN_EMAIL", "second@example.com");
    await start();
    const people = await db().select().from(staffUsers);
    expect(people).toMatchObject([{ email: "owner@example.com", roleId: "role-admin", status: "active" }]);
    expect(people[0].passwordHash).not.toContain("first-password");
    expect(await verify(people[0].passwordHash!, "first-password")).toBe(true);
  });

  it("adds demo people and trips only when it is asked to", async () => {
    vi.stubEnv("DEMO_PASSWORD", "a-demo-password");
    await start();
    expect(await db().select().from(staffUsers)).toHaveLength(6);
    expect(await db().select().from(trips)).toHaveLength(8);
  });

  it("refuses two roles with one name, and a role that somebody still has", async () => {
    vi.stubEnv("DEMO_PASSWORD", "a-demo-password");
    await start();
    await expect(db().insert(roles).values({ id: "role-x", name: "ADMIN", scope: "all", permissions: [] })).rejects.toThrow();
    await expect(db().delete(roles).where(eq(roles.id, "role-staff"))).rejects.toThrow();
  });

  it("does not start with half of the first Admin", async () => {
    vi.stubEnv("FIRST_ADMIN_EMAIL", "owner@example.com");
    await expect(start()).rejects.toThrow("together");
  });

  it("refuses an email in capitals, and a trip that ends before it starts", async () => {
    vi.stubEnv("DEMO_PASSWORD", "a-demo-password");
    await start();
    await expect(db().insert(staffUsers).values({ id: "x", name: "X", email: "X@example.com", roleId: "role-staff", status: "invited" })).rejects.toThrow();
    await expect(db().update(trips).set({ startDate: "2027-01-02", endDate: "2027-01-01" })).rejects.toThrow();
  });

  it("never changes or deletes a line of the audit log", async () => {
    await start();
    await db().insert(auditLog).values({ by: "TripIt", area: "trip", recordId: "x", recordLabel: "A trip", action: "Status" });
    await expect(db().update(auditLog).set({ by: "Someone" })).rejects.toThrow();
    await expect(db().delete(auditLog)).rejects.toThrow();
    await expect(pool().query("truncate audit_log")).rejects.toThrow("cannot be changed");
    expect(await db().select().from(auditLog)).toHaveLength(1);
  });
});
