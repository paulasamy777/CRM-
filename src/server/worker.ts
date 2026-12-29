import "server-only";
import { expireHolds } from "./bookings";
import { deleteOldDocuments } from "./documents";
import { deleteExpiredFiles } from "./files";
import { runJobs } from "./jobs";
import { sendDueReminders } from "./reminders";

const JOBS_EVERY = 3_000;
const SWEEP_EVERY = 60_000;
const REMIND_EVERY = 15 * 60_000;
const CLEAN_EVERY = 3_600_000;

/** Runs the work again after a pause. One round never starts before the last one is over. */
function repeat(work: () => Promise<unknown>, pause: number): void {
  const round = async () => {
    try {
      await work();
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error("Background work failed:", error);
    }
    setTimeout(round, pause).unref();
  };
  setTimeout(round, pause).unref();
}

let sweptAt = 0;

/** For a host that stops between two calls, such as Vercel: the same work, after each answer. Reminders go out when someone uses the app. */
export async function workNow(): Promise<void> {
  try {
    await runJobs();
    if (Date.now() - sweptAt < SWEEP_EVERY) return;
    sweptAt = Date.now();
    for (const work of [expireHolds, sendDueReminders, deleteOldDocuments, deleteExpiredFiles, runJobs]) await work();
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("Background work failed:", error);
  }
}

/**
 * Messages, reminders, refunds, website refreshes, holds that ran out and old ID photos. It lives inside the web server, so there is
 * nothing else to deploy. Two servers can run it at once: every job and booking is locked while it is worked on.
 */
export function startWorker(): void {
  repeat(runJobs, JOBS_EVERY);
  repeat(expireHolds, SWEEP_EVERY);
  repeat(sendDueReminders, REMIND_EVERY);
  repeat(deleteOldDocuments, CLEAN_EVERY);
  repeat(deleteExpiredFiles, CLEAN_EVERY);
}
