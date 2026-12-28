import { z } from "zod";

/** One result per row, so the screen can say "3 sent, 1 failed" (design 6.5). */
export const bulkResultSchema = z.object({
  done: z.array(z.string()),
  failed: z.array(z.object({ id: z.string(), name: z.string(), reason: z.string() })),
});
export type BulkResult = z.infer<typeof bulkResultSchema>;
