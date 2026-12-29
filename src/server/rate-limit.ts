import "server-only";
import { inArray, lt, sql } from "drizzle-orm";
import { db } from "./db";
import { tooMany } from "./errors";
import { rateBuckets } from "./schema";

const WINDOW_MINUTES = 15;

/** Counts one try and refuses when there were too many. It is one statement, so tries at the same moment all count. */
export async function countTry(key: string, limit: number): Promise<void> {
  const next = sql`now() + make_interval(mins => ${WINDOW_MINUTES})`;
  const [bucket] = await db()
    .insert(rateBuckets)
    .values({ key, count: 1, resetsAt: next })
    .onConflictDoUpdate({
      target: rateBuckets.key,
      set: {
        count: sql`case when ${rateBuckets.resetsAt} <= now() then 1 else ${rateBuckets.count} + 1 end`,
        resetsAt: sql`case when ${rateBuckets.resetsAt} <= now() then ${next} else ${rateBuckets.resetsAt} end`,
      },
    })
    .returning();
  if (bucket.count > limit) throw tooMany(Math.max(1, Math.ceil((bucket.resetsAt.getTime() - Date.now()) / 1000)));
}

/** After a success. Also throws away windows that are over, so the table stays small. */
export async function clearTries(keys: string[]): Promise<void> {
  await db().delete(rateBuckets).where(inArray(rateBuckets.key, keys));
  await db().delete(rateBuckets).where(lt(rateBuckets.resetsAt, sql`now()`));
}
