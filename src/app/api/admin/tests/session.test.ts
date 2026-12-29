import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import { db, pool } from "@/server/db";
import { staffSessions, staffUsers } from "@/server/schema";
import * as login from "../auth/login/route";
import { ADMIN, currentCookies, failsWith, MANAGER, PASSWORD, signInAs, STAFF, url, useBrowser, useRealApi } from "./browser";

describe.skipIf(!url)("staff sign-in", () => {
  useRealApi();

  it("gives the person, the permissions and the scope", async () => {
    expect(await api.session.me()).toMatchObject({ user: { name: "Mariam Adel", roleName: "Admin" }, scope: "all" });
    await signInAs(MANAGER);
    const manager = await api.session.me();
    expect(manager).toMatchObject({ scope: "assigned" });
    expect(manager.permissions).not.toContain("team.manage");
  });

  it("does not mind capitals and spaces in the email", async () => {
    await signInAs(" Staff@Example.com ");
    expect((await api.session.me()).user.name).toBe("Karim Fouad");
  });

  it("says the same for a wrong password, an unknown email and a person without access", async () => {
    await db().update(staffUsers).set({ status: "inactive" }).where(eq(staffUsers.email, STAFF));
    for (const [email, password] of [[ADMIN, "wrong"], ["nobody@example.com", PASSWORD], [STAFF, PASSWORD]]) {
      await expect(signInAs(email, password)).rejects.toEqual(failsWith(422, "The email or password is not right."));
    }
  });

  it("stops after too many tries, also with the right password, and only for that person", async () => {
    for (let i = 0; i < 10; i++) await signInAs(ADMIN, "wrong").catch(() => undefined);
    await expect(signInAs(ADMIN)).rejects.toMatchObject({ status: 429, retryAfter: expect.any(Number) });
    await signInAs(STAFF);
  });

  it("counts tries that come at the same moment", async () => {
    const tries = await Promise.allSettled(Array.from({ length: 15 }, () => api.session.signIn({ email: STAFF, password: "wrong" })));
    expect(tries.filter((item) => item.status === "rejected" && item.reason.status === 429)).toHaveLength(5);
  });

  it("ends the session on sign-out, so an old cookie is worth nothing", async () => {
    const old = currentCookies();
    await api.session.signOut();
    expect(currentCookies()).toEqual({});
    useBrowser(old);
    await expect(api.session.me()).rejects.toEqual(failsWith(401));
  });

  it("ends a session that is too old, and one of a person who lost access", async () => {
    await db().update(staffUsers).set({ status: "inactive" }).where(eq(staffUsers.email, ADMIN));
    await expect(api.session.me()).rejects.toEqual(failsWith(401));
    await db().update(staffUsers).set({ status: "active" }).where(eq(staffUsers.email, ADMIN));
    await db().update(staffSessions).set({ expiresAt: sql`now() - interval '1 second'` });
    await expect(api.session.me()).rejects.toEqual(failsWith(401));
  });

  it("refuses a write without the CSRF token, and a call from another site", async () => {
    useBrowser({ ...currentCookies(), tripit_csrf: "made-up" });
    await expect(api.session.savePreferences({ theme: "dark" })).rejects.toEqual(failsWith(403));
    const response = await login.POST(new Request("http://crm.test/", { method: "POST", headers: { "sec-fetch-site": "cross-site" } }), { params: Promise.resolve({}) });
    expect(response.status).toBe(403);
  });

  it("refuses a body that is not JSON, not complete or too large", async () => {
    const post = (body: string, type = "application/json") => login.POST(new Request("http://crm.test/", { method: "POST", headers: { "content-type": type }, body }), { params: Promise.resolve({}) });
    for (const response of [await post("{"), await post("{}"), await post("{}", "text/plain"), await post(`"${"x".repeat(1_100_000)}"`)]) expect(response.status).toBe(422);
  });

  it("keeps no token or password that can be read", async () => {
    const { rows } = await pool().query("select s::text || u::text as text from staff_sessions s, staff_users u");
    const stored = JSON.stringify(rows);
    for (const secret of [...Object.values(currentCookies()), PASSWORD]) expect(stored).not.toContain(secret);
  });

  it("keeps preferences, and changes only the tables that are named", async () => {
    const table = { layout: null, widths: { name: 200 } };
    await api.session.savePreferences({ theme: "dark", tables: { bookings: table } });
    await api.session.savePreferences({ tables: { trips: table } });
    expect((await api.session.me()).preferences).toMatchObject({ theme: "dark", density: "comfortable", tables: { bookings: table, trips: table } });
  });
});
