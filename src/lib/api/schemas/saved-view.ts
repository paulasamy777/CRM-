import { z } from "zod";
import { tableLayoutSchema } from "./session";

export const savedViewSchema = z.object({
  id: z.string(),
  table: z.string(),
  name: z.string(),
  /** The search, filters and sort, written as in the URL: "payment=overdue&sort=due". */
  query: z.string(),
  layout: tableLayoutSchema.nullable(),
});
export type SavedView = z.infer<typeof savedViewSchema>;
export type SavedViewInput = Omit<SavedView, "id">;
export const savedViewsSchema = z.array(savedViewSchema);
