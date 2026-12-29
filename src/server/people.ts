import "server-only";
import { inArray } from "drizzle-orm";
import type { PersonRef } from "@/lib/api/schemas/common";
import type { Executor } from "./db";
import { schools, staffUsers } from "./schema";

const wanted = (ids: (string | null)[]) => [...new Set(ids.filter((id) => id !== null))];

export async function staffById(tx: Executor, ids: (string | null)[]): Promise<Map<string, PersonRef>> {
  const list = wanted(ids);
  const rows = list.length ? await tx.select({ id: staffUsers.id, name: staffUsers.name }).from(staffUsers).where(inArray(staffUsers.id, list)) : [];
  return new Map(rows.map((row) => [row.id, row]));
}

export async function schoolsById(tx: Executor, ids: (string | null)[]): Promise<Map<string, PersonRef>> {
  const list = wanted(ids);
  const rows = list.length ? await tx.select({ id: schools.id, name: schools.name }).from(schools).where(inArray(schools.id, list)) : [];
  return new Map(rows.map((row) => [row.id, row]));
}
