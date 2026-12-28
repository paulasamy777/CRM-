import { z } from "zod";

const hit = z.object({ id: z.string(), title: z.string(), detail: z.string() });
export type SearchHit = z.infer<typeof hit>;

/** Groups the person may not see come back empty. */
export const searchSchema = z.object({ trips: z.array(hit), bookings: z.array(hit), families: z.array(hit) });
export type SearchResults = z.infer<typeof searchSchema>;
