import { z } from "zod";
import type { BulkTarget, ListParams } from "../list";

export const exportFormatSchema = z.enum(["xlsx", "pdf", "zip"]);
export type ExportFormat = z.infer<typeof exportFormatSchema>;

export interface ExportInput {
  /** What to export, such as "bookings" or "report-revenue". */
  kind: string;
  format: ExportFormat;
  /** Same filters and sort as the screen. */
  params: ListParams;
  /** Visible columns, in order. */
  columns?: string[];
  /** Only these rows. */
  target?: BulkTarget;
}

/** A private link that expires soon. It is opened at once and never stored. */
export const exportSchema = z.object({ url: z.string(), fileName: z.string() });
