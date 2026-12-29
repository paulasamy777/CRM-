import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import { db } from "@/server/db";
import * as mail from "@/server/mail";
import { auditLog, bookings, staffUsers } from "@/server/schema";
import { website } from "../../v1/tests/website";
import { failsWith, signInAs, STAFF, url, useBrowser, useRealApi } from "./browser";

const pdf = (text: string) => new File([`%PDF-1.4 ${text}`], "terms.pdf", { type: "application/pdf" });

describe.skipIf(!url)("a forgotten password, the TripIt terms and the extras", () => {
  useRealApi();
  let sent: { to: string; text: string }[] = [];
  beforeEach(() => {
    sent = [];
    vi.spyOn(mail, "sendMail").mockImplementation(async (message) => void sent.push(message));
  });
  const token = () => /#(\S+)/.exec(sent.at(-1)!.text)![1];

  it("sends a link that works once, and signs out every old session", async () => {
    const old = await signInAs(STAFF);
    await api.session.forgotPassword(" Staff@Example.com".trim());
    expect(sent).toMatchObject([{ to: STAFF }]);
    const link = token();
    await api.session.setPassword({ token: link, password: "a-new-password-1" });
    useBrowser(old);
    await expect(api.session.me()).rejects.toEqual(failsWith(401));
    await expect(signInAs(STAFF)).rejects.toEqual(failsWith(422));
    await signInAs(STAFF, "a-new-password-1");
    await expect(api.session.setPassword({ token: link, password: "another-password" })).rejects.toEqual(failsWith(422));
    expect(await db().select().from(auditLog).where(eq(auditLog.action, "New password"))).toHaveLength(1);
  });

  it("gives strangers and people without access the same answer, and no link", async () => {
    await db().update(staffUsers).set({ status: "inactive" }).where(eq(staffUsers.email, STAFF));
    await api.session.forgotPassword("nobody@example.com");
    await api.session.forgotPassword(STAFF);
    expect(sent).toEqual([]);
  });

  it("stops a link when access is taken away, and stops too many emails", async () => {
    await api.session.forgotPassword(STAFF);
    await db().update(staffUsers).set({ status: "inactive" }).where(eq(staffUsers.email, STAFF));
    await expect(api.session.setPassword({ token: token(), password: "a-new-password-1" })).rejects.toEqual(failsWith(422));
    for (let i = 0; i < 4; i++) await api.session.forgotPassword(STAFF);
    await expect(api.session.forgotPassword(STAFF)).rejects.toEqual(failsWith(429));
  });

  it("makes a new version of the terms, which families can open before they sign", async () => {
    const before = await api.settings.terms();
    await expect(api.settings.uploadTerms(new File(["no pdf"], "terms.pdf", { type: "application/pdf" }))).rejects.toEqual(failsWith(422));
    const after = await api.settings.uploadTerms(pdf("new"));
    expect(Number(after.terms!.version)).toBe(Number(before.terms!.version) + 1);
    const { terms } = (await website.get("/trips/sokhna-sea-days")).body;
    expect(terms).toEqual({ agency: { version: after.terms!.version, url: expect.stringContaining("/api/v1/trips/sokhna-sea-days/terms/agency") }, school: null });
    const { GET } = await import("../../v1/trips/[slug]/terms/[kind]/route");
    const open = (kind: string) => GET(new Request("http://crm.test"), { params: Promise.resolve({ slug: "sokhna-sea-days", kind }) });
    expect((await open("agency")).headers.get("location")).toContain("signature=");
    expect((await open("school")).status).toBe(404);
    // What was signed before keeps its version.
    const [signed] = await db().select({ version: bookings.termsVersion }).from(bookings).where(eq(bookings.id, "bkg-10450"));
    expect(signed.version).toBe(before.terms!.version);
  });

  it("changes the extras on the website and in a new quote", async () => {
    const { version, planExtras } = await api.settings.get();
    await expect(api.settings.save({ version, planExtras: [...planExtras, { id: "x", name: "quad BIKES", price: 100 }] })).rejects.toEqual(failsWith(422));
    await api.settings.save({ version, planExtras: [{ id: "camel", name: "Camel ride", price: 25_000 }] });
    expect((await website.get("/plan-requests/estimate-rules")).body.extras).toEqual([{ id: "camel", name: "Camel ride", perStudent: 25_000 }]);
    const { rows } = await api.requests.list({ page: 1, pageSize: 1 });
    expect((await api.requests.get(rows[0].id)).suggestion.extras).toMatchObject([{ name: "Camel ride", price: 25_000 }]);
  });
});
