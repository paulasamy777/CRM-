import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import { addDays, cairoDate } from "@/lib/dates";
import { db } from "@/server/db";
import { jobs, messages, trips } from "@/server/schema";
import { GET as openFile } from "../../files/[id]/route";
import { failsWith, MANAGER, signInAs, url, useRealApi } from "./browser";

const FAYOUM = "trp-fayoum-desert-escape";
const SIWA = "trp-siwa-oasis-weekend";
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const png = (name = "photo.png") => new File([PNG], name, { type: "image/png" });
const pdf = () => new File(["%PDF-1.4 sample"], "terms.pdf", { type: "application/pdf" });
const open = (link: string) => {
  const target = new URL(link, "http://crm.test");
  return openFile(new Request(target), { params: Promise.resolve({ id: target.pathname.split("/").at(-1)! }) });
};

describe.skipIf(!url)("trips", () => {
  useRealApi();

  it("goes from nothing to published, and says what is missing on the way", async () => {
    const start = addDays(cairoDate(), 90);
    const { id } = await api.trips.create({ name: "Fayoum Desert Escape", destination: "Fayoum", startDate: start, endDate: addDays(start, 1) });
    let trip = await api.trips.get(id);
    expect(trip.missing.length).toBeGreaterThan(5);
    await expect(api.trips.setStatus(id, { version: trip.version, action: "publish" })).rejects.toEqual(failsWith(422, "Some sections are not finished yet."));

    const photo = await api.trips.uploadPhoto(id, png());
    trip = await api.trips.save(id, "basics", { version: trip.version, values: { description: "Two days in the desert.", photos: [{ ...photo, alt: "Dunes", url: "https://evil.example/x.png" }] } });
    expect(trip.basics.photos[0].url).toBe(photo.url);
    trip = await api.trips.save(id, "itinerary", { version: trip.version, values: { days: trip.itinerary.days.map((day, index) => ({ ...day, title: `Day ${index + 1}` })) } });
    trip = await api.trips.save(id, "pricing", { version: trip.version, values: { price: 500_000, refundTiers: [{ minDays: 0, percent: 0 }] } });
    trip = await api.trips.save(id, "visibility", { version: trip.version, values: { seats: 20, bookingClosesAt: `${addDays(start, -10)}T20:00:00+02:00` } });
    expect(trip.missing).toEqual([]);
    trip = await api.trips.setStatus(id, { version: trip.version, action: "publish" });
    // Another trip has this name, so the address gets a number.
    expect(trip.siteUrl).toBe("http://localhost:3001/trips/fayoum-desert-escape-2");
    expect((await db().select().from(jobs)).at(-1)?.payload).toEqual({ tags: ["trips", "site", "trip:fayoum-desert-escape-2"] });

    await expect(api.trips.save(id, "basics", { version: trip.version, values: { description: "" } })).rejects.toEqual(failsWith(422, "Write a short description."));
  });

  it("keeps the plan equal to the price, and writes the change down", async () => {
    const before = await api.trips.get(FAYOUM);
    const after = await api.trips.save(FAYOUM, "pricing", { version: before.version, values: { price: 1_500_000 } });
    expect(after.payments.installments.map((item) => item.value)).toEqual([500_000, 475_000, 525_000]);
    expect((await api.audit.list({ filters: { record: [FAYOUM] } })).rows[0]).toMatchObject({ action: "Price", before: "EGP 14,500", after: "EGP 15,000" });
    await expect(api.trips.save(FAYOUM, "pricing", { version: before.version, values: { price: 1 } })).rejects.toEqual(failsWith(409));
  });

  it("refuses what cannot be", async () => {
    const { version, seatsBooked } = await api.trips.get(FAYOUM);
    await expect(api.trips.save(FAYOUM, "visibility", { version, values: { seats: seatsBooked - 1 } })).rejects.toEqual(failsWith(422, `${seatsBooked} seats are already booked.`));
    await expect(api.trips.save(FAYOUM, "visibility", { version, values: { code: "NILE27" } })).rejects.toEqual(failsWith(422, "Another school uses the code NILE27."));
    await expect(api.trips.save(FAYOUM, "basics", { version, values: { manager: { id: "usr-nobody", name: "X" } } })).rejects.toEqual(failsWith(404));
    await expect(api.trips.save(FAYOUM, "payments", { version, values: { siblingDiscount: { kind: "percent", value: 120 } } })).rejects.toEqual(failsWith(422));
    await expect(api.trips.setStatus(FAYOUM, { version, action: "restore" })).rejects.toEqual(failsWith(422));
  });

  it("opens a school trip with the code of the school, and closes it for everyone else", async () => {
    let trip = await api.trips.get(SIWA);
    trip = await api.trips.save(SIWA, "visibility", { version: trip.version, values: { audience: "school", school: { id: "sch-nile", name: "made up" } } });
    expect(trip.visibility).toMatchObject({ school: { name: "Nile Valley School" }, code: "NILE27", privateLink: "http://localhost:3001/trips/siwa-oasis-weekend?school=NILE27" });
    trip = await api.trips.save(SIWA, "visibility", { version: trip.version, values: { audience: "public", school: null, code: null } });
    expect(trip.visibility).toMatchObject({ school: null, code: null, privateLink: null });
  });

  it("takes real photos and PDFs only, and private files need a fresh link", async () => {
    await expect(api.trips.uploadPhoto(SIWA, new File(["<svg onload=alert(1)>"], "x.png", { type: "image/png" }))).rejects.toEqual(failsWith(422));
    const photo = await api.trips.uploadPhoto(SIWA, png());
    const shown = await open(photo.url);
    expect([shown.status, shown.headers.get("content-type")]).toEqual([200, "image/png"]);

    const trip = await api.trips.uploadTerms(SIWA, { version: 1, file: pdf() });
    expect(trip.documents.schoolTerms).toMatchObject({ version: "1", fileName: "terms.pdf" });
    const { url: link } = await api.trips.termsUrl(SIWA, "school");
    expect((await open(link)).status).toBe(200);
    expect((await open(link.replace(/expires=\d+/, "expires=99999999999"))).status).toBe(403);
    expect((await open(link.split("?")[0])).status).toBe(403);
  });

  describe("for someone who only sees their own trips", () => {
    beforeEach(() => signInAs(MANAGER));
    it("hides the others and refuses changes", async () => {
      const names = (await api.trips.list({})).rows.map((row) => row.name);
      expect(names).toContain("Fayoum Desert Escape");
      expect(names).not.toContain("Ras Sudr Seniors");
      await expect(api.trips.get("trp-ras-sudr-seniors")).rejects.toEqual(failsWith(404));
      await expect(api.trips.save(FAYOUM, "pricing", { version: 1, values: { price: 1 } })).rejects.toEqual(failsWith(403));
    });
  });
});

describe.skipIf(!url)("schools, content and settings", () => {
  useRealApi();

  it("adds a school once, and leaves the trips it already has alone", async () => {
    const input = { name: "Cedar School", code: "cedar27", coordinators: [{ name: "Omar", email: "omar@cedar.example", phone: "+201000000190" }] };
    const { id } = await api.directory.createSchool(input);
    expect((await api.directory.school(id)).code).toBe("CEDAR27");
    await expect(api.directory.createSchool({ ...input, code: "OTHER27" })).rejects.toEqual(failsWith(422, "Cedar School is already in the list."));
    await expect(api.directory.createSchool({ ...input, name: "Cedar 2" })).rejects.toEqual(failsWith(422, "Another school uses the code CEDAR27."));
    await api.directory.saveSchool("sch-riverside", { version: 1, code: "RIVER28" });
    const [trip] = await db().select().from(trips).where(eq(trips.id, FAYOUM));
    expect(trip.code).toBe("RIVERSIDE27");
    await expect(api.directory.saveSchool("sch-riverside", { version: 1, name: "X" })).rejects.toEqual(failsWith(409));
  });

  it("saves one part of the content and tells the website", async () => {
    const before = await api.content.get();
    const photo = await api.content.uploadPhoto(png());
    const after = await api.content.save({ version: before.version, gallery: [{ ...photo, alt: "A beach" }] });
    expect(after.gallery).toEqual([{ ...photo, alt: "A beach" }]);
    expect(after.faq).toEqual(before.faq);
    await expect(api.content.save({ version: before.version, stats: [] })).rejects.toEqual(failsWith(409));
    await expect(api.content.save({ version: after.version, films: [{ ...before.films[0], url: "javascript:alert(1)" }] })).rejects.toEqual(failsWith(422));
    expect((await db().select().from(jobs)).at(-1)?.payload).toEqual({ tags: ["site"] });
  });

  it("saves settings, messages and prices with what they were before", async () => {
    const settings = await api.settings.get();
    await api.settings.save({ version: settings.version, retentionDays: 14 });
    await expect(api.settings.save({ version: settings.version + 1, payments: { ...settings.payments, methods: { card: false, instapay: false, cash: false } } })).rejects.toEqual(failsWith(422));
    await expect(api.settings.saveTemplate("tpl-id", { version: 1, subject: null, body: "Hi {bookr_name}" })).rejects.toEqual(failsWith(422, "{bookr_name} is not a field of this message."));
    expect((await api.settings.saveTemplate("tpl-id", { version: 1, subject: null, body: "Hi {booker_name}" })).version).toBe(2);
    const rule = await api.settings.createRule({ destination: "Siwa", days: 3, minSize: null, maxSize: null, price: 900_000 });
    await api.settings.saveRule(rule.id, { version: 1, status: "paused" });
    const estimates = await api.settings.estimates();
    await api.settings.saveAdjustments({ ...estimates.adjustments, version: estimates.version, peak: 10 });
    const { rows } = await api.audit.list({ filters: { area: ["settings"] }, pageSize: 5 });
    expect(rows.map((row) => row.action)).toEqual(["Adjustments", "Siwa", "Rule added", "ID reminder", "Changed"]);
  });

  it("tells every family with a seat about new dates, once", async () => {
    const trip = await api.trips.get("trp-fayoum-desert-escape");
    const saved = await api.trips.save(trip.id, "basics", { version: trip.version, values: { startDate: addDays(trip.basics.startDate, 7), endDate: addDays(trip.basics.endDate, 7), departureTime: "06:30" } });
    expect(saved.basics.departureTime).toBe("06:30");
    const rows = await db().select().from(messages).where(eq(messages.name, "New trip dates"));
    expect(rows).toHaveLength(trip.seatsBooked);
    expect(rows[0].body).toMatch(/has new dates: \d/);
    await api.trips.save(trip.id, "basics", { version: saved.version, values: { name: "Fayoum" } });
    expect(await db().select().from(messages).where(eq(messages.name, "New trip dates"))).toHaveLength(trip.seatsBooked);
  });
});
