import "server-only";
import { and, eq, gt, lt, ne, or, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { parseEgyptianMobile } from "@/lib/phone";
import { newCode, spendCode } from "./codes";
import { db } from "./db";
import { sendMail } from "./mail";
import { clearTries, countTry } from "./rate-limit";
import { families, familySessions, schools } from "./schema";
import { checkPassword, hashPassword, hashToken, newToken } from "./secrets";
import { sendWhatsApp } from "./whatsapp";

const SESSION_DAYS = 30;

type FamilyRow = typeof families.$inferSelect;
export interface Family extends FamilyRow {
  tokenHash: string;
}

/** The shape of `Account` in the website repository. */
export const toAccount = ({ id, firstName, lastName, email, phone, instagram, gender, emailConfirmed }: FamilyRow) => ({ id, firstName, lastName, email, phone: phone.replace(/^\+20/, "0"), instagram, gender, emailConfirmed });
export const familyName = ({ firstName, lastName }: Pick<FamilyRow, "firstName" | "lastName">) => `${firstName} ${lastName}`.trim();

export async function loadFamily(token: string | undefined): Promise<Family | null> {
  if (!token) return null;
  const tokenHash = hashToken(token);
  const [row] = await db().select({ family: families }).from(familySessions).innerJoin(families, eq(families.id, familySessions.familyId)).where(and(eq(familySessions.tokenHash, tokenHash), gt(familySessions.expiresAt, sql`now()`)));
  return row ? { ...row.family, tokenHash } : null;
}

async function open(family: FamilyRow) {
  const token = newToken();
  await db().delete(familySessions).where(lt(familySessions.expiresAt, sql`now()`));
  await db().insert(familySessions).values({ tokenHash: hashToken(token), familyId: family.id, expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000) });
  return { token, account: toAccount(family) };
}

export interface AccountInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  instagram: string | null;
  gender: "male" | "female";
}

/** Says which of the two is taken, so the family knows what to change (WEB-41). */
async function refuseTaken({ email, phone }: Partial<AccountInput>, id = "") {
  if (!email && !phone) return;
  const [other] = await db().select().from(families).where(and(ne(families.id, id), or(email ? eq(families.email, email) : undefined, phone ? eq(families.phone, phone) : undefined)));
  if (!other) return;
  const isEmail = other.email === email;
  throw new ApiError(409, "account_exists", `An account with this ${isEmail ? "email" : "phone number"} already exists. Sign in instead.`, { [isEmail ? "email" : "phone"]: "Already registered." });
}

export async function signUp({ password, ...input }: AccountInput & { password: string }, ip: string) {
  await countTry(`sign-up:${ip}`, 30);
  await refuseTaken(input);
  const passwordHash = await hashPassword(password);
  const [family] = await db().insert(families).values({ ...input, id: `fam-${newToken().slice(0, 16)}`, passwordHash }).onConflictDoNothing().returning();
  // Two sign-ups at the same moment: the second one gets the same answer as a later one.
  if (!family) await refuseTaken(input);
  return open(family);
}

export async function signIn({ identifier, password }: { identifier: string; password: string }, ip: string) {
  const text = identifier.trim().toLowerCase();
  const who = text.includes("@") ? text : (parseEgyptianMobile(text) ?? text);
  const keys = { near: `family:${who}:${ip}`, far: `family:${who}` };
  await countTry(keys.near, 10);
  await countTry(keys.far, 100);
  const [family] = await db().select().from(families).where(who.includes("@") ? eq(families.email, who) : eq(families.phone, who));
  // The same answer for a wrong password and an unknown account, so nobody can find out who has one.
  if (!(await checkPassword(password, family?.passwordHash))) throw new ApiError(401, "wrong_password", "Wrong password. Try again or reset it.", { password: "Wrong password." });
  await clearTries([keys.near, keys.far]);
  return open(family);
}

export const signOut = async (family: Family) => void (await db().delete(familySessions).where(eq(familySessions.tokenHash, family.tokenHash)));

const RESET = (family: string) => `reset:${family}`;
const SETUP = (family: string) => `setup:${family}`;
const CONFIRM = (family: string, email: string) => `confirm:${family}:${email}`;

/** Sends a code when there is an account, and gives the same answer when there is none. */
export async function forgotPassword(email: string, ip: string): Promise<void> {
  await countTry(`forgot:${ip}`, 30);
  const [family] = await db().select().from(families).where(eq(families.email, email));
  const code = family ? await newCode(db(), RESET(family.id)) : null;
  if (!code) return;
  await sendMail({ to: email, subject: "Your TripIt code", text: `Your TripIt code is ${code}. Use it to set a new password. It works for 15 minutes.\n\nIf you did not ask for it, you can ignore this email.` });
}

async function changePassword(family: FamilyRow, password: string, keep = ""): Promise<void> {
  const passwordHash = await hashPassword(password);
  await db().transaction(async (tx) => {
    await tx.update(families).set({ passwordHash }).where(eq(families.id, family.id));
    // Whoever was signed in with the old password is out (WEB-43).
    await tx.delete(familySessions).where(and(eq(familySessions.familyId, family.id), ne(familySessions.tokenHash, keep)));
  });
}

export async function resetPassword({ email, code, password }: { email: string; code: string; password: string }, ip: string): Promise<void> {
  await countTry(`reset:${ip}`, 30);
  const [family] = await db().select().from(families).where(eq(families.email, email));
  await spendCode(RESET(family?.id ?? "nobody"), code);
  await changePassword(family, password);
}

/** For an older account that has a phone and no password yet (WEB-42). */
export async function sendSetupCode(phone: string, ip: string): Promise<void> {
  await countTry(`setup:${ip}`, 30);
  const [family] = await db().select().from(families).where(and(eq(families.phone, phone), sql`${families.passwordHash} is null`));
  if (family) await sendWhatsApp(phone, `Your TripIt code is ${await newCode(db(), SETUP(family.id))}. It works for 15 minutes.`);
}

export async function setupPassword({ phone, code, password }: { phone: string; code: string; password: string }, ip: string): Promise<void> {
  await countTry(`setup-password:${ip}`, 30);
  const [family] = await db().select().from(families).where(and(eq(families.phone, phone), sql`${families.passwordHash} is null`));
  await spendCode(SETUP(family?.id ?? "nobody"), code);
  await changePassword(family, password);
}

export async function saveAccount(family: Family, input: Partial<AccountInput>) {
  await refuseTaken(input, family.id);
  const isNewEmail = input.email !== undefined && input.email !== family.email;
  const [saved] = await db().update(families).set({ ...input, ...(isNewEmail ? { emailConfirmed: false } : {}), version: sql`${families.version} + 1` }).where(eq(families.id, family.id)).returning();
  return toAccount(saved);
}

export async function savePassword(family: Family, { current, password }: { current: string; password: string }): Promise<void> {
  await countTry(`password:${family.id}`, 10);
  if (!(await checkPassword(current, family.passwordHash))) throw new ApiError(422, "wrong_password", "Your current password is not right.", { current: "Check this password." });
  await changePassword(family, password, family.tokenHash);
}

export async function sendEmailCode(family: Family): Promise<void> {
  const code = await newCode(db(), CONFIRM(family.id, family.email));
  await sendMail({ to: family.email, subject: "Confirm your email", text: `Your TripIt code is ${code}. It works for 15 minutes.` });
}

export async function confirmEmail(family: Family, code: string) {
  await spendCode(CONFIRM(family.id, family.email), code);
  const [saved] = await db().update(families).set({ emailConfirmed: true }).where(eq(families.id, family.id)).returning();
  return toAccount(saved);
}

/** The schools this person coordinates. The email has to be confirmed first, so nobody can claim one (WEB-76). */
export async function coordinatedSchools(family: Family): Promise<string[]> {
  if (!family.emailConfirmed) return [];
  const rows = await db().select({ id: schools.id }).from(schools).where(sql`exists (select 1 from jsonb_array_elements(${schools.coordinators}) as person where lower(person->>'email') = ${family.email})`);
  return rows.map((row) => row.id);
}
