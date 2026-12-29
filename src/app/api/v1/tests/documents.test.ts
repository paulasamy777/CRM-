import { existsSync } from "node:fs";
import path from "node:path";
import { eq, inArray } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import { addDays, cairoDate } from "@/lib/dates";
import { db } from "@/server/db";
import { deleteOldDocuments } from "@/server/documents";
import { runJobs } from "@/server/jobs";
import { bookings, documents, families, files, trips } from "@/server/schema";
import * as whatsapp from "@/server/whatsapp";
import { failsWith, MANAGER, signInAs, url, useRealApi } from "../../admin/tests/browser";
import { website } from "./website";

const HANA = "bkg-10453"; // Fayoum, ID missing
const jpg = (last = 1) => new File([new Uint8Array([0xff, 0xd8, 0xff, last])], "id.jpg", { type: "image/jpeg" });

describe.skipIf(!url)("IDs", () => {
  useRealApi();
  let token = "";
  let sent: string[] = [];
  beforeEach(async () => {
    sent = [];
    vi.spyOn(whatsapp, "sendWhatsApp").mockImplementation(async (_phone, text) => void sent.push(text));
    const [family] = await db().select({ email: families.email }).from(families).innerJoin(bookings, eq(bookings.familyId, families.id)).where(eq(bookings.id, HANA));
    token = (await website.post("/auth/login", { identifier: family.email, password: "a-demo-password" })).body.token;
  });
  const upload = (side: string, { type = "national_id", file = jpg(), as = token, traveller = HANA } = {}) => {
    const form = new FormData();
    for (const [name, value] of Object.entries({ travellerId: traveller, type, side, file })) form.set(name, value);
    return website.post(`/bookings/${traveller}/documents`, form, { token: as });
  };
  const onDisk = (id: string) => existsSync(path.join(process.env.UPLOADS_DIR!, id));
  const record = async () => (await db().select().from(documents).where(eq(documents.bookingId, HANA)))[0];

  it("goes to staff when both sides are there, comes back when one is bad, and is approved after a retake", async () => {
    expect((await upload("front")).body).toMatchObject({ status: "missing", front: { previewUrl: expect.stringContaining("signature=") }, back: null });
    expect((await upload("back")).body).toMatchObject({ status: "submitted", type: "national_id", travellerId: HANA });
    expect((await upload("front")).body.error.code).toBe("already_sent");

    const { id } = await record();
    expect((await api.documents.queue()).ids).toContain(id);
    const detail = await api.documents.get(id);
    expect(detail.files.map((file) => [file.side, file.kind])).toEqual([["front", "image"], ["back", "image"]]);
    await expect(api.documents.reject(id, { version: detail.version - 1, reason: "Blurry", sides: ["back"] })).rejects.toEqual(failsWith(409));
    expect(await api.documents.reject(id, { version: detail.version, reason: "The back is blurry.", sides: ["back"] })).toMatchObject({ status: "rejected", rejectedSides: ["back"], reviewedBy: "Mariam Adel" });
    await runJobs();
    expect(sent).toEqual([expect.stringContaining("The back is blurry. Please send a new photo: http://localhost:3001/my/id-upload?booking=bkg-10453")]);

    const old = (await record()).backId!;
    expect(onDisk(old)).toBe(true);
    expect((await upload("front")).status).toBe(422);
    expect((await upload("back", { file: jpg(2) })).body).toMatchObject({ status: "submitted", rejection: null });
    expect(onDisk(old)).toBe(false);
    const again = await api.documents.get(id);
    expect(again.resubmitted).toBe(true);
    expect((await api.documents.approve(id, { version: again.version })).status).toBe("approved");
    await expect(api.documents.approve(id, { version: again.version + 1 })).rejects.toEqual(failsWith(422));
    expect((await api.bookings.get(HANA)).history.filter((line) => line.action === "ID").map((line) => line.after)).toEqual(["Approved", "Sent again", "Rejected", "Sent"]);
  });

  it("takes one page for a passport, and forgets the card that was started before", async () => {
    await upload("back");
    expect((await upload("back", { type: "passport" })).status).toBe(422);
    expect((await upload("front", { type: "passport" })).body).toMatchObject({ type: "passport", status: "submitted", back: null });
  });

  it("refuses files that are not a photo or a PDF, and everything for someone else's child", async () => {
    expect((await upload("front", { file: new File(["<html>"], "id.jpg", { type: "image/jpeg" }) })).body.error.message).toBe("Send a JPG, PNG or PDF, up to 10 MB.");
    expect((await upload("front", { traveller: "bkg-10452" })).status).toBe(404);
    expect((await upload("front", { as: "nobody" })).status).toBe(401);
    await signInAs(MANAGER);
    await expect(api.documents.queue()).rejects.toEqual(failsWith(403));
  });

  it("never approves many at once when nothing has checked them", async () => {
    const { ids } = await api.documents.queue();
    expect((await api.documents.bulkApprove(ids)).done).toEqual([]);
  });

  it("follows the switches of the trip for people who are already booked", async () => {
    const save = async (values: { required?: boolean; requireGuardian?: boolean }) => {
      const { version } = await api.trips.get("trp-fayoum-desert-escape");
      await api.trips.save("trp-fayoum-desert-escape", "documents", { version, values });
    };
    await save({ required: false });
    expect((await api.bookings.get(HANA)).document.status).toBe("not_required");
    await save({ required: true });
    expect((await api.bookings.get(HANA)).document.status).toBe("missing");
    expect((await api.bookings.get("bkg-10462")).permission).toBe("awaiting_guardian");
    await save({ requireGuardian: false });
    expect((await api.bookings.get("bkg-10462")).permission).toBe("signed");
  });

  it("deletes the photos some days after the trip, and only then", async () => {
    await upload("front");
    await upload("back");
    const { frontId, backId } = await record();
    const endedDaysAgo = (days: number) => db().update(trips).set({ startDate: addDays(cairoDate(), -days - 2), endDate: addDays(cairoDate(), -days) }).where(eq(trips.id, "trp-fayoum-desert-escape"));
    await endedDaysAgo(30);
    await deleteOldDocuments();
    expect((await record()).frontId).toBe(frontId);
    await endedDaysAgo(31);
    await deleteOldDocuments();
    expect(await record()).toMatchObject({ frontId: null, backId: null, status: "submitted" });
    expect(await db().select().from(files).where(inArray(files.id, [frontId!, backId!]))).toEqual([]);
    expect([onDisk(frontId!), onDisk(backId!)]).toEqual([false, false]);
    expect((await api.audit.list({ q: "ID photos deleted" })).rows).toMatchObject([{ by: "TripIt", reason: "30 days after the trip" }]);
  });
});
