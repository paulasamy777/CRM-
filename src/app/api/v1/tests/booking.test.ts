import { and, eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import type { Trip } from "@/lib/api/schemas/trip";
import { addDays, cairoDate } from "@/lib/dates";
import { expireHolds } from "@/server/bookings";
import { db } from "@/server/db";
import { runJobs } from "@/server/jobs";
import { bookings, families, jobs, schools, trips } from "@/server/schema";
import * as whatsapp from "@/server/whatsapp";
import { url, useRealApi } from "../../admin/tests/browser";
import { website } from "./website";

const SOKHNA = "sokhna-sea-days"; // public, no guardian
const FAYOUM = "fayoum-desert-escape"; // Riverside, needs a guardian
const PRICE = 1_190_000;

const person = (number: number, changes = {}) => ({
  fullName: `Omar Mostafa ${number}`,
  dateOfBirth: "2010-05-04",
  gender: "male",
  nationality: "Egyptian",
  idType: "national_id",
  idNumber: String(30_905_140_100_000 + number),
  email: "omar@example.com",
  school: null,
  grade: null,
  health: { dietary: "None", medical: "None", specialRequests: "" },
  emergencyContact: { name: "Hala Mostafa", mobile: "01001234567" },
  ...changes,
});
const input = (changes = {}) => ({ tripSlug: SOKHNA, schoolCode: null, travellers: [person(1)], addonIds: [], paymentOption: "deposit", planId: null, ...changes });

describe.skipIf(!url)("booking on the website", () => {
  useRealApi();
  let token = "";
  let sent: { phone: string; text: string }[] = [];
  const signUp = async (number: number) => (await website.post("/auth/signup", { firstName: "Hala", lastName: "Mostafa", email: `hala${number}@example.com`, phone: `0100000000${number}`, instagram: null, gender: "female", password: "a-good-password" })).body.token as string;
  const book = (changes = {}, as = token) => website.post("/bookings", input(changes), { token: as });
  const get = async (path: string, as = token) => (await website.get(path, { token: as })).body;
  const payments = (changes: Partial<Trip["payments"]>) => db().update(trips).set({ payments: sql`${trips.payments} || ${JSON.stringify(changes)}::jsonb` }).where(eq(trips.slug, SOKHNA));

  beforeEach(async () => {
    sent = [];
    vi.spyOn(whatsapp, "sendWhatsApp").mockImplementation(async (phone, text) => void sent.push({ phone, text }));
    token = await signUp(1);
  });

  it("holds a seat with the plan of the trip, and shows it to staff at once", async () => {
    const { status, body } = await book({ addonIds: [] });
    expect(status).toBe(200);
    expect(body).toMatchObject({ status: "held", code: expect.stringMatching(/^TP-\d+$/), totals: { total: PRICE, discount: 0, paid: 0, outstanding: PRICE }, permission: { status: "awaiting_booker" }, installments: [{ sequence: 1, amount: 400_000, status: "due", lateFee: 0 }, { amount: 395_000 }, { amount: 395_000 }], canManage: true });
    expect(Math.round((Date.parse(body.holdExpiresAt) - Date.now()) / 3_600_000)).toBe(24);
    const { rows } = await api.bookings.list({ q: body.code });
    expect(rows).toMatchObject([{ travellerName: "Omar Mostafa 1", bookerName: "Hala Mostafa", status: "held", permission: "awaiting_booker" }]);
    expect((await api.bookings.get(rows[0].id)).history).toMatchObject([{ action: "Booked on the website", by: "Hala Mostafa" }]);
    expect(await get("/me/trips")).toMatchObject([{ id: body.id }]);
    expect(await get(`/me/trips/${body.code}`)).toMatchObject({ id: body.id });
  });

  it("tells the website when a seat is taken and when it is free again", async () => {
    const told = async () => (await db().delete(jobs).where(eq(jobs.kind, "revalidate")).returning()).map((job) => job.payload.tags);
    await told();
    const { body } = await book();
    expect(await told()).toEqual([["trips", "site", `trip:${SOKHNA}`]]);
    await db().update(bookings).set({ holdExpiresAt: new Date(0) }).where(eq(bookings.id, body.travellers[0].id));
    await expireHolds();
    expect(await told()).toEqual([["trips", "site", `trip:${SOKHNA}`]]);
  });

  it("asks for an account, and keeps every family to its own bookings", async () => {
    expect((await website.post("/bookings", input())).status).toBe(401);
    const { body } = await book();
    const other = await signUp(2);
    expect(await get("/me/trips", other)).toEqual([]);
    for (const key of [body.id, body.code, body.travellers[0].id]) {
      expect((await website.get(`/me/trips/${key}`, { token: other })).status).toBe(404);
      expect((await website.get(`/bookings/${key}/review`, { token: other })).status).toBe(404);
      expect((await website.post(`/bookings/${key}/slip`, { fullName: "Some One", guardian: null }, { token: other })).status).toBe(404);
    }
  });

  it("refuses the same ID number on the same trip, also at the same moment", async () => {
    const other = await signUp(2);
    const both = await Promise.all([book(), book({}, other)]);
    expect(both.map((answer) => answer.status).toSorted()).toEqual([200, 409]);
    expect(both.find((answer) => answer.status === 409)!.body.error).toMatchObject({ code: "duplicate_student", fields: { "travellers.0.idNumber": expect.any(String) } });
    expect((await book({ travellers: [person(2), person(2)] })).body.error.fields).toHaveProperty(["travellers.1.idNumber"]);
  });

  it("never sells the last seat twice", async () => {
    await db().update(trips).set({ seats: sql`(select count(*) + 2 from bookings where trip_id = ${trips.id} and status in ('held', 'confirmed'))` }).where(eq(trips.slug, SOKHNA));
    expect((await book({ travellers: [person(1), person(2), person(3)] })).body.error).toMatchObject({ code: "not_enough_seats", message: "Only 2 seats are left." });
    const answers = await Promise.all(Array.from({ length: 6 }, (_, index) => book({ travellers: [person(10 + index)] })));
    expect(answers.filter((answer) => answer.status === 200)).toHaveLength(2);
    expect(answers.filter((answer) => answer.body.error?.code === "sold_out")).toHaveLength(4);
    // A hold that ran out gives its seat to the next family.
    await db().update(bookings).set({ holdExpiresAt: new Date(0) }).where(eq(bookings.idNumber, person(10).idNumber));
    await db().update(bookings).set({ holdExpiresAt: new Date(0) }).where(eq(bookings.idNumber, person(11).idNumber));
    expect(await db().select({ id: bookings.id }).from(bookings).where(and(eq(bookings.status, "held"), sql`${bookings.holdExpiresAt} < now()`))).not.toHaveLength(0);
    expect((await book({ travellers: [person(20)] })).status).toBe(200);
  });

  it("books brothers and sisters together with one payment, and the discount from the second one", async () => {
    await payments({ siblingDiscount: { kind: "percent", value: 10 }, siblingStacks: false, payInFullDiscount: { kind: "percent", value: 5 } });
    const { body } = await book({ travellers: [person(1), person(2)] });
    expect(body).toMatchObject({ travellers: [{ fullName: "Omar Mostafa 1" }, { fullName: "Omar Mostafa 2" }], installments: [{ amount: 800_000 }, { amount: 790_000 }, { amount: 790_000 - 119_000 }], totals: { total: 2 * PRICE - 119_000, discount: 119_000 } });
    expect(await get(`/bookings/${body.id}/review`)).toMatchObject({ dueNow: 800_000, total: 2 * PRICE - 119_000, discount: 119_000, lines: [{ label: "Trip, per person × 2", amount: 2 * PRICE }] });
    // In full, without stacking: 5% for the first one, and the better of the two for the second one.
    const full = (await book({ travellers: [person(3)], paymentOption: "full" })).body;
    expect(full.totals.discount).toBe(119_000);
    await payments({ siblingStacks: true });
    expect((await book({ travellers: [person(4)], paymentOption: "full" })).body.totals.discount).toBe(178_500);
  });

  it("puts add-ons in the first payment and respects their limit", async () => {
    const addon = { id: "add-boat", name: "Boat", price: 45_000, limit: 1, enabled: true };
    await db().update(trips).set({ pricing: sql`${trips.pricing} || ${JSON.stringify({ addons: [addon, { ...addon, id: "add-off", enabled: false }] })}::jsonb` }).where(eq(trips.slug, SOKHNA));
    expect((await book({ addonIds: ["add-off"] })).status).toBe(422);
    const { body } = await book({ addonIds: ["add-boat"] });
    expect(body).toMatchObject({ addons: [{ name: "Boat" }], installments: [{ amount: 445_000 }, {}, {}] });
    expect((await book({ addonIds: ["add-boat"], travellers: [person(2)] })).body.error.message).toBe("Boat is full.");
  });

  it("checks the trip again on the server", async () => {
    expect((await book({ tripSlug: "siwa-oasis-weekend" })).status).toBe(404);
    expect((await book({ tripSlug: FAYOUM })).body.error.message).toBe("Use the school link or code to book this trip.");
    expect((await book({ tripSlug: FAYOUM, schoolCode: "RIVERSIDE27" })).body.error.fields).toEqual({ "travellers.0.grade": "Choose the grade." });
    await payments({ payInFull: false });
    expect((await book({ paymentOption: "full" })).status).toBe(422);
    await db().update(trips).set({ bookingClosesAt: new Date(0) }).where(eq(trips.slug, SOKHNA));
    expect((await book()).body.error.code).toBe("booking_closed");
    expect((await book({ travellers: [person(1, { idNumber: "123", dateOfBirth: addDays(cairoDate(), 3) })] })).body.error.fields).toMatchObject({ "travellers.0.dateOfBirth": expect.any(String) });
  });

  it("signs the slip, and lets a guardian sign with a code from WhatsApp", async () => {
    const mine = (await book()).body;
    expect((await website.post(`/bookings/${mine.id}/slip`, { fullName: "Hala Mostafa", guardian: null }, { token })).body.permission).toMatchObject({ status: "signed", signedByName: "Hala Mostafa" });

    const { body } = await book({ tripSlug: FAYOUM, schoolCode: "riverside27", travellers: [person(5, { grade: "Grade 10" }), person(6, { grade: "Grade 11" })] });
    const slip = (guardian: object | null) => website.post(`/bookings/${body.id}/slip`, { fullName: "Hala Mostafa", guardian }, { token });
    expect((await slip(null)).body.error.fields).toHaveProperty(["guardian.whatsapp"]);
    expect((await slip({ name: "Mostafa Ali", whatsapp: "+20 100 000 0001" })).body.error.fields).toEqual({ "guardian.whatsapp": "Use a different number from your account's." });
    const wrong = (await slip({ name: "Mostafa Ali", whatsapp: "01001111111" })).body.permission.guardianShareUrl;
    const { permission } = (await slip({ name: "Mostafa Ali", whatsapp: "01002222222" })).body;
    expect(permission.status).toBe("awaiting_guardian");
    expect((await website.get(wrong)).status).toBe(404);

    const link = permission.guardianShareUrl;
    await runJobs();
    expect(sent.map((message) => message.phone)).toEqual(["+201001111111", "+201002222222"]);
    expect(sent[1].text).toContain(`http://localhost:3001${link}`);
    sent = [];
    expect((await website.get(link)).body).toMatchObject({ travellerName: "Omar Mostafa 5, Omar Mostafa 6", alreadySigned: false });
    expect(JSON.stringify((await website.get(link)).body)).not.toMatch(/0100|idNumber|email/);
    expect((await website.post(`${link}/code`)).status).toBe(204);
    expect(sent).toMatchObject([{ phone: "+201002222222" }]);
    const code = /\d{6}/.exec(sent[0].text)![0];
    const sign = (value: string) => website.post(link, { code: value, fullName: "Mostafa Ali", relation: "parent", idLast4: null });
    expect((await sign(code === "000000" ? "111111" : "000000")).status).toBe(400);
    expect((await sign(code)).body.alreadySigned).toBe(true);
    expect((await sign("999999")).body.alreadySigned).toBe(true);
    expect((await get(`/me/trips/${body.id}`)).permission).toMatchObject({ status: "signed", guardian: { name: "Mostafa Ali", signedAt: expect.any(String) } });
    const [row] = (await api.bookings.list({ q: body.code })).rows;
    const detail = await api.bookings.get(row.id);
    expect(detail.history[0]).toMatchObject({ action: "Guardian signed", by: "Mostafa Ali" });
    expect(detail.messages).toMatchObject([{ name: "Guardian code", status: "sent" }, { name: "Permission request" }, { name: "Permission request" }]);
    expect((await website.get("/sign/unknown-token")).status).toBe(404);
  });

  it("does not sign or keep a booking whose time ran out", async () => {
    const { body } = await book();
    await db().update(bookings).set({ holdExpiresAt: new Date(0) }).where(eq(bookings.orderId, body.id));
    expect((await website.post(`/bookings/${body.id}/slip`, { fullName: "Hala Mostafa", guardian: null }, { token })).body.error.code).toBe("hold_expired");
  });

  it("matches two friends who pick each other, also at the same moment", async () => {
    const other = await signUp(2);
    const ids: string[] = [];
    for (const [index, as] of [token, other].entries()) {
      const { body } = await book({ travellers: [person(30 + index)] }, as);
      ids.push(body.travellers[0].id);
      await db().update(bookings).set({ status: "confirmed", holdExpiresAt: null, permission: "signed" }).where(eq(bookings.id, ids[index]));
    }
    const room = (changes: Partial<Trip["room"]>) => db().update(trips).set({ room: { enabled: true, opensAt: null, closesAt: null, peerLimit: 1, closedByStaff: false, ...changes } }).where(eq(trips.slug, SOKHNA));
    const pick = (from: number, to: string, as: string) => website.post(`/bookings/${ids[from]}/room-pick`, { travellerId: ids[from], friendTravellerId: to }, { token: as });
    const state = async (index: number) => (await get(`/me/trips/${ids[index]}`, [token, other][index])).room?.state;

    await room({ opensAt: new Date(Date.now() + 86_400_000).toISOString() });
    expect(await state(0)).toBe("not_open");
    expect((await pick(0, ids[1], token)).status).toBe(422);
    await room({});
    expect(await state(0)).toBe("open");
    expect((await pick(0, "bkg-10452", token)).body.error.message).toBe("This friend can't be picked any more. Choose someone else.");
    expect((await pick(0, ids[1], other)).status).toBe(404);
    await Promise.all([pick(0, ids[1], token), pick(1, ids[0], other)]);
    expect([await state(0), await state(1)]).toEqual(["matched", "matched"]);
    await room({ closedByStaff: true });
    expect(await state(0)).toBe("closed");
    await room({ enabled: false });
    expect(await state(0)).toBeUndefined();
  });

  it("shows a coordinator the bookings of their school, without ID numbers or health, and only with a confirmed email", async () => {
    await db().update(schools).set({ coordinators: [{ name: "Hala", email: "Hala1@example.com", phone: "01000000001" }] }).where(eq(schools.id, "sch-riverside"));
    expect(await get("/me/trips")).toEqual([]);
    await db().update(families).set({ emailConfirmed: true }).where(eq(families.email, "hala1@example.com"));
    const list = await get("/me/trips");
    expect(list.length).toBeGreaterThan(50);
    expect(list[0]).toMatchObject({ canManage: false, travellers: [{ idNumber: "", health: { medical: "" } }] });
    expect((await website.post(`/bookings/${list[0].id}/slip`, { fullName: "Hala Mostafa", guardian: null }, { token })).status).toBe(404);
  });
});
