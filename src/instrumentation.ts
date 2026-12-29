/** Next.js calls this once, before the first request. Without a database there is nothing to prepare. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.DATABASE_URL) {
    const { start } = await import("./server/start");
    await start();
    const { startWorker } = await import("./server/worker");
    startWorker();
  }
}
