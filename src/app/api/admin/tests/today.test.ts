import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import { addDays, cairoDate, fromCairoInput } from "@/lib/dates";
import { db } from "@/server/db";
import { runJobs } from "@/server/jobs";
import { sendDueReminders } from "@/server/reminders";
import { bookings, installments, messages, trips } from "@/server/schema";
import * as whatsapp from "@/server/whatsapp";
import { failsWith, MANAGER, signInAs, STAFF, url, useRealApi } from "./browser";

const TRIP = "trp-fayoum-desert-escape";
const HANA = "bkg-10453"; // confirmed, ID missing
const at = (hour: string, day = cairoDate()) => new Date(fromCairoInput(`${day}T${hour}`));
let nextKey = 0;

describe.skipIf(!url)("daily work", () => {
  useRealApi();
  let sent: { phone: string; text: string }[] = [];
  beforeEach(() => {
    sent = [];
    vi.spyOn(whatsapp, "sendWhatsApp").mockImplementation(async (phone, text) => void sent.push({ phone, text }));
  });

  it("lists what needs someone, and drops a task when the work is done", async () => {
    const titles = async (scope: "mine" | "everyone" = "everyone") => (await api.overview.tasks(scope)).open.map((task) => task.title);
    const before = await titles();
    expect(before).toEqual(expect.arrayContaining(["Reply to Riverside International School", expect.stringMatching(/^Review \d+ ID uploads$/), "Assign a trip manager", expect.stringMatching(/overdue installment$/), "Turn the quote of Palm Hills Language School into a trip", "Change the quote of Lotus School"]));
    const [first] = (await api.requests.list({ view: "new" })).rows;
    await api.requests.setStage(first.id, { version: 1, stage: "contacted" });
    expect(await titles()).not.toContain("Reply to Riverside International School");
    expect((await titles("mine")).length).toBeLessThan((await titles()).length);
    await expect(api.overview.completeTask("task-documents")).rejects.toEqual(failsWith(404));
  });

  it("shows people only the work and the numbers they may see", async () => {
    await signInAs(MANAGER);
    const { open } = await api.overview.tasks("everyone");
    expect(open.map((task) => task.action.kind)).toEqual([]);
    expect(await api.session.navCounts()).toEqual({ requests: 0, documents: 0 });
    const mine = await api.overview.get({});
    await expect(api.reports.get("revenue", {})).rejects.toEqual(failsWith(403));
    await signInAs(STAFF);
    expect((await api.overview.get({})).bookings).toBeGreaterThan(mine.bookings);
    expect((await api.reports.get("revenue", {})).totals).not.toHaveProperty("cardFees");
  });

  it("previews a reminder with the words of Settings, sends it once, and keeps it with the booking", async () => {
    const target = { filter: { filters: { trip: [TRIP], document: ["missing", "approved"] } } };
    const template = (await api.settings.templates()).find((item) => item.id === "tpl-id")!;
    await api.settings.saveTemplate("tpl-id", { version: template.version, subject: null, body: "Dear {booker_name}, send the ID of {traveller_name}: {link}" });
    const preview = await api.reminders.preview({ kind: "document", target });
    expect(preview.message).toMatch(/^Dear \w+, send the ID of [\w ]+: http:\/\/localhost:3001\/my\/id-upload\?booking=bkg-/);
    expect(preview.skipped.length).toBeGreaterThan(0);
    const key = `remind-key-${nextKey++}`;
    const results = await Promise.all([api.reminders.send({ kind: "document", target }, key), api.reminders.send({ kind: "document", target }, key)]);
    expect(results[0]).toEqual(results[1]);
    expect(results[0].done).toHaveLength(preview.recipients.length);
    await runJobs();
    expect(sent).toHaveLength(preview.recipients.length);
    expect((await api.bookings.get(preview.recipients[0].bookingId)).messages[0]).toMatchObject({ name: "ID reminder", channel: "whatsapp", status: "sent" });
    await signInAs(MANAGER);
    await expect(api.reminders.preview({ kind: "payment", target: { ids: [HANA] } })).rejects.toEqual(failsWith(403));
  });

  it("does not pretend to send when WhatsApp is not set up", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(api.reminders.send({ kind: "payment", target: { ids: [HANA] } }, "remind-key-prod")).rejects.toEqual(failsWith(503));
    vi.stubEnv("NODE_ENV", "test");
  });

  it("reminds by itself before a due date and once after it, during the day only", async () => {
    // One family, so every message is about it.
    await db().update(bookings).set({ status: "cancelled" }).where(sql`${bookings.id} <> ${HANA}`);
    await db().update(trips).set({ startDate: addDays(cairoDate(), 60), endDate: addDays(cairoDate(), 62), documents: sql`${trips.documents} || ${JSON.stringify({ deadline: null })}::jsonb` }).where(eq(trips.id, TRIP));
    await db().update(bookings).set({ createdAt: at("10:00", addDays(cairoDate(), -40)), lateFee: { kind: "none" } }).where(eq(bookings.id, HANA));
    const texts = async (daysLeft: number, hour = "12:00") => {
      await db().update(installments).set({ dueDate: addDays(cairoDate(), daysLeft) }).where(sql`${installments.bookingId} = ${HANA} and ${installments.sequence} = 2`);
      await sendDueReminders(at(hour));
      return (await db().select().from(messages).where(eq(messages.bookingId, HANA))).filter((message) => message.onceKey).map((message) => message.name);
    };
    expect(await texts(8)).toEqual([]);
    expect(await texts(7, "09:59")).toEqual([]);
    expect(await texts(7, "20:00")).toEqual([]);
    expect(await texts(7)).toEqual(["Installment reminder"]);
    // The next day is still inside the same reminder, so nothing more goes out.
    expect(await texts(6)).toHaveLength(1);
    expect(await texts(1)).toHaveLength(2);
    expect(await texts(0)).toHaveLength(2);
    expect(await texts(-1)).toHaveLength(3);
    expect(await texts(-5)).toEqual(["Installment reminder", "Installment reminder", "Installment overdue"]);
  });

  it("reminds about a missing ID, but not about a day that was over when they booked", async () => {
    await db().update(bookings).set({ status: "cancelled" }).where(sql`${bookings.id} <> ${HANA}`);
    await db().update(installments).set({ dueDate: addDays(cairoDate(), 50) }).where(sql`${installments.bookingId} = ${HANA} and ${installments.sequence} > 1`);
    await db().update(trips).set({ startDate: addDays(cairoDate(), 60), endDate: addDays(cairoDate(), 62), documents: sql`${trips.documents} || ${JSON.stringify({ deadline: fromCairoInput(`${addDays(cairoDate(), 10)}T23:59`) })}::jsonb` }).where(eq(trips.id, TRIP));
    await db().update(bookings).set({ createdAt: at("10:00") }).where(eq(bookings.id, HANA));
    expect(await sendDueReminders(at("12:00"))).toBe(0);
    await db().update(bookings).set({ createdAt: at("10:00", addDays(cairoDate(), -20)) }).where(eq(bookings.id, HANA));
    expect(await sendDueReminders(at("12:00"))).toBe(1);
    expect(await sendDueReminders(at("12:00"))).toBe(0);
  });

  it("keeps saved views for each person", async () => {
    const view = await api.savedViews.create({ table: "bookings", name: "Late", query: "payment=overdue", layout: null });
    await expect(api.savedViews.create({ table: "bookings", name: "late", query: "", layout: null })).rejects.toEqual(failsWith(422));
    expect(await api.savedViews.update(view.id, { query: "payment=paid" })).toMatchObject({ name: "Late", query: "payment=paid" });
    await signInAs(STAFF);
    expect(await api.savedViews.list("bookings")).toEqual([]);
    await expect(api.savedViews.update(view.id, { query: "" })).rejects.toEqual(failsWith(404));
    await api.savedViews.remove(view.id);
    await signInAs("admin@example.com");
    expect(await api.savedViews.list("bookings")).toHaveLength(1);
    await api.savedViews.remove(view.id);
    expect(await api.savedViews.list("bookings")).toEqual([]);
  });

  it("finds nothing outside the trips of a trip manager", async () => {
    const all = await api.search("a");
    await signInAs(MANAGER);
    const mine = await api.search("a");
    expect(all.families.length).toBeGreaterThan(0);
    expect(mine.families).toEqual([]);
    const allowed = new Set((await api.trips.list({ pageSize: 100 })).rows.map((trip) => trip.id));
    expect(mine.trips.every((trip) => allowed.has(trip.id))).toBe(true);
    expect((await api.search("%")).trips).toEqual([]);
  });
});
