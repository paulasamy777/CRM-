import { z } from "zod";
import type { BulkTarget } from "../list";

export interface ReminderInput {
  kind: "payment" | "document";
  target: BulkTarget;
}

/** What will be sent and to whom, before anything is sent. */
export const reminderPreviewSchema = z.object({
  /** The template filled in for the first family. */
  message: z.string(),
  recipients: z.array(z.object({ bookingId: z.string(), family: z.string(), traveller: z.string(), phone: z.string() })),
  skipped: z.array(z.object({ name: z.string(), reason: z.string() })),
});
export type ReminderPreview = z.infer<typeof reminderPreviewSchema>;
