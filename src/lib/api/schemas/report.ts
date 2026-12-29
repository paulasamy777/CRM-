import { z } from "zod";
import { isoDateTime } from "./common";

export const REPORT_KINDS = ["revenue", "installments", "late-fees", "refunds", "discounts", "trips", "schools", "requests"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/**
 * Every report has one shape: totals, then rows. The screen draws the same rows as a chart and as a table,
 * so the two can never disagree. Money is piastres. The names of the numbers are in features/reports.
 */
export const reportSchema = z.object({
  updatedAt: isoDateTime,
  totals: z.record(z.string(), z.number().int()),
  rows: z.array(
    z.object({
      /** The first day of a month, a stage, or the id of a trip or a school. */
      id: z.string(),
      /** null for a month, which the screen writes itself. */
      name: z.string().nullable(),
      values: z.record(z.string(), z.number().int()),
    }),
  ),
});
export type Report = z.infer<typeof reportSchema>;
