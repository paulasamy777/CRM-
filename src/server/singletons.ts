import "server-only";
import { and, eq, sql } from "drizzle-orm";
import type { Executor } from "./db";
import { conflict } from "./errors";
import { singletons } from "./schema";

type Key = "settings" | "content" | "estimate-adjustments" | "agency-terms";

export async function readSingleton<T>(tx: Executor, key: Key): Promise<{ version: number; data: T } | null> {
  const [row] = await tx.select().from(singletons).where(eq(singletons.key, key));
  return row ? { version: row.version, data: row.data as T } : null;
}

/** Saves the whole value if nobody else saved in between. */
export async function saveSingleton(tx: Executor, key: Key, version: number, data: unknown): Promise<void> {
  const saved = await tx
    .update(singletons)
    .set({ data, version: sql`${singletons.version} + 1` })
    .where(and(eq(singletons.key, key), eq(singletons.version, version)))
    .returning({ key: singletons.key });
  if (!saved.length) throw conflict();
}
