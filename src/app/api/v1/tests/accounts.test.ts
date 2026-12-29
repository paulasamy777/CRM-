import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import * as mail from "@/server/mail";
import { codes, families } from "@/server/schema";
import * as whatsapp from "@/server/whatsapp";
import { url, useRealApi } from "../../admin/tests/browser";
import { website } from "./website";

const HALA = { firstName: "Hala", lastName: "Mostafa", email: "Hala@Example.com ", phone: "0100 123 4567", instagram: "@hala", gender: "female", password: "a-good-password" };
type Session = { token: string; account: { id: string; email: string; phone: string; emailConfirmed: boolean } };
const signUp = async (changes = {}) => (await website.post<Session>("/auth/signup", { ...HALA, ...changes })).body;
const signIn = (identifier: string, password = HALA.password) => website.post("/auth/login", { identifier, password });

describe.skipIf(!url)("family accounts", () => {
  useRealApi();
  let sent = "";
  const code = () => /\d{6}/.exec(sent)![0];
  beforeEach(() => {
    sent = "";
    vi.spyOn(mail, "sendMail").mockImplementation(async ({ text }) => void (sent = text));
    vi.spyOn(whatsapp, "sendWhatsApp").mockImplementation(async (_phone, text) => void (sent = text));
  });

  it("signs up, signs in with the email or the phone, and signs out", async () => {
    const { account } = await signUp();
    expect(account).toMatchObject({ email: "hala@example.com", phone: "01001234567", emailConfirmed: false });
    expect(JSON.stringify(account)).not.toMatch(/password/i);
    for (const identifier of ["HALA@example.com", "01001234567", "+20 100 123 4567"]) expect((await signIn(identifier)).status).toBe(200);
    const { token } = (await signIn("01001234567")).body;
    expect((await website.get("/me", { token })).body).toMatchObject({ firstName: "Hala" });
    expect((await website.post("/auth/sign-out", undefined, { token })).status).toBe(204);
    expect((await website.get("/me", { token })).status).toBe(401);
    expect((await website.get("/me")).status).toBe(401);
  });

  it("checks every field and says which one is taken", async () => {
    const wrong = await website.post("/auth/signup", { ...HALA, email: "no", phone: "123", password: "short", firstName: " " });
    expect(wrong).toMatchObject({ status: 422, body: { error: { fields: { email: expect.any(String), phone: expect.any(String), password: "Use at least 8 characters.", firstName: expect.any(String) } } } });
    await signUp();
    expect(await website.post("/auth/signup", { ...HALA, phone: "01009999999" })).toMatchObject({ status: 409, body: { error: { code: "account_exists", fields: { email: "Already registered." } } } });
    expect(await website.post("/auth/signup", { ...HALA, email: "other@example.com" })).toMatchObject({ status: 409, body: { error: { fields: { phone: "Already registered." } } } });
  });

  it("makes one account when the button is pressed twice", async () => {
    const both = await Promise.all([website.post("/auth/signup", HALA), website.post("/auth/signup", HALA)]);
    expect(both.map((answer) => answer.status).toSorted()).toEqual([200, 409]);
  });

  it("says the same for a wrong password and an unknown account, and stops after too many tries", async () => {
    await signUp();
    const [wrong, unknown] = [await signIn("hala@example.com", "nope"), await signIn("nobody@example.com")];
    expect(wrong).toMatchObject({ status: 401, body: { error: { code: "wrong_password" } } });
    expect(unknown).toEqual(wrong);
    for (let i = 0; i < 10; i++) await signIn("hala@example.com", "nope");
    expect((await signIn("hala@example.com")).status).toBe(429);
  });

  it("resets a password with a code that works once, and ends the old sessions", async () => {
    const { token } = await signUp();
    expect((await website.post("/auth/password/forgot", { email: "hala@example.com" })).status).toBe(204);
    const [{ codeHash }] = await db().select().from(codes);
    expect(codeHash).not.toContain(code());
    const input = { email: "hala@example.com", code: code(), password: "another-password" };
    expect((await website.post("/auth/password/reset", { ...input, code: code() === "000000" ? "111111" : "000000" })).body).toMatchObject({ error: { code: "invalid_code" } });
    expect((await website.post("/auth/password/reset", input)).status).toBe(204);
    expect((await website.post("/auth/password/reset", input)).status).toBe(400);
    expect((await website.get("/me", { token })).status).toBe(401);
    expect((await signIn("hala@example.com")).status).toBe(401);
    expect((await signIn("hala@example.com", "another-password")).status).toBe(200);
  });

  it("gives no hint that an email has no account", async () => {
    expect(await website.post("/auth/password/forgot", { email: "nobody@example.com" })).toEqual({ status: 204, body: undefined });
    expect(sent).toBe("");
  });

  it("refuses the right code after five wrong ones, and after its time", async () => {
    await signUp();
    await website.post("/auth/password/forgot", { email: "hala@example.com" });
    const reset = (value: string) => website.post("/auth/password/reset", { email: "hala@example.com", code: value, password: "another-password" });
    const wrong = code() === "000000" ? "111111" : "000000";
    // At the same moment, so none of them can slip past the count.
    await Promise.all(Array.from({ length: 5 }, () => reset(wrong)));
    expect((await reset(code())).status).toBe(429);
    await website.post("/auth/password/forgot", { email: "hala@example.com" });
    await db().update(codes).set({ expiresAt: new Date(0) });
    expect((await reset(code())).status).toBe(400);
  });

  it("lets an older account with only a phone set its first password", async () => {
    const { account } = await signUp();
    await website.post("/auth/password/setup/code", { phone: HALA.phone });
    expect(sent).toBe("");
    await db().update(families).set({ passwordHash: null }).where(eq(families.id, account.id));
    expect((await signIn("01001234567")).status).toBe(401);
    await website.post("/auth/password/setup/code", { phone: HALA.phone });
    expect((await website.post("/auth/password/setup", { phone: HALA.phone, code: code(), password: "first-password" })).status).toBe(204);
    expect((await signIn("01001234567", "first-password")).status).toBe(200);
  });

  it("edits the profile, confirms the email, and changes the password", async () => {
    const { token } = await signUp();
    const other = (await signIn("hala@example.com")).body.token;
    await website.post("/me/email/code", undefined, { token });
    expect((await website.post("/me/email/confirm", { code: code() }, { token })).body).toMatchObject({ emailConfirmed: true });
    expect((await website.patch("/me", { firstName: "Hala Ali" }, { token })).body).toMatchObject({ firstName: "Hala Ali", emailConfirmed: true });
    expect((await website.patch("/me", { email: "new@example.com" }, { token })).body).toMatchObject({ email: "new@example.com", emailConfirmed: false });
    expect(await website.post("/me/password", { current: "nope", password: "another-password" }, { token })).toMatchObject({ status: 422, body: { error: { fields: { current: expect.any(String) } } } });
    expect((await website.post("/me/password", { current: HALA.password, password: "another-password" }, { token })).status).toBe(204);
    expect((await website.get("/me", { token })).status).toBe(200);
    expect((await website.get("/me", { token: other })).status).toBe(401);
  });
});
