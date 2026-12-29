import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import { expireHolds } from "@/server/bookings";
import { db } from "@/server/db";
import { bookings, installments, places, trips } from "@/server/schema";
import { failsWith, MANAGER, signInAs, STAFF, url, useRealApi } from "./browser";

const ALI = "bkg-10450"; // Fayoum, confirmed
const HELD = "bkg-10462"; // Fayoum, waits for a guardian
const page = { page: 1, pageSize: 200 };

describe.skipIf(!url)("bookings for staff", () => {
  useRealApi();
  const setBooking = (id: string, values: Partial<typeof bookings.$inferInsert>) => db().update(bookings).set(values).where(eq(bookings.id, id));

  it("saves an edit with its reason, and keeps health and ID numbers out of the history", async () => {
    const before = await api.bookings.get(ALI);
    const after = await api.bookings.edit(ALI, { version: before.version, reason: "The family called", traveller: { name: "Ali H. Nasser", idNumber: "30901011234567" }, health: { medical: "Asthma" } });
    expect(after).toMatchObject({ traveller: { name: "Ali H. Nasser", idNumber: "30901011234567" }, health: { medical: "Asthma" } });
    expect(after.history.slice(0, 3)).toMatchObject([
      { action: "Medical notes", before: null, after: "Changed" },
      { action: "ID number", before: null, after: "Changed" },
      { action: "Name", after: "Ali H. Nasser", by: "Mariam Adel", reason: "The family called" },
    ]);
    await expect(api.bookings.edit(ALI, { version: before.version, reason: "Again", emergency: { name: "Hoda", phone: "01001234567" } })).rejects.toEqual(failsWith(409));
  });

  it("refuses an ID number that another booking on the trip has", async () => {
    const [mine, other] = [await api.bookings.get(ALI), await api.bookings.get("bkg-10451")];
    await expect(api.bookings.edit(ALI, { version: mine.version, reason: "Typo", traveller: { idNumber: other.traveller.idNumber } })).rejects.toEqual(failsWith(422, "Another booking on this trip has this ID number."));
  });

  it("changes food needs in the table, and adds a note", async () => {
    await api.bookings.update(ALI, { dietary: "No nuts" });
    expect((await api.bookings.addNote(ALI, "Call the mother first")).notes).toMatchObject([{ text: "Call the mother first", by: "Mariam Adel" }]);
    expect((await api.bookings.get(ALI)).health.dietary).toBe("No nuts");
  });

  it("extends a hold", async () => {
    const before = await api.bookings.get(HELD);
    const after = await api.bookings.extendHold(HELD, { version: before.version, hours: 24, reason: "The father travels" });
    expect(Date.parse(after.holdExpiresAt!) - Date.parse(before.holdExpiresAt!)).toBe(24 * 3_600_000);
    await expect(api.bookings.extendHold(ALI, { version: 1, hours: 2, reason: "No" })).rejects.toEqual(failsWith(422));
  });

  it("changes many at once, and says why some did not change", async () => {
    const result = await api.bookings.bulkStatus({ target: { ids: [HELD, ALI] }, status: "expired", reason: "No answer" });
    expect(result).toEqual({ done: [HELD], failed: [{ id: ALI, name: "Ali Hamdy", reason: "Not possible from its status now" }] });
    // Its seat is free, so it can come back while there is room.
    await db().update(trips).set({ seats: sql`(select count(*) from bookings where trip_id = ${trips.id} and status in ('held', 'confirmed'))` });
    expect((await api.bookings.bulkStatus({ target: { ids: [HELD] }, status: "held", reason: "They called" })).failed).toMatchObject([{ reason: "The trip is full" }]);
    await db().update(trips).set({ seats: 100 });
    expect((await api.bookings.bulkStatus({ target: { filter: { filters: { status: ["expired"], trip: ["trp-fayoum-desert-escape"] } } }, status: "held", reason: "They called" })).done).toEqual([HELD]);
  });

  it("ends a hold that ran out, once, and gives back the seat, the room and the friend", async () => {
    const { roomPick } = (await db().select().from(bookings).where(eq(bookings.id, "bkg-10451")))[0];
    await setBooking(HELD, { holdExpiresAt: new Date(0) });
    await setBooking("bkg-10451", { roomPick: HELD });
    await db().update(places).set({ bookingId: HELD }).where(eq(places.bookingId, roomPick!));
    const seats = async () => (await api.trips.get("trp-fayoum-desert-escape")).seatsBooked;
    const before = await seats();
    await Promise.all([expireHolds(), expireHolds()]);
    const booking = await api.bookings.get(HELD);
    expect(booking).toMatchObject({ status: "expired", roomName: null, busSeat: null });
    expect(booking.history.filter((line) => line.after === "Expired")).toMatchObject([{ by: "TripIt", reason: "The hold ran out" }]);
    expect((await api.bookings.get("bkg-10451")).room.state).toBe("none");
    expect(await seats()).toBe(before - 1);
  });

  it("adds the late fee by itself", async () => {
    const id = (await api.bookings.get(ALI)).installments[2].id;
    await setBooking(ALI, { lateFee: { kind: "growing", initial: 10_000, amount: 5_000, per: "day", graceDays: 2, cap: 30_000 } });
    const fee = async (daysLate: number) => {
      await db().update(installments).set({ dueDate: sql`((now() at time zone 'Africa/Cairo')::date - ${daysLate}::int)` }).where(eq(installments.id, id));
      const { installments: items, money } = await api.bookings.get(ALI);
      expect(money.lateFees).toBe(items[2].lateFee);
      return items[2].lateFee;
    };
    expect([await fee(0), await fee(2), await fee(3), await fee(4), await fee(30)]).toEqual([0, 0, 10_000, 15_000, 30_000]);
  });

  it("shows a trip manager only the bookings of their trips", async () => {
    await signInAs(MANAGER);
    const { rows } = await api.bookings.list(page);
    const mine = new Set((await api.trips.list(page)).rows.map((trip) => trip.id));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => mine.has(row.tripId))).toBe(true);
    await signInAs(STAFF);
    const hidden = (await api.bookings.list(page)).rows.find((row) => !mine.has(row.tripId))!;
    await signInAs(MANAGER);
    await expect(api.bookings.get(hidden.id)).rejects.toEqual(failsWith(404));
    await expect(api.bookings.addNote(rows[0].id, "Hi")).rejects.toEqual(failsWith(403));
    await expect(api.directory.families(page)).rejects.toEqual(failsWith(403));
  });

  it("hides the card fee from people without finance.view", async () => {
    expect((await api.bookings.get(ALI)).installments[0].payment).toHaveProperty("cardFee");
    await signInAs(STAFF);
    expect((await api.bookings.get(ALI)).installments[0].payment).not.toHaveProperty("cardFee");
  });

  it("saves the name and the phone of a family, but never a phone that signs in someone else", async () => {
    const [mine, other] = (await api.directory.families(page)).rows;
    const saved = await api.directory.saveFamily(mine.id, { version: 1, name: "Ali Hamdy Nasser", phone: "0100 999 8877", reason: "New number" });
    expect(saved).toMatchObject({ name: "Ali Hamdy Nasser", phone: "+201009998877", version: 2 });
    await expect(api.directory.saveFamily(mine.id, { version: 2, name: "Ali Hamdy", phone: other.phone, reason: "No" })).rejects.toEqual(failsWith(422, "Another family signs in with this phone number."));
    expect((await api.audit.list({ ...page, filters: { record: [mine.id] } })).rows.map((row) => row.action).toSorted()).toEqual(["Name", "Phone"]);
  });
});
