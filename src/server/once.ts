import "server-only";
import { eq, lt, sql } from "drizzle-orm";
import { invalid } from "./errors";
import type { Tx } from "./db";
import { idempotencyKeys } from "./schema";

/** The Idempotency-Key of a call. Calls that move money, and bulk sends, cannot go without one. */
export function keyOf(request: Request): string {
  const key = request.headers.get("idempotency-key") ?? "";
  if (!/^[\w-]{8,100}$/.test(key)) throw invalid("This call needs an Idempotency-Key.");
  return key;
}

/**
 * Does the work for a key once, and gives the first answer again after that. A second call at the same moment
 * waits here for the first one. When the work fails nothing is kept, so the person can try again.
 */
export async function once<T>(tx: Tx, key: string, work: () => Promise<T>): Promise<T> {
  await tx.delete(idempotencyKeys).where(lt(idempotencyKeys.createdAt, sql`now() - interval '7 days'`));
  const first = await tx.insert(idempotencyKeys).values({ key }).onConflictDoNothing().returning({ key: idempotencyKeys.key });
  if (!first.length) {
    const [row] = await tx.select().from(idempotencyKeys).where(eq(idempotencyKeys.key, key));
    return row.answer as T;
  }
  const answer = await work();
  await tx.update(idempotencyKeys).set({ answer: answer ?? null }).where(eq(idempotencyKeys.key, key));
  return answer;
}
