import { z } from "zod";
import type { IsoDate } from "../dates";

/** What every list endpoint takes. The server filters, sorts and pages (DSH-46). */
export interface ListParams {
  q?: string;
  /** A built-in or saved view, such as "overdue". */
  view?: string;
  /** A field name, with "-" in front for descending. */
  sort?: string;
  /** Starts at 1. */
  page?: number;
  pageSize?: number;
  /** Both ends are included, as Cairo calendar days. */
  from?: IsoDate;
  to?: IsoDate;
  filters?: Record<string, readonly string[]>;
}

/** Which rows a bulk action is for: chosen ones, or everything that matches a filter. */
export type BulkTarget = { ids: string[] } | { filter: ListParams };

export const PAGE_SIZE = 50;

export function toQuery(params: ListParams = {}): string {
  const search = new URLSearchParams();
  const { filters = {}, ...rest } = params;
  for (const [key, value] of Object.entries(rest)) if (value !== undefined && value !== "") search.set(key, String(value));
  for (const [key, values] of Object.entries(filters)) for (const value of values) search.append(key, value);
  const text = search.toString();
  return text ? `?${text}` : "";
}

export const pageOf = <T extends z.ZodType>(row: T) =>
  z.object({
    rows: z.array(row),
    rowCount: z.number().int().nonnegative(),
    /** How many rows each view holds, for the tab labels. */
    viewCounts: z.record(z.string(), z.number().int()).optional(),
    /** Sums over the whole filtered list, in piastres. */
    totals: z.record(z.string(), z.number().int()).optional(),
  });

export interface Page<T> {
  rows: T[];
  rowCount: number;
  viewCounts?: Record<string, number>;
  totals?: Record<string, number>;
}
