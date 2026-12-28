import { useState } from "react";
import type { BulkTarget, ListParams } from "@/lib/api";

export interface Selection<T> {
  count: number;
  /** The chosen rows this browser has loaded. Not all of them when `isAll` is true. */
  rows: T[];
  isAll: boolean;
  /** What a bulk endpoint needs: the ids, or the filter when everything is selected. */
  target: BulkTarget;
  clear: () => void;
  /** After a bulk action, leaves only the rows that failed. */
  keep: (ids: readonly string[]) => void;
}

/** Rows stay selected by id while someone pages, sorts or searches (design 8.3). */
export function useSelection<T extends { id: string }>(pageRows: readonly T[], rowCount: number, params: ListParams) {
  const [chosen, setChosen] = useState<ReadonlyMap<string, T>>(new Map());
  // "All 276" is tied to the filter it was chosen with, so any change of filter ends it.
  const { page: _page, pageSize: _pageSize, sort: _sort, ...filter } = params;
  const filterKey = JSON.stringify(filter);
  const [allFor, setAllFor] = useState<string | null>(null);
  const isAll = allFor === filterKey;

  const onPage = pageRows.filter((row) => isAll || chosen.has(row.id)).length;
  const isPageFull = pageRows.length > 0 && onPage === pageRows.length;

  const clear = () => {
    setChosen(new Map());
    setAllFor(null);
  };
  const toggle = (rows: readonly T[], on: boolean) => {
    // Taking one row out of "all" leaves the rows of this page.
    const next = new Map(isAll ? pageRows.map((row) => [row.id, row]) : chosen);
    for (const row of rows) {
      if (on) next.set(row.id, row);
      else next.delete(row.id);
    }
    setAllFor(null);
    setChosen(next);
  };

  const selection: Selection<T> = {
    count: isAll ? rowCount : chosen.size,
    rows: [...chosen.values()],
    isAll,
    target: isAll ? { filter } : { ids: [...chosen.keys()] },
    clear,
    keep: (ids) => {
      setAllFor(null);
      setChosen(new Map([...chosen].filter(([id]) => ids.includes(id))));
    },
  };
  return {
    selection,
    has: (id: string) => isAll || chosen.has(id),
    toggleRow: (row: T, on: boolean) => toggle([row], on),
    togglePage: (on: boolean) => (on || !isAll ? toggle(pageRows, on) : clear()),
    pageState: isPageFull ? true : onPage > 0 ? ("indeterminate" as const) : false,
    /** Offered once a whole page is selected and there are more. */
    canSelectAll: isPageFull && !isAll && rowCount > chosen.size,
    selectAll: () => setAllFor(filterKey),
  };
}
export type SelectionState<T extends { id: string }> = ReturnType<typeof useSelection<T>>;
