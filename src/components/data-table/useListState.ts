"use client";

import { parseAsArrayOf, parseAsInteger, parseAsString, useQueryStates, type Values } from "nuqs";
import { useMemo } from "react";
import { PAGE_SIZE, type ListParams } from "@/lib/api";

export const PAGE_SIZES = [50, 100, 200];

const base = {
  q: parseAsString.withDefault(""),
  view: parseAsString.withDefault(""),
  /** The id of a saved view. */
  saved: parseAsString.withDefault(""),
  sort: parseAsString.withDefault(""),
  page: parseAsInteger.withDefault(1),
  size: parseAsInteger.withDefault(PAGE_SIZE),
};

type Dates = Pick<ListParams, "from" | "to">;

/**
 * Search, filters, sort, page and view of a list, all kept in the URL, so refresh, Back and
 * shared links show the same rows (design 6.1). `keys` must be a constant outside the component.
 */
export function useListState(keys: readonly string[], defaults: { sort?: string; view?: string; /** From the global date filter, on pages that follow it. */ dates?: Dates | ((filters: Record<string, string[]>, view: string) => Dates) } = {}) {
  const parsers = useMemo(
    () => ({ ...base, ...Object.fromEntries(keys.map((key) => [key, parseAsArrayOf(parseAsString).withDefault([])])) }),
    [keys],
  );
  const [raw, setRaw] = useQueryStates(parsers, { history: "push" });
  const values = raw as Values<typeof base> & Record<string, string[]>;

  const page = Math.max(1, values.page);
  const pageSize = PAGE_SIZES.includes(values.size) ? values.size : PAGE_SIZE;
  const filters = Object.fromEntries(keys.map((key) => [key, values[key]]));
  const sort = values.sort || defaults.sort || "";
  const view = values.view || defaults.view || "";

  const dates = typeof defaults.dates === "function" ? defaults.dates(filters, view) : defaults.dates;
  const params: ListParams = { q: values.q || undefined, view: view || undefined, sort: sort || undefined, page, pageSize, filters, ...dates };

  type Patch = Partial<Record<string, string | string[] | number | null>>;
  const set = (patch: Patch, history?: "push" | "replace") => void setRaw(patch as Parameters<typeof setRaw>[0], history ? { history } : undefined);

  const cleared = Object.fromEntries(["q", "view", "sort", "page", "saved", ...keys].map((key) => [key, null]));
  /** What a saved view stores: everything that decides which rows show, and their order. */
  const query = new URLSearchParams([
    ...(["q", "view", "sort"] as const).flatMap((key) => (values[key] ? [[key, values[key]]] : [])),
    ...keys.flatMap((key) => (values[key].length ? [[key, values[key].join(",")]] : [])),
  ]).toString();

  return {
    params,
    query,
    saved: values.saved,
    q: values.q,
    view,
    sort,
    page,
    pageSize,
    filters,
    /** Every change that alters which rows match goes back to page 1. */
    setQuery: (q: string) => set({ q: q || null, page: null }, "replace"),
    /** Leaving a saved view also leaves its filters. */
    setView: (next: string) => set({ ...(values.saved ? cleared : {}), view: next === (defaults.view ?? "") ? null : next, page: null }),
    openSaved: (view: { id: string; query: string }) => {
      const stored = Object.fromEntries([...new URLSearchParams(view.query)].map(([key, value]) => [key, keys.includes(key) ? value.split(",") : value]));
      set({ ...cleared, ...Object.fromEntries(Object.entries(stored).filter(([key]) => key in cleared)), saved: view.id });
    },
    setSort: (next: string) => set({ sort: next === defaults.sort ? null : next, page: null }),
    setFilter: (key: string, next: string[]) => set({ [key]: next.length ? next : null, page: null }),
    setPage: (next: number) => set({ page: next === 1 ? null : next }),
    setPageSize: (next: number) => set({ size: next === PAGE_SIZE ? null : next, page: null }),
    /** Keeps the filters named in `except`. */
    clearFilters: (except: readonly string[] = []) =>
      set({ q: null, page: null, ...Object.fromEntries(keys.filter((key) => !except.includes(key)).map((key) => [key, null])) }),
  };
}
export type ListState = ReturnType<typeof useListState>;
