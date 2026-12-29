import "server-only";
import { sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { z } from "zod";
import { PAGE_SIZE, type ListParams } from "@/lib/api/list";
import { invalid } from "./errors";

const count = z.coerce.number().int().positive();
const schema = z.object({
  q: z.string().trim().max(200).optional(),
  sort: z.string().optional(),
  page: count.max(1_000_000).default(1),
  pageSize: count.max(200).default(PAGE_SIZE),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

/** The query of a list: the shared parts, and `values(name)` for the repeated parameter of a filter. */
export function readList(request: Request) {
  const search = new URL(request.url).searchParams;
  const parsed = schema.safeParse(Object.fromEntries(Object.keys(schema.shape).flatMap((key) => (search.get(key) ? [[key, search.get(key)]] : []))));
  if (!parsed.success) throw invalid("These filters do not work. Clear them and try again.");
  return { ...parsed.data, values: (name: string) => search.getAll(name) };
}

/** The same query as the `ListParams` it was made from. Every parameter that is not a shared one is a filter. */
export function toListParams(request: Request): ListParams {
  const search = new URL(request.url).searchParams;
  const { values, ...params } = readList(request);
  const names = [...new Set(search.keys())].filter((name) => !(name in schema.shape) && name !== "view");
  return { ...params, view: search.get("view") ?? undefined, filters: Object.fromEntries(names.map((name) => [name, values(name)])) };
}

/** Finds part of a text and ignores spaces and dashes, as the search box does everywhere. */
export function contains(column: SQLWrapper, q: string): SQL {
  const needle = q.toLowerCase().replace(/[\s+-]/g, "").replace(/[\\%_]/g, "\\$&");
  return sql`regexp_replace(lower(${column}), '[\\s+-]', '', 'g') like ${`%${needle}%`}`;
}

/** The calendar day of a moment in Cairo. */
export const cairoDay = (column: SQLWrapper): SQL => sql`(${column} at time zone 'Africa/Cairo')::date`;
