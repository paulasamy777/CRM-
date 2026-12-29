import "server-only";
import { createHash, randomInt } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { db, type Executor } from "./db";
import { countTry } from "./rate-limit";
import { codes } from "./schema";

const MINUTES = 15;
const MAX_TRIES = 5;

const hash = (key: string, code: string) => createHash("sha256").update(`${key}:${code}`).digest("hex");
const wrong = () => new ApiError(400, "invalid_code", "That code is wrong or expired.", { code: "Check this code." });
const tooMany = () => new ApiError(429, "too_many_tries", "Too many tries. Ask for a new code.", {}, MINUTES * 60);

/** Makes a 6-digit code. The new one replaces the old one. At most 5 in 15 minutes for one person. */
export async function newCode(tx: Executor, key: string): Promise<string> {
  await countTry(`code:${key}`, 5);
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const values = { codeHash: hash(key, code), tries: 0, expiresAt: sql`now() + make_interval(mins => ${MINUTES})` };
  await tx.insert(codes).values({ key, ...values }).onConflictDoUpdate({ target: codes.key, set: values });
  return code;
}

/** Works once. It counts the try before it looks, outside of any other change, so a wrong one always counts. */
export async function spendCode(key: string, code: string): Promise<void> {
  const [row] = await db()
    .update(codes)
    .set({ tries: sql`${codes.tries} + 1` })
    .where(eq(codes.key, key))
    .returning({ codeHash: codes.codeHash, tries: codes.tries, isOver: sql<boolean>`${codes.expiresAt} <= now()` });
  if (!row || row.isOver) throw wrong();
  if (row.tries > MAX_TRIES) throw tooMany();
  if (row.codeHash !== hash(key, code)) throw wrong();
  const used = await db().delete(codes).where(eq(codes.key, key)).returning({ key: codes.key });
  if (!used.length) throw wrong();
}
