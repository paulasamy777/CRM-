import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import { addDays, cairoDate } from "@/lib/dates";
import { db } from "@/server/db";
import { runJobs } from "@/server/jobs";
import * as mail from "@/server/mail";
import { requests } from "@/server/schema";
import * as whatsapp from "@/server/whatsapp";
import { failsWith, MANAGER, signInAs, STAFF, url, useRealApi } from "../../admin/tests/browser";
import { website } from "./website";

const plan = { school: "Riverside International School, New Cairo", destinationId: "fayoum", customDestination: null, preferredMonth: "2027-03", days: 3, groupSize: 60, teachers: 6, grades: "Grade 10", budgetPerStudent: 1_300_000, extraIds: ["extra-1"], contact: { name: "Rania Fouad", role: "Teacher", email: "rania@example.com", phone: "01001234567" }, notes: "" };
let nextKey = 0;

describe.skipIf(!url)("Plan a Trip and quotes", () => {
  useRealApi();
  let sent: { to: string; text: string }[] = [];
  beforeEach(() => {
    sent = [];
    vi.spyOn(mail, "sendMail").mockImplementation(async ({ to, text }) => void sent.push({ to, text }));
    vi.spyOn(whatsapp, "sendWhatsApp").mockImplementation(async (to, text) => void sent.push({ to, text }));
  });
  const submit = (changes = {}, key = `plan-key-${nextKey++}`) => website.post("/plan-requests", { ...plan, ...changes }, { headers: { "Idempotency-Key": key } });

  it("gives the website the rules that are in use", async () => {
    const { body } = await website.get("/plan-requests/estimate-rules");
    const { rules, adjustments } = await api.settings.estimates();
    expect(body.rules).toHaveLength(rules.filter((rule) => rule.status === "active").length);
    expect(body).toMatchObject({ adjustments, extras: [{ name: "Quad bikes", perStudent: 65_000 }, {}, {}] });
  });

  it("makes one request for a form that is sent twice, with the price the school saw, and emails the team", async () => {
    const [one, two] = await Promise.all([submit({}, "same-key-1"), submit({}, "same-key-1")]);
    expect(one).toMatchObject({ status: 200, body: { requestId: expect.any(String) } });
    expect(two.body).toEqual(one.body);
    const request = await api.requests.get(one.body.requestId);
    expect(request).toMatchObject({ source: "website", stage: "new", destination: "Fayoum", month: "2027-03-01", students: 60, teachers: 6, grades: "Grade 10", budget: { min: 1_300_000, max: 1_300_000 }, extras: ["Quad bikes"], history: [{ action: "Sent the Plan a Trip form", by: "Rania Fouad" }] });
    expect(request.estimate!.min).toBeLessThan(request.estimate!.max);
    expect(Math.round((Date.parse(request.replyDueAt!) - Date.now()) / 60_000)).toBe(30);
    expect((await db().select().from(requests).where(eq(requests.id, request.id)))[0].schoolId).toBe("sch-riverside");
    await runJobs();
    expect(sent.map((message) => message.to)).toEqual(["requests@example.com", "admin@example.com"]);
    expect(sent[0].text).toContain(`http://localhost:3000/requests/${request.id}`);
  });

  it("takes somewhere else and a month that is not known, and refuses a place that is not there", async () => {
    const { body } = await submit({ destinationId: null, customDestination: "Dahab", preferredMonth: "not_sure", budgetPerStudent: null });
    expect(await api.requests.get(body.requestId)).toMatchObject({ destination: "Dahab", estimate: null, budget: null, notes: "They are not sure about the month yet." });
    expect((await submit({ destinationId: "atlantis" })).status).toBe(422);
    expect((await submit({ contact: { ...plan.contact, email: "no" } })).body.error.fields).toHaveProperty(["contact.email"]);
  });

  it("goes from a quote to changes, to an approval, to a draft trip", async () => {
    const { requestId: id } = (await submit()).body;
    let request = await api.requests.get(id);
    await expect(api.requests.saveQuote(id, { version: request.version, quote: { ...request.suggestion, pricePerStudent: 1 } })).rejects.toEqual(failsWith(422, "The installments do not add up to the price."));
    request = await api.requests.saveQuote(id, { version: request.version, quote: request.suggestion });
    expect(request.quote).toMatchObject({ status: "draft", version: 1, link: null });
    request = await api.requests.sendQuote(id, { version: request.version, quote: request.suggestion });
    expect(request).toMatchObject({ stage: "quoted", quote: { status: "sent", version: 1 } });
    await runJobs();
    const link = request.quote!.link!;
    expect(sent.filter((message) => message.text.includes(link)).map((message) => message.to).toSorted()).toEqual(["+201001234567", "rania@example.com"]);

    const page = `/quotes/${link.split("/").at(-1)}`;
    const quote = (await website.get(page)).body;
    expect(quote).toMatchObject({ schoolName: plan.school, status: "sent", students: 60, extras: [{ name: "Quad bikes" }] });
    expect(JSON.stringify(quote)).not.toMatch(/owner|budget|Mariam/);
    expect((await website.post(page, { answer: "changes", note: "Add a lunch please" })).body).toMatchObject({ status: "changes_requested", schoolNote: "Add a lunch please" });

    request = await api.requests.get(id);
    request = await api.requests.sendQuote(id, { version: request.version, quote: request.quote! });
    expect(request.quote).toMatchObject({ version: 2, schoolNote: null });
    expect((await website.get(page)).status).toBe(404);
    const next = `/quotes/${request.quote!.link!.split("/").at(-1)}`;
    await expect(api.requests.convert(id, { name: "Riverside Fayoum", startDate: addDays(cairoDate(), 90), endDate: addDays(cairoDate(), 92) })).rejects.toEqual(failsWith(422));
    expect((await website.post(next, { answer: "approve" })).body.status).toBe("approved");
    expect((await website.post(next, { answer: "changes", note: "One more thing" })).status).toBe(422);

    const { tripId } = await api.requests.convert(id, { name: "Riverside Fayoum", startDate: addDays(cairoDate(), 90), endDate: addDays(cairoDate(), 92) });
    const trip = await api.trips.get(tripId);
    expect(trip).toMatchObject({ status: "draft", basics: { destination: "Fayoum" }, pricing: { price: request.quote!.pricePerStudent, addons: [{ name: "Quad bikes" }] }, visibility: { audience: "school", school: { id: "sch-riverside" }, code: "RIVERSIDE27", seats: 60 } });
    expect(trip.itinerary.days).toHaveLength(3);
    expect(await api.requests.get(id)).toMatchObject({ stage: "won", quote: { status: "converted", tripId } });
    await expect(api.requests.convert(id, { name: "Again", startDate: addDays(cairoDate(), 90), endDate: addDays(cairoDate(), 92) })).rejects.toEqual(failsWith(422));
  });

  it("does not let a school approve a quote that is too old or a request that is lost", async () => {
    const { requestId: id } = (await submit()).body;
    let request = await api.requests.get(id);
    request = await api.requests.sendQuote(id, { version: request.version, quote: request.suggestion });
    const page = `/quotes/${request.quote!.link!.split("/").at(-1)}`;
    await db().update(requests).set({ quote: { ...request.quote!, validUntil: addDays(cairoDate(), -1) } }).where(eq(requests.id, id));
    expect((await website.get(page)).body.isOver).toBe(true);
    expect((await website.post(page, { answer: "approve" })).status).toBe(422);
    request = await api.requests.get(id);
    await api.requests.setStage(id, { version: request.version, stage: "lost", reason: "Too late" });
    expect((await website.get(page)).status).toBe(404);
  });

  it("adds a lead by hand, gives it to someone, and moves it", async () => {
    await signInAs(STAFF);
    const { owners } = await api.requests.options();
    expect(owners.map((owner) => owner.name)).not.toContain("Salma Nabil");
    const { id } = await api.requests.create({ schoolName: "New School", contact: { name: "Sara", role: "", email: "", phone: "+201001234567" }, source: "phone", destination: "Siwa", month: "2027-04-12", days: 4, students: 25, teachers: 2, grades: "", budget: null, notes: "", ownerId: null });
    let request = await api.requests.get(id);
    expect(request).toMatchObject({ month: "2027-04-01", owner: null, allowedStages: ["contacted", "lost"] });
    request = await api.requests.assign(id, { version: request.version, ownerId: owners[0].id });
    request = await api.requests.setStage(id, { version: request.version, stage: "contacted" });
    expect(request).toMatchObject({ owner: owners[0], stage: "contacted", replyDueAt: null });
    await expect(api.requests.setStage(id, { version: request.version, stage: "won" })).rejects.toEqual(failsWith(422));
    await expect(api.requests.setStage(id, { version: 1, stage: "lost", reason: "x" })).rejects.toEqual(failsWith(409));
    await signInAs(MANAGER);
    await expect(api.requests.list({})).rejects.toEqual(failsWith(403));
  });
});
