import "server-only";
import { and, eq, gt, lt, ne, sql } from "drizzle-orm";
import type { Preferences, StaffSession } from "@/lib/api/schemas/session";
import type { PermissionKey } from "@/lib/auth/permissions";
import { addAudit } from "./audit";
import { db } from "./db";
import { serverEnv } from "./env";
import { invalid } from "./errors";
import { assertMail, sendMail } from "./mail";
import { clearTries, countTry } from "./rate-limit";
import { roles, staffInvites, staffSessions, staffUsers } from "./schema";
import { checkPassword, hashPassword, hashToken, newToken } from "./secrets";

const secure = process.env.NODE_ENV === "production";
/** `__Host-` keeps the cookie on this exact host (ENG-01). Browsers only take it with Secure. */
export const SESSION_COOKIE = secure ? "__Host-tripit_session" : "tripit_session";
/** The page reads this one and sends it back in X-CSRF-Token. */
export const CSRF_COOKIE = "tripit_csrf";
const SESSION_DAYS = 7;
const RESET_MINUTES = 60;

const DEFAULT_PREFERENCES: Preferences = { theme: "system", density: "comfortable", range: null, tables: {} };

/** The signed-in person on the server: what the page gets, plus what the checks need. */
export interface Staff extends StaffSession {
  csrfHash: string;
  tokenHash: string;
}

export async function loadStaff(token: string | undefined): Promise<Staff | null> {
  if (!token) return null;
  const tokenHash = hashToken(token);
  const [row] = await db()
    .select({ user: staffUsers, role: roles, csrfHash: staffSessions.csrfHash })
    .from(staffSessions)
    .innerJoin(staffUsers, eq(staffUsers.id, staffSessions.staffId))
    .innerJoin(roles, eq(roles.id, staffUsers.roleId))
    .where(and(eq(staffSessions.tokenHash, tokenHash), gt(staffSessions.expiresAt, sql`now()`), eq(staffUsers.status, "active"), eq(roles.usesCrm, true)));
  if (!row) return null;
  const { user, role, csrfHash } = row;
  // Once every few minutes is enough for "Last seen".
  if (!user.lastSeenAt || Date.now() - user.lastSeenAt.getTime() > 5 * 60_000) {
    await db().update(staffUsers).set({ lastSeenAt: sql`now()` }).where(eq(staffUsers.id, user.id));
  }
  return {
    user: { id: user.id, name: user.name, email: user.email, roleName: role.name },
    permissions: role.permissions,
    scope: role.scope === "all" ? "all" : "assigned",
    preferences: { ...DEFAULT_PREFERENCES, ...user.preferences },
    csrfHash,
    tokenHash,
  };
}

/** Leaves out what only the server may know. */
export const toSession = ({ user, permissions, scope, preferences }: Staff): StaffSession => ({ user, permissions, scope, preferences });

export const can = (staff: Staff, key: PermissionKey) => staff.permissions.includes(key);

function cookie(name: string, value: string, options: { httpOnly: boolean; maxAge: number }) {
  return [`${name}=${value}`, "Path=/", "SameSite=Lax", `Max-Age=${options.maxAge}`, options.httpOnly && "HttpOnly", secure && "Secure"].filter(Boolean).join("; ");
}

function sessionCookies(token: string, csrf: string, maxAge: number): Headers {
  const headers = new Headers();
  headers.append("Set-Cookie", cookie(SESSION_COOKIE, token, { httpOnly: true, maxAge }));
  headers.append("Set-Cookie", cookie(CSRF_COOKIE, csrf, { httpOnly: false, maxAge }));
  return headers;
}

export async function signIn(input: { email: string; password: string }, ip: string): Promise<Headers> {
  const email = input.email.trim().toLowerCase();
  // The first limit stops one computer. The second stops many of them guessing for one person.
  const keys = { near: `sign-in:${email}:${ip}`, far: `sign-in:${email}` };
  await countTry(keys.near, 10);
  await countTry(keys.far, 100);

  const [staff] = await db().select().from(staffUsers).where(eq(staffUsers.email, email));
  const matches = await checkPassword(input.password, staff?.passwordHash);
  if (!staff || !matches || staff.status !== "active") throw invalid("The email or password is not right.");

  await clearTries([keys.near, keys.far]);
  const [token, csrf] = [newToken(), newToken()];
  await db().delete(staffSessions).where(lt(staffSessions.expiresAt, sql`now()`));
  await db().insert(staffSessions).values({ tokenHash: hashToken(token), csrfHash: hashToken(csrf), staffId: staff.id, expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000) });
  await db().update(staffUsers).set({ lastSeenAt: sql`now()` }).where(eq(staffUsers.id, staff.id));
  return sessionCookies(token, csrf, SESSION_DAYS * 86_400);
}

export async function signOut(staff: Staff): Promise<Headers> {
  await db().delete(staffSessions).where(eq(staffSessions.tokenHash, staff.tokenHash));
  return sessionCookies("", "", 0);
}

/**
 * A link to choose a new password. The answer is always the same, and it does not wait for the email, so nobody
 * learns here who works at TripIt.
 */
export async function forgotPassword(input: string, ip: string): Promise<void> {
  const email = input.trim().toLowerCase();
  await countTry(`forgot:${ip}`, 20);
  await countTry(`forgot:${email}`, 5);
  assertMail();
  const [staff] = await db().select().from(staffUsers).where(and(eq(staffUsers.email, email), eq(staffUsers.status, "active")));
  if (!staff) return;
  const token = newToken();
  const values = { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000) };
  await db().insert(staffInvites).values({ staffId: staff.id, ...values }).onConflictDoUpdate({ target: staffInvites.staffId, set: values });
  const link = `${new URL("/set-password", serverEnv().APP_ORIGIN)}#${token}`;
  void sendMail({ to: staff.email, subject: "Choose a new TripIt password", text: `Hello ${staff.name},\n\nChoose a new password for the TripIt back office here:\n${link}\n\nThe link works once, for ${RESET_MINUTES} minutes. If you did not ask for it, ignore this email. Your password stays the same.` }).catch(() => {
    // eslint-disable-next-line no-console
    console.error("A password email could not be sent.");
  });
}

/** The link from an invitation or from a forgotten password. It works once. */
export async function setPassword({ token, password }: { token: string; password: string }, ip: string): Promise<void> {
  await countTry(`set-password:${ip}`, 20);
  const passwordHash = await hashPassword(password);
  await db().transaction(async (tx) => {
    const [link] = await tx
      .delete(staffInvites)
      .where(and(eq(staffInvites.tokenHash, hashToken(token)), gt(staffInvites.expiresAt, sql`now()`)))
      .returning();
    const [before] = link ? await tx.select().from(staffUsers).where(and(eq(staffUsers.id, link.staffId), ne(staffUsers.status, "inactive"))).for("update") : [];
    if (!before) throw invalid("This link has expired or was already used. Ask for a new one.");
    await tx.update(staffUsers).set({ passwordHash, status: "active", version: before.version + 1 }).where(eq(staffUsers.id, before.id));
    // Whoever knew the old password is out, on every computer.
    await tx.delete(staffSessions).where(eq(staffSessions.staffId, before.id));
    if (before.status === "active") await addAudit(tx, before.name, { area: "team", record: { id: before.id, label: before.name }, action: "New password" });
  });
}

/** Only the tables that are named change. The others keep their setup. */
export async function savePreferences(staff: Staff, input: Partial<Preferences>): Promise<Preferences> {
  return db().transaction(async (tx) => {
    const [row] = await tx.select({ preferences: staffUsers.preferences }).from(staffUsers).where(eq(staffUsers.id, staff.user.id)).for("update");
    const before = { ...DEFAULT_PREFERENCES, ...row.preferences };
    const after = { ...before, ...input, tables: { ...before.tables, ...input.tables } };
    await tx.update(staffUsers).set({ preferences: after }).where(eq(staffUsers.id, staff.user.id));
    return after;
  });
}
