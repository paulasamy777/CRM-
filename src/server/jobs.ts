import "server-only";
import { createHmac } from "node:crypto";
import { asc, eq, lte, sql } from "drizzle-orm";
import { db, type Executor } from "./db";
import { serverEnv } from "./env";
import { deliver } from "./messages";
import { sendRefund } from "./refunds";
import { jobs } from "./schema";

const MAX_TRIES = 8;

/** The website refreshes these cached pages (WEB-05): "site", "trips" and "trip:<slug>". */
export async function refreshWebsite(tx: Executor, tags: string[]): Promise<void> {
  await tx.insert(jobs).values({ kind: "revalidate", payload: { tags } });
}

async function revalidate(tags: string[]): Promise<void> {
  const { REVALIDATE_SECRET, WEBSITE_ORIGIN } = serverEnv();
  // Not set up: the pages of the website refresh by their own age.
  if (!REVALIDATE_SECRET) return;
  const body = JSON.stringify({ tags });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", REVALIDATE_SECRET).update(`${timestamp}.${body}`).digest("hex");
  const response = await fetch(new URL("/api/revalidate", WEBSITE_ORIGIN), {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-TripIt-Timestamp": String(timestamp), "X-TripIt-Signature": `sha256=${signature}` },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`The website answered ${response.status}`);
}

/** Does what is due now. A job that fails waits longer each time, then stays in the table with its error. */
export async function runJobs(): Promise<number> {
  let done = 0;
  for (;;) {
    const ran = await db().transaction(async (tx) => {
      const [job] = await tx.select().from(jobs).where(lte(jobs.runAt, sql`now()`)).orderBy(asc(jobs.runAt), asc(jobs.id)).limit(1).for("update", { skipLocked: true });
      if (!job) return false;
      try {
        if (job.kind === "revalidate") await revalidate(job.payload.tags as string[]);
        else if (job.kind === "refund") await sendRefund(job.payload.cancellationId as string);
        else await deliver(tx, job.payload.messageId as string, job.tries + 1 >= MAX_TRIES);
        await tx.delete(jobs).where(eq(jobs.id, job.id));
      } catch (error) {
        const tries = job.tries + 1;
        const wait = tries >= MAX_TRIES ? sql`'infinity'::timestamptz` : sql`now() + make_interval(secs => ${15 * 2 ** tries})`;
        await tx.update(jobs).set({ tries, error: String(error).slice(0, 500), runAt: wait }).where(eq(jobs.id, job.id));
      }
      return true;
    });
    if (!ran) return done;
    done += 1;
  }
}
