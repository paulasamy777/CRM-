import { eq, sql } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import { readBoardingCode, type Scan } from "@/lib/api/schemas/field";
import { db } from "@/server/db";
import { runJobs } from "@/server/jobs";
import { auditLog, bookings, families, trips } from "@/server/schema";
import * as whatsapp from "@/server/whatsapp";
import { website } from "../../v1/tests/website";
import { failsWith, MANAGER, signInAs, url, useRealApi } from "./browser";

const FAYOUM = "trp-fayoum-desert-escape";
const [ALI, LAILA] = ["bkg-10450", "bkg-10451"]; // Fayoum, confirmed
const HELD = "bkg-10462"; // Fayoum, waits for a guardian
const image = (last: number) => new File([new Uint8Array([0xff, 0xd8, 0xff, last])], "photo.jpg", { type: "image/jpeg" });
const scan = (id: string, changes: Partial<Scan> = {}): Scan => ({ id: `scan-${id}-000`, bookingId: ALI, stop: "Going", present: true, at: "2026-12-20T06:00:00.000Z", ...changes });

it("reads the QR code of a boarding pass, and no other", () => {
  expect(readBoardingCode("tripit:board:TP-10450")).toBe("TP-10450");
  expect(readBoardingCode("https://example.com/TP-10450")).toBeNull();
});

describe.skipIf(!url)("the trip day", () => {
  useRealApi();
  let sent: { phone: string; text: string }[] = [];
  beforeEach(() => {
    sent = [];
    vi.spyOn(whatsapp, "sendWhatsApp").mockImplementation(async (phone, text) => void sent.push({ phone, text }));
  });

  it("gives a trip manager only the trips that are theirs", async () => {
    const all = (await api.field.trips()).map((trip) => trip.id);
    expect(all).toContain(FAYOUM);
    await signInAs(MANAGER);
    const own = await api.field.trips();
    expect(own.length).toBeLessThan(all.length);
    const foreign = all.find((id) => !own.some((trip) => trip.id === id))!;
    await expect(api.field.roster(foreign)).rejects.toEqual(failsWith(404));
    await expect(api.field.sendScans(foreign, [])).rejects.toEqual(failsWith(404));
    await expect(api.field.album(foreign)).rejects.toEqual(failsWith(404));
  });

  it("lists everyone who paid, with who to call and where they sit", async () => {
    const { trip, travellers } = await api.field.roster(FAYOUM);
    expect(travellers).toHaveLength(trip.travellers);
    expect(travellers.find((person) => person.id === ALI)).toMatchObject({ code: "TP-10450", bus: expect.stringContaining("seat"), emergency: { phone: expect.any(String) }, photoConsent: false });
    expect(travellers.some((person) => person.id === HELD)).toBe(false);
    expect((await PDFDocument.load(await (await api.field.sheet(FAYOUM)).arrayBuffer())).getPageCount()).toBeGreaterThan(1);
  });

  it("takes scans in any order and more than once, and the latest one wins", async () => {
    const batch = [scan("b", { present: false, at: "2026-12-20T06:05:00.000Z" }), scan("a"), scan("c", { bookingId: LAILA }), scan("d", { bookingId: HELD })];
    const first = await api.field.sendScans(FAYOUM, batch);
    expect(first.refused).toEqual([{ id: "scan-d-000", reason: "This traveller is not on this trip any more." }]);
    expect(first.scans.map(({ bookingId, present }) => [bookingId, present]).toSorted()).toEqual([[ALI, false], [LAILA, true]]);
    expect(await api.field.sendScans(FAYOUM, batch)).toEqual(first);
    // A clock that runs ahead does not lock the traveller.
    await api.field.sendScans(FAYOUM, [scan("e", { at: "2999-01-01T00:00:00.000Z" })]);
    expect(Date.parse((await api.field.roster(FAYOUM)).scans.find((item) => item.bookingId === ALI)!.at)).toBeLessThan(Date.now() + 120_000);
  });

  it("writes to every family once, also when the phone sends it again", async () => {
    // Two children of one family.
    const [{ familyId }] = await db().select({ familyId: bookings.familyId }).from(bookings).where(eq(bookings.id, ALI));
    await db().update(bookings).set({ familyId }).where(eq(bookings.id, LAILA));
    const [{ count }] = await db().select({ count: sql<number>`count(distinct ${bookings.familyId})::int` }).from(bookings).where(sql`${bookings.tripId} = ${FAYOUM} and ${bookings.status} = 'confirmed'`);
    expect(await api.field.sendArrival(FAYOUM, { id: "arrival-1", kind: "arrived", text: "", isPublic: false })).toMatchObject([{ title: "Arrived safely", body: "Everyone on Fayoum Desert Escape arrived safely.", waiting: count, sent: 0 }]);
    await api.field.sendArrival(FAYOUM, { id: "arrival-1", kind: "arrived", text: "", isPublic: false });
    while (await runJobs());
    expect(sent).toHaveLength(count);
    expect(await api.field.arrivals(FAYOUM)).toMatchObject([{ sent: count, waiting: 0, failed: 0 }]);
    expect(await db().select().from(auditLog).where(eq(auditLog.action, "Message to all families"))).toHaveLength(1);

    await expect(api.field.sendArrival(FAYOUM, { id: "arrival-2", kind: "custom", text: "", isPublic: true })).rejects.toEqual(failsWith(422));
    await api.field.sendArrival(FAYOUM, { id: "arrival-2", kind: "custom", text: "Lunch by the lake", isPublic: true });
    // The trip page is for everyone, so it never says when a group arrived.
    const [{ slug }] = await db().select({ slug: trips.slug }).from(trips).where(eq(trips.id, FAYOUM));
    const updates = (await website.get(`/trips/${slug}`)).body.updates.map((update: { body: string }) => update.body);
    expect(updates).toContain("Lunch by the lake");
    expect(updates).not.toContain("Everyone on Fayoum Desert Escape arrived safely.");
  });

  it("shows a photo to other families only when everyone in it agreed", async () => {
    await expect(api.field.addPhoto(FAYOUM, { id: "photo-001", file: image(1), blurred: image(2), bookingIds: ["bkg-1"] })).rejects.toEqual(failsWith(422));
    await api.field.addPhoto(FAYOUM, { id: "photo-001", file: image(1), blurred: image(2), bookingIds: [ALI] });
    expect(await api.field.addPhoto(FAYOUM, { id: "photo-001", file: image(1), blurred: image(2), bookingIds: [ALI] })).toHaveLength(1);

    const login = async (booking: string) => {
      const [{ email }] = await db().select({ email: families.email }).from(families).innerJoin(bookings, eq(bookings.familyId, families.id)).where(eq(bookings.id, booking));
      return (await website.post("/auth/login", { identifier: email, password: "a-demo-password" })).body.token as string;
    };
    const [ali, laila] = [await login(ALI), await login(LAILA)];
    const see = async (booking: string, token: string) => (await website.get(`/me/trips/${booking}/moments`, { token })).body;
    expect(await see(ALI, ali)).toMatchObject({ photoConsent: false, photos: [{ id: "photo-001", consent: true, alt: "Photo from Fayoum Desert Escape" }] });
    const hidden = (await see(LAILA, laila)).photos[0];
    expect(hidden).toMatchObject({ consent: false, url: expect.stringMatching(/^http.+signature=/) });
    expect((await website.get(`/me/trips/${ALI}/moments`, { token: laila })).status).toBe(404);
    expect((await website.put(`/me/trips/${ALI}/photo-consent`, { consent: true }, { token: laila })).status).toBe(404);

    expect((await website.put(`/me/trips/${ALI}/photo-consent`, { consent: true }, { token: ali })).body.photoConsent).toBe(true);
    const shown = (await see(LAILA, laila)).photos[0];
    expect(shown.consent).toBe(true);
    expect(shown.url.split("?")[0]).not.toBe(hidden.url.split("?")[0]);
    // Laila did not agree, and now she is in the photo too.
    await api.field.tagPhoto(FAYOUM, "photo-001", [ALI, LAILA]);
    expect((await see(ALI, ali)).photos[0].consent).toBe(false);
    expect(await api.field.removePhoto(FAYOUM, "photo-001")).toEqual([]);
  });
});
