import { describe, expect, it } from "vitest";
import { MANAGER, signInAs, currentCookies, url, useRealApi, type RouteFiles } from "./browser";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const callsOf = (files: Record<string, unknown>) => Object.entries(files as RouteFiles).flatMap(([file, handlers]) => METHODS.filter((method) => handlers[method]).map((method) => ({ name: `${method} ${file.replace("../", "/").replace("/route.ts", "")}`, handler: handlers[method], method })));
const admin = callsOf(import.meta.glob("../**/route.ts", { eager: true }));
const website = callsOf(import.meta.glob("../../v1/**/route.ts", { eager: true }));

/** Works without signing in. Anything new that is not on this list has to refuse strangers. */
const OPEN = /\/(auth|site|trips|plan-requests|quotes|sign|payments)(\/|$)/;
const params = { params: Promise.resolve({ id: "x", kind: "bookings", photoId: "x", unitId: "x", section: "basics", side: "front", token: "x", slug: "x", key: "x" }) };
const call = ({ handler, method }: (typeof admin)[number], headers: Record<string, string> = {}) => handler(new Request("http://crm.test/api", { method, headers: { "Content-Type": "application/json", ...headers }, body: method === "GET" ? undefined : "{}" }), params);

describe.skipIf(!url)("every call checks who is asking (RBAC-01)", () => {
  useRealApi();

  it("answers 401 to someone who is not signed in", async () => {
    const closed = admin.filter(({ name }) => !/\/auth\//.test(name));
    expect(closed.length).toBeGreaterThan(80);
    for (const item of closed) expect([item.name, (await call(item)).status]).toEqual([item.name, 401]);
    for (const item of website.filter(({ name }) => /\/v1\/(me|bookings)/.test(name))) expect([item.name, (await call(item)).status]).toEqual([item.name, 401]);
  });

  it("knows every call that is open on purpose", () => {
    expect(website.filter(({ name }) => !/\/v1\/(me|bookings)/.test(name) && !OPEN.test(name)).map(({ name }) => name)).toEqual([]);
  });

  it("refuses every change without the CSRF token, also with a good session (ENG-01)", async () => {
    await signInAs(MANAGER);
    const cookie = Object.entries(currentCookies()).map(([name, value]) => `${name}=${value}`).join("; ");
    for (const item of admin.filter(({ name, method }) => method !== "GET" && !/\/auth\/(login|forgot-password|set-password)/.test(name))) expect([item.name, (await call(item, { cookie })).status]).toEqual([item.name, 403]);
  });
});
