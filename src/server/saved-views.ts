import "server-only";
import { and, asc, eq } from "drizzle-orm";
import type { SavedView, SavedViewInput } from "@/lib/api/schemas/saved-view";
import { db } from "./db";
import { invalid, notFound } from "./errors";
import { newId } from "./ids";
import { savedViews } from "./schema";
import type { Staff } from "./session";

const toView = ({ id, table, name, query, layout }: typeof savedViews.$inferSelect): SavedView => ({ id, table, name, query, layout });
/** Everyone has their own views (DSH-40). */
const own = (staff: Staff, id: string) => and(eq(savedViews.id, id), eq(savedViews.staffId, staff.user.id));

export async function listViews(staff: Staff, table: string): Promise<SavedView[]> {
  return (await db().select().from(savedViews).where(and(eq(savedViews.staffId, staff.user.id), eq(savedViews.table, table))).orderBy(asc(savedViews.position))).map(toView);
}

export async function createView(staff: Staff, input: SavedViewInput): Promise<SavedView> {
  const [view] = await db().insert(savedViews).values({ ...input, id: newId("view"), staffId: staff.user.id }).onConflictDoNothing().returning();
  if (!view) throw invalid("You already have a view with this name.", { name: "Choose another name" });
  return toView(view);
}

export async function saveView(staff: Staff, id: string, input: Partial<Pick<SavedViewInput, "query" | "layout">>): Promise<SavedView> {
  const [view] = Object.keys(input).length ? await db().update(savedViews).set(input).where(own(staff, id)).returning() : await db().select().from(savedViews).where(own(staff, id));
  if (!view) throw notFound("this view");
  return toView(view);
}

export const removeView = async (staff: Staff, id: string) => void (await db().delete(savedViews).where(own(staff, id)));
