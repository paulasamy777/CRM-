import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { httpApi as api } from "@/lib/api/http";
import { addDays, cairoDate } from "@/lib/dates";
import { db } from "@/server/db";
import { runJobs } from "@/server/jobs";
import * as mail from "@/server/mail";
import * as paymob from "@/server/paymob";
import { bookings, charges, installments, paymentEvents, payments, trips } from "@/server/schema";
import { failsWith, STAFF, signInAs, url, useRealApi } from "../../admin/tests/browser";
import * as callback from "../../paymob/callback/route";
import * as testPage from "../../paymob/test/[id]/route";
import { website } from "./website";

const SOKHNA = "sokhna-sea-days";
const person = (number: number) => ({ fullName: `Omar Mostafa ${number}`, dateOfBirth: "2010-05-04", gender: "male", nationality: "Egyptian", idType: "national_id", idNumber: String(30_905_140_100_000 + number), email: "omar@example.com", grade: null, health: { dietary: "None", medical: "None", specialRequests: "" }, emergencyContact: { name: "Hala Mostafa", mobile: "01001234567" } });
let nextKey = 0;
const newKey = () => `test-key-${nextKey++}`;
const context = { params: Promise.resolve({}) };

describe.skipIf(!url)("paying", () => {
  useRealApi();
  let token = "";
  let emails: string[] = [];
  beforeEach(async () => {
    emails = [];
    vi.spyOn(mail, "sendMail").mockImplementation(async ({ subject }) => void emails.push(subject));
    token = (await website.post("/auth/signup", { firstName: "Hala", lastName: "Mostafa", email: "hala@example.com", phone: "01000000001", instagram: null, gender: "female", password: "a-good-password" })).body.token;
  });

  const book = async (numbers = [1], paymentOption = "deposit") => {
    const { body } = await website.post("/bookings", { tripSlug: SOKHNA, schoolCode: null, travellers: numbers.map(person), addonIds: [], paymentOption }, { token });
    await website.post(`/bookings/${body.id}/slip`, { fullName: "Hala Mostafa", guardian: null }, { token });
    return body as { id: string; code: string; travellers: { id: string }[] };
  };
  const pay = (id: string, settle = "next", key = newKey()) => website.post(`/bookings/${id}/pay`, { settle }, { token, headers: { "Idempotency-Key": key } });
  const chargeOf = async (id: string) => (await db().select().from(charges).where(eq(charges.id, id)))[0];
  const status = async (id: string) => (await website.get(`/payments/${id}/status`, { token })).body;
  const mine = async (id: string) => (await website.get(`/me/trips/${id}`, { token })).body;
  let transactionId = 9000;
  /** What Paymob sends. Pass a hmac to send a wrong one. */
  const paymobSays = async (paymentId: string, changes: Record<string, unknown> = {}, hmac?: string) => {
    const charge = await chargeOf(paymentId);
    const obj = { id: transactionId++, amount_cents: charge.amount, currency: "EGP", success: true, pending: false, order: { id: 1, merchant_order_id: charge.reference }, source_data: { pan: "2346", type: "card", sub_type: "MasterCard" }, ...changes };
    const response = await callback.POST(new Request(`http://crm.test/api/paymob/callback?hmac=${hmac ?? paymob.signTransaction(obj)}`, { method: "POST", body: JSON.stringify({ type: "TRANSACTION", obj }) }), context);
    return { status: response.status, ...((await response.json()) as { outcome?: string }), obj };
  };

  it("confirms the booking only after a signed callback, and tells the family", async () => {
    const booking = await book();
    const { body } = await pay(booking.id);
    expect(await chargeOf(body.paymentId)).toMatchObject({ amount: 400_000 + 11_300, cardFee: 11_300, reference: expect.stringMatching(/^TRIP-\d+-1-1$/) });
    expect(await status(body.paymentId)).toEqual({ status: "pending", bookingCode: null });
    expect((await paymobSays(body.paymentId, {}, "0".repeat(128))).status).toBe(401);
    expect((await paymobSays(body.paymentId, { pending: true, success: false })).outcome).toBe("pending");
    expect((await mine(booking.id)).status).toBe("held");

    expect((await paymobSays(body.paymentId)).outcome).toBe("paid: EGP 4,000");
    expect(await status(body.paymentId)).toEqual({ status: "paid", bookingCode: booking.code });
    const paid = await mine(booking.code);
    expect(paid).toMatchObject({ id: booking.travellers[0].id, status: "confirmed", holdExpiresAt: null, boardingCode: `tripit:board:${booking.code}`, totals: { paid: 400_000 }, installments: [{ status: "paid" }, { status: "due" }, {}] });
    // Families never see the card fee.
    expect(JSON.stringify([paid, body, await status(body.paymentId)])).not.toMatch(/fee":\s*11|cardFee|411300/i);
    await runJobs();
    expect(emails).toEqual(["Omar Mostafa 1 is going to Sokhna Sea Days", `Receipt for ${booking.code}`]);
    const detail = await api.bookings.get(booking.travellers[0].id);
    expect(detail.installments[0].payment).toMatchObject({ method: "card", amount: 400_000, cardFee: 11_300, recordedBy: null });
    expect(detail.history.slice(0, 2).map((line) => line.action).toSorted()).toEqual(["Card payment received", "Status"]);
    expect(detail.messages.map((message) => message.status)).toEqual(["sent", "sent"]);
  });

  it("counts a callback once, however often it comes", async () => {
    const booking = await book();
    const { body } = await pay(booking.id);
    const { obj } = await paymobSays(body.paymentId);
    const again = await Promise.all([1, 2, 3].map(() => paymobSays(body.paymentId, { id: obj.id })));
    expect(again.map((answer) => answer.outcome)).toEqual(["repeat", "repeat", "repeat"]);
    expect(await db().select().from(payments).where(eq(payments.bookingId, booking.travellers[0].id))).toHaveLength(1);
    expect(await db().select().from(paymentEvents)).toHaveLength(4);
  });

  it("makes one checkout for a double tap, and a new one for a new try", async () => {
    const booking = await book();
    const key = newKey();
    const [first, second] = await Promise.all([pay(booking.id, "next", key), pay(booking.id, "next", key)]);
    expect(first.body).toEqual(second.body);
    await paymobSays(first.body.paymentId, { success: false });
    expect(await status(first.body.paymentId)).toEqual({ status: "failed", bookingCode: null });
    const next = await pay(booking.id);
    expect((await chargeOf(next.body.paymentId)).reference).toMatch(/-1-2$/);
    expect((await website.post(`/bookings/${booking.id}/pay`, { settle: "next" }, { token })).status).toBe(422);
  });

  it("confirms all brothers and sisters with one payment, each with their own code", async () => {
    const booking = await book([1, 2]);
    const { body } = await pay(booking.id);
    expect((await chargeOf(body.paymentId)).amount).toBe(800_000 + 22_300);
    await paymobSays(body.paymentId);
    const list = (await website.get("/me/trips", { token })).body;
    expect(list).toHaveLength(2);
    expect(new Set(list.map((item: { boardingCode: string }) => item.boardingCode)).size).toBe(2);
    expect(list[0].siblings).toEqual([{ code: list[1].code, fullName: "Omar Mostafa 2" }]);
    const fees = await db().select({ fee: payments.cardFee }).from(payments).where(eq(payments.chargeId, body.paymentId));
    expect(fees.reduce((sum, row) => sum + row.fee, 0)).toBe(22_300);
  });

  it("pays the rest at once, with the discount for paying early when the trip has it", async () => {
    await db().update(trips).set({ payments: sql`${trips.payments} || '{"discountOnEarlyPayoff": true, "payInFullDiscount": {"kind": "percent", "value": 10}}'::jsonb` }).where(eq(trips.slug, SOKHNA));
    const booking = await book();
    await paymobSays((await pay(booking.id)).body.paymentId);
    const { id, totals } = await mine(booking.code);
    expect(totals).toMatchObject({ outstanding: 790_000, payoff: 711_000 });
    const rest = (await pay(id, "balance")).body;
    await paymobSays(rest.paymentId);
    expect(await mine(id)).toMatchObject({ totals: { total: 1_111_000, discount: 79_000, paid: 1_111_000, outstanding: 0 } });
    expect((await pay(id)).body.error.message).toBe("There is nothing left to pay.");
  });

  it("adds the late fee to what is due, and keeps it with the payment", async () => {
    const booking = await book();
    await paymobSays((await pay(booking.id)).body.paymentId);
    const id = booking.travellers[0].id;
    await db().update(bookings).set({ lateFee: { kind: "fixed", amount: 20_000, graceDays: 0 } }).where(eq(bookings.id, id));
    await db().update(installments).set({ dueDate: addDays(cairoDate(), -1) }).where(sql`${installments.bookingId} = ${id} and ${installments.sequence} = 2`);
    expect((await mine(id)).installments[1]).toMatchObject({ status: "overdue", lateFee: 20_000 });
    await paymobSays((await pay(id)).body.paymentId);
    expect((await api.bookings.get(id)).installments[1]).toMatchObject({ status: "paid", amount: 395_000, lateFee: 20_000, payment: { amount: 415_000 } });
  });

  it("does not take money before the slip is signed or after the hold ran out", async () => {
    const { body } = await website.post("/bookings", { tripSlug: SOKHNA, schoolCode: null, travellers: [person(1)], addonIds: [], paymentOption: "full" }, { token });
    expect((await pay(body.id)).body.error).toMatchObject({ code: "slip_first" });
    const booking = await book([2]);
    await db().update(bookings).set({ holdExpiresAt: new Date(0) }).where(eq(bookings.orderId, booking.id));
    expect((await pay(booking.id)).body.error.code).toBe("hold_expired");
  });

  it("turns a wrong amount, a wrong currency and a late payment on a full trip into an issue", async () => {
    const wrong = async (numbers: number[], changes: Record<string, unknown>, before = async (_id: string) => {}) => {
      const booking = await book(numbers);
      const { body } = await pay(booking.id);
      await before(booking.travellers[0].id);
      const { outcome } = await paymobSays(body.paymentId, changes);
      // The family is told to wait and not to pay again.
      expect(await status(body.paymentId)).toEqual({ status: "pending", bookingCode: null });
      return outcome;
    };
    const full = () => db().update(trips).set({ seats: 1 }).where(eq(trips.slug, SOKHNA));
    expect(await wrong([1], { amount_cents: 100 })).toBe("issue: amount");
    expect(await wrong([2], { currency: "USD" })).toBe("issue: currency");
    expect(await wrong([3], {}, async (id) => {
      await db().update(bookings).set({ status: "expired" }).where(eq(bookings.id, id));
      await full();
    })).toBe("issue: late");
    const issues = await api.payments.issues({ view: "open", q: "Hala" });
    expect(issues.rows.map((row) => row.kind).toSorted()).toEqual(["amount", "currency", "late"]);
    await api.payments.resolveIssue(issues.rows[0].id, "Refunded in Paymob");
    await expect(api.payments.resolveIssue(issues.rows[0].id, "Again")).rejects.toEqual(failsWith(422));
  });

  it("brings an expired booking back when a late payment still finds a seat", async () => {
    const booking = await book();
    const { body } = await pay(booking.id);
    await db().update(bookings).set({ status: "expired", holdExpiresAt: null }).where(eq(bookings.orderId, booking.id));
    expect((await paymobSays(body.paymentId)).outcome).toMatch(/^paid/);
    expect((await mine(booking.code)).status).toBe("confirmed");
  });

  it("raises an issue when the same installment is paid twice", async () => {
    const booking = await book();
    const [one, two] = [(await pay(booking.id)).body, (await pay(booking.id)).body];
    const both = await Promise.all([paymobSays(one.paymentId), paymobSays(two.paymentId)]);
    expect(both.map((answer) => answer.outcome).toSorted()).toEqual(["issue: amount", "paid: EGP 4,000"]);
    expect((await api.payments.issues({ view: "open", q: booking.code })).rows).toMatchObject([{ expected: 0, received: 411_300 }]);
  });

  it("has a test page in place of Paymob, and none when there are real keys", async () => {
    const booking = await book();
    const { body } = await pay(booking.id);
    const params = { params: Promise.resolve({ id: body.paymentId }) };
    expect(await (await testPage.GET(new Request(body.redirectUrl), params)).text()).toContain("Total EGP 4,113");
    const answer = await testPage.POST(new Request(body.redirectUrl, { method: "POST", body: new URLSearchParams({ result: "success" }) }), params);
    expect(await answer.text()).toContain(`http://localhost:3001/pay/success?payment=${body.paymentId}`);
    expect((await status(body.paymentId)).status).toBe("paid");
    vi.stubEnv("PAYMOB_SECRET_KEY", "a-real-key");
    expect((await testPage.GET(new Request(body.redirectUrl), params)).status).toBe(404);
    vi.stubEnv("PAYMOB_SECRET_KEY", "");
    vi.stubEnv("NODE_ENV", "production");
    expect((await pay(booking.travellers[0].id)).body.error.code).toBe("paymob_not_configured");
    vi.stubEnv("NODE_ENV", "test");
  });

  it("asks Paymob for a checkout with the amount and the reference, and says so when it fails", async () => {
    const booking = await book();
    for (const [name, value] of Object.entries({ PAYMOB_SECRET_KEY: "sk", PAYMOB_PUBLIC_KEY: "pk", PAYMOB_HMAC_SECRET: "hmac", PAYMOB_INTEGRATION_IDS: "11,22" })) vi.stubEnv(name, value);
    const real = globalThis.fetch;
    let sent: RequestInit = {};
    let answer = new Response("{}", { status: 500 });
    vi.stubGlobal("fetch", async (target: string, init: RequestInit) => (target.startsWith("https://accept.paymob.com") ? ((sent = init), answer) : real(target, init)));
    expect((await pay(booking.id)).body.error.code).toBe("paymob_failed");
    answer = Response.json({ client_secret: "cs_1" });
    const { body } = await pay(booking.id);
    expect(body.redirectUrl).toBe("https://accept.paymob.com/unifiedcheckout/?publicKey=pk&clientSecret=cs_1");
    expect(JSON.parse(sent.body as string)).toMatchObject({ amount: 411_300, currency: "EGP", payment_methods: [11, 22], items: [{ amount: 411_300 }], special_reference: expect.stringMatching(/^TRIP-/) });
    vi.stubGlobal("fetch", real);
    for (const name of ["PAYMOB_SECRET_KEY", "PAYMOB_PUBLIC_KEY", "PAYMOB_HMAC_SECRET", "PAYMOB_INTEGRATION_IDS"]) vi.stubEnv(name, "");
  });

  it("lets staff record cash once, in order and for the right amount", async () => {
    const booking = await book();
    const id = booking.travellers[0].id;
    const [first, second] = (await api.bookings.get(id)).installments;
    const input = { installmentId: first.id, method: "cash" as const, amount: 400_000, receivedOn: cairoDate(), note: "At the office" };
    await expect(api.payments.record(id, { ...input, amount: 1 }, newKey())).rejects.toEqual(failsWith(422, "Cash payments must be EGP 4,000."));
    await expect(api.payments.record(id, { ...input, installmentId: second.id }, newKey())).rejects.toEqual(failsWith(422));
    await expect(api.payments.record(id, { ...input, receivedOn: addDays(cairoDate(), 1) }, newKey())).rejects.toEqual(failsWith(422));
    const key = newKey();
    const answers = await Promise.all([api.payments.record(id, input, key), api.payments.record(id, input, key)]);
    expect(answers.map((answer) => answer.money.paid)).toEqual([400_000, 400_000]);
    expect(answers[0]).toMatchObject({ status: "confirmed", installments: [{ payment: { method: "cash", recordedBy: "Mariam Adel", note: "At the office" } }, {}, {}] });
    await signInAs(STAFF);
    await expect(api.payments.waiveLateFee(id, second.id, { reason: "No" }, newKey())).rejects.toEqual(failsWith(403));
  });

  it("waives a late fee with a reason, and it stays waived", async () => {
    const row = (await api.payments.list({ view: "overdue", pageSize: 200 })).rows.find((item) => item.lateFee > 0)!;
    const after = await api.payments.waiveLateFee(row.bookingId, row.id, { reason: "Bank holiday" }, newKey());
    expect(after.installments.find((item) => item.id === row.id)).toMatchObject({ lateFee: 0, waived: { amount: row.lateFee, reason: "Bank holiday" } });
    expect((await api.audit.list({ filters: { record: [row.bookingId] } })).rows[0]).toMatchObject({ reason: "Bank holiday", by: "Mariam Adel" });
  });

  it("takes a photo of an InstaPay transfer, and counts it when staff accept it", async () => {
    const booking = await book();
    const { installments: items } = await mine(booking.id);
    const form = () => {
      const data = new FormData();
      data.set("file", new File([new Uint8Array([0xff, 0xd8, 0xff, 1])], "transfer.jpg", { type: "image/jpeg" }));
      data.set("amount", "400000");
      data.set("reference", "IP-1");
      return data;
    };
    expect((await website.post(`/payments/${items[0].id}/receipt`, form(), { token })).status).toBe(200);
    expect((await website.post(`/payments/${items[0].id}/receipt`, form(), { token })).status).toBe(422);
    const [receipt] = (await api.payments.receipts({ view: "waiting", q: booking.code })).rows;
    expect(receipt).toMatchObject({ claimed: 400_000, expected: 400_000, reference: "IP-1", file: { kind: "image", url: expect.stringContaining("signature=") } });
    await api.payments.acceptReceipt(receipt.id, newKey());
    expect((await mine(booking.code)).status).toBe("confirmed");
    await expect(api.payments.rejectReceipt(receipt.id, "Blurry")).rejects.toEqual(failsWith(422));
  });

  it("cancels with the refund of the tier, and sends card money back once", async () => {
    const booking = await book();
    const { body } = await pay(booking.id);
    await paymobSays(body.paymentId);
    const id = booking.travellers[0].id;
    expect((await website.post(`/me/trips/${id}/cancel-request`, { reason: "short" }, { token })).status).toBe(422);
    for (let i = 0; i < 2; i++) expect((await website.post(`/me/trips/${id}/cancel-request`, { reason: "We are moving to another city" }, { token })).status).toBe(204);
    expect((await mine(id)).status).toBe("confirmed");
    const { rows } = await api.cancellations.list({ view: "waiting", q: booking.code });
    expect(rows).toHaveLength(1);
    const request = await api.cancellations.get(rows[0].id);
    expect(request).toMatchObject({ paid: 400_000, paidByCard: 400_000, familyNote: "We are moving to another city" });
    expect(request.suggested).toBe(Math.round((400_000 * (request.tier?.percent ?? 0)) / 100));

    const input = { cancellationId: request.id, version: request.version, amount: 300_000, method: "card" as const, reason: "As agreed" };
    await expect(api.cancellations.refund({ ...input, amount: 500_000 }, newKey())).rejects.toEqual(failsWith(422));
    const spy = vi.spyOn(paymob, "refundTransaction");
    const key = newKey();
    const [answer] = await Promise.all([api.cancellations.refund(input, key), api.cancellations.refund(input, key)]);
    expect(answer).toMatchObject({ status: "processing", decision: { amount: 300_000, by: "Mariam Adel" } });
    expect((await mine(id)).status).toBe("cancelled");
    await runJobs();
    expect(spy).toHaveBeenCalledExactlyOnceWith((await chargeOf(body.paymentId)).transactionId, 300_000);
    expect((await api.cancellations.get(request.id)).status).toBe("refunded");
    spy.mockRestore();
  });

  it("does not send a refund again when Paymob never answered", async () => {
    const booking = await book();
    await paymobSays((await pay(booking.id)).body.paymentId);
    const { id } = await api.cancellations.open(booking.travellers[0].id, "The mother called");
    const spy = vi.spyOn(paymob, "refundTransaction").mockRejectedValue(new Error("timeout"));
    const refund = async () => {
      const { version } = await api.cancellations.get(id);
      await api.cancellations.refund({ cancellationId: id, version, amount: 100_000, method: "card", reason: "Agreed" }, newKey());
      await runJobs();
      return api.cancellations.get(id);
    };
    expect(await refund()).toMatchObject({ status: "failed", decision: { failure: expect.stringContaining("did not answer") }, allowedActions: ["refund"] });
    spy.mockResolvedValue({ done: true });
    expect((await refund()).status).toBe("refunded");
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });

  it("declines a request, and leaves the booking as it was", async () => {
    const booking = await book();
    const { id } = await api.cancellations.open(booking.travellers[0].id, "The mother called");
    const { version } = await api.cancellations.get(id);
    expect(await api.cancellations.decline(id, { version, reason: "They changed their mind" })).toMatchObject({ status: "declined", allowedActions: [] });
    expect((await mine(booking.id)).status).toBe("held");
    await signInAs(STAFF);
    await expect(api.cancellations.open(booking.travellers[0].id, "Again")).rejects.toEqual(failsWith(403));
  });
});
