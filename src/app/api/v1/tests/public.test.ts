import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import { addDays, cairoDate } from "@/lib/dates";
import { proxy } from "@/proxy";
import { db } from "@/server/db";
import { runJobs } from "@/server/jobs";
import { jobs, trips } from "@/server/schema";
import { url, useRealApi } from "../../admin/tests/browser";
import { website } from "./website";

const FAYOUM = "fayoum-desert-escape";
const SOKHNA = "sokhna-sea-days";
interface Summary { slug: string; bookingState: string; coverImage: { src: string }; seats: { soldOut: boolean; left: number | null }; priceUnit: string }

describe.skipIf(!url)("what the website shows", () => {
  useRealApi();
  const slugs = async (query = "") => (await website.get<Summary[]>(`/trips${query}`)).body.map((trip) => trip.slug);

  it("lists public trips, and adds the ones of a school for its code", async () => {
    const open = await slugs();
    expect(open).toContain(SOKHNA);
    for (const hidden of [FAYOUM, "siwa-oasis-weekend", "fayoum-autumn-camp"]) expect(open).not.toContain(hidden);
    expect(await slugs("?school=riverside27")).toEqual(expect.arrayContaining([SOKHNA, FAYOUM]));
    expect(await slugs("?school=NOPE")).toEqual(open);
  });

  it("resolves a school code, and says so when it is wrong", async () => {
    expect((await website.post("/trips/resolve-code", { code: " riverside27 " })).body).toEqual({ slug: FAYOUM, schoolId: "sch-riverside", schoolName: "Riverside International School" });
    expect(await website.post("/trips/resolve-code", { code: "NOPE99" })).toMatchObject({ status: 404, body: { error: { code: "invalid_code" } } });
    expect((await website.post("/trips/resolve-code", { code: "OASIS27" })).body).toMatchObject({ error: { message: "Your school has no trips open right now." } });
  });

  it("gives one trip without anything a family should not see", async () => {
    const { body } = await website.get<Record<string, unknown>>(`/trips/${SOKHNA}`);
    expect(body).toMatchObject({ price: 1_190_000, priceUnit: "per_person", paymentOptions: { payInFull: true, deposit: true }, plans: [{ deposit: 400_000, installments: [{ amount: 395_000 }, { amount: 395_000 }] }] });
    expect(JSON.stringify(body)).not.toMatch(/cardFee|collected|manager|privateLink/);
    expect((await website.get("/trips/siwa-oasis-weekend")).status).toBe(404);
  });

  it("puts installments that are already due into the first payment", async () => {
    const { body } = await website.get<{ plans: { deposit: number; installments: { amount: number }[] }[] }>(`/trips/${FAYOUM}`);
    expect(body.plans[0].deposit).toBe(975_000);
    expect(body.plans[0].installments.map((item) => item.amount)).toEqual([475_000]);
  });

  it("says open, closing soon, closed and sold out", async () => {
    const state = async (changes: Partial<typeof trips.$inferInsert>) => {
      await db().update(trips).set(changes).where(eq(trips.slug, SOKHNA));
      return (await website.get<Summary>(`/trips/${SOKHNA}`)).body;
    };
    const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);
    expect(await state({ bookingClosesAt: inDays(20) })).toMatchObject({ bookingState: "open", seats: { soldOut: false } });
    expect((await state({ bookingClosesAt: inDays(3) })).bookingState).toBe("closing_soon");
    expect(await state({ seats: 1, showSpotsLeft: true })).toMatchObject({ bookingState: "sold_out", seats: { soldOut: true, left: 0 } });
    expect((await state({ bookingClosesAt: inDays(-1) })).bookingState).toBe("closed");
    expect((await state({ seats: 100, showSpotsLeft: false })).seats).toEqual({ soldOut: false, showSpotsLeft: false, left: null });
    await db().update(trips).set({ startDate: addDays(cairoDate(), -3), endDate: addDays(cairoDate(), -1) }).where(eq(trips.slug, SOKHNA));
    expect(await slugs()).not.toContain(SOKHNA);
  });

  it("shows a change from the CRM, and tells the website with a signature", async () => {
    const content = await api.content.get();
    await api.content.save({ version: content.version, contact: { ...content.contact, online: false, line: "Back on Sunday." } });
    expect((await website.get("/site")).body).toMatchObject({ online: false, contactLine: "Back on Sunday.", whatsappUrl: "https://wa.me/201000000000", wallet: { apple: false } });

    const secret = "a-shared-secret-of-32-characters!";
    vi.stubEnv("REVALIDATE_SECRET", secret);
    const calls: { url: string; init: RequestInit }[] = [];
    let status = 500;
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", async (target: URL | string, init: RequestInit) => {
      if (!String(target).includes("/api/revalidate")) return real(target, init);
      calls.push({ url: String(target), init });
      return new Response(null, { status });
    });
    await runJobs();
    // The website was down, so the call waits for its next try.
    expect(await db().select().from(jobs)).toMatchObject([{ tries: 1, error: "Error: The website answered 500" }]);
    status = 200;
    await db().update(jobs).set({ runAt: new Date(0) });
    await runJobs();
    expect(await db().select().from(jobs)).toEqual([]);
    const { init } = calls[1];
    const headers = new Headers(init.headers);
    const { createHmac } = await import("node:crypto");
    expect(headers.get("x-tripit-signature")).toBe(`sha256=${createHmac("sha256", secret).update(`${headers.get("x-tripit-timestamp")}.${init.body}`).digest("hex")}`);
    vi.stubGlobal("fetch", real);
  });
});

describe("calls from a browser", () => {
  const call = (origin: string, method = "OPTIONS") => proxy(new NextRequest("http://crm.test/api/v1/trips", { method, headers: { origin } }));
  it("are for the website only", () => {
    expect(call("http://localhost:3001").headers.get("access-control-allow-origin")).toBe("http://localhost:3001");
    expect(call("https://evil.example").headers.get("access-control-allow-origin")).toBeNull();
    expect(call("https://evil.example", "GET").headers.get("access-control-allow-origin")).toBeNull();
  });
});
