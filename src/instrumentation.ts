/** Next.js calls this once, before the first request. Without a database there is nothing to prepare. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.DATABASE_URL) {
    const { start } = await import("./server/start");
    await start();
    // Vercel stops the app between two calls, so there the work is done after each answer (server/route.ts).
    if (process.env.VERCEL) return;
    const { startWorker } = await import("./server/worker");
    startWorker();
  }
}
