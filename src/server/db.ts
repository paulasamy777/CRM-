import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { serverEnv } from "./env";
import * as schema from "./schema";

type Database = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** For helpers that work inside a transaction and outside one. */
export type Executor = Database | Tx;

// Next.js loads this file more than once. They all share one pool.
const store = globalThis as typeof globalThis & { tripitPool?: Pool };

export function pool(): Pool {
  if (!store.tripitPool) {
    store.tripitPool = new Pool({ connectionString: serverEnv().DATABASE_URL, max: 10 });
    // A dropped idle connection must not stop the server. The next query opens a new one.
    store.tripitPool.on("error", () => undefined);
  }
  return store.tripitPool;
}

export const db = (): Database => drizzle(pool(), { schema });
