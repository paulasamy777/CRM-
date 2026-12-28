"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { columnOrderingFeature, columnSizingFeature, columnVisibilityFeature, tableFeatures, useTable, type ColumnDef } from "@tanstack/react-table";
import { ChevronDown, ChevronUp, SearchX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, type MouseEvent, type ReactNode } from "react";
import { EmptyState, ErrorState, SkeletonRows } from "@/components/feedback";
import { Button } from "@/components/ui";
import type { Page } from "@/lib/api";
import { cn } from "@/lib/cn";
import { FilterButton, FilterChips } from "./Filters";
import { Pagination } from "./Pagination";
import { SearchBox } from "./SearchBox";
import type { DataColumn, FilterSpec, ViewSpec } from "./types";
import type { ListState } from "./useListState";
import { ViewTabs } from "./ViewTabs";

const features = tableFeatures({ columnOrderingFeature, columnSizingFeature, columnVisibilityFeature });
const NO_ROWS: never[] = [];
const NO_FILTERS: FilterSpec[] = [];

export interface DataTableProps<T extends { id: string }> {
  /** Names the table for screen readers, for example "Bookings". */
  label: string;
  /** Must be a constant outside the component, or memoized. */
  columns: readonly DataColumn<T>[];
  list: ListState;
  query: UseQueryResult<Page<T>>;
  views?: readonly ViewSpec[];
  filters?: readonly FilterSpec[];
  searchLabel: string;
  /** A click anywhere on a row opens it. The main column should hold a real link to the same place. */
  rowHref?: (row: T) => string;
  /** Marks a row that needs attention first. */
  isUrgent?: (row: T) => boolean;
  /** What to say when nothing matches the view and no filter is on. */
  empty: { title: string; description?: string; action?: ReactNode };
  /** The line under the table, for example the sum of the current view. */
  summary?: ReactNode;
}

/**
 * The one table behind every list (DSH-40 to DSH-46). The server searches, filters, sorts and
 * pages. This component shows the result and writes the choices to the URL.
 */
export function DataTable<T extends { id: string }>({ label, columns, list, query, views, filters = NO_FILTERS, searchLabel, rowHref, isUrgent, empty, summary }: DataTableProps<T>) {
  const router = useRouter();
  const rows = query.data?.rows ?? NO_ROWS;
  const defs = useMemo(
    () =>
      columns.map((column): ColumnDef<typeof features, T> => ({
        id: column.id,
        header: column.header,
        cell: ({ row }) => column.cell(row.original),
        size: column.size ?? 150,
        minSize: 80,
        meta: column,
      })),
    [columns],
  );
  const table = useTable({
    features,
    data: rows as T[],
    columns: defs,
    getRowId: (row) => row.id,
    initialState: { columnVisibility: Object.fromEntries(columns.filter((column) => column.hidden).map((column) => [column.id, false])) },
  });
  const visible = table.getVisibleLeafColumns();
  const byId = new Map(columns.map((column) => [column.id, column]));

  const filtered = Boolean(list.q) || filters.some((filter) => !filter.external && list.filters[filter.key].length > 0);
  const external = filters.filter((filter) => filter.external).map((filter) => filter.key);

  const openRow = (event: MouseEvent, row: T) => {
    if (!rowHref || event.defaultPrevented || (event.target as HTMLElement).closest("a, button, input, select, label, [role=checkbox]")) return;
    // Dragging over text to copy it is not a click.
    if (window.getSelection()?.toString()) return;
    if (event.ctrlKey || event.metaKey) window.open(rowHref(row), "_blank", "noopener");
    else router.push(rowHref(row));
  };

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line pb-2 lg:flex-nowrap lg:pb-0">
        {views ? <ViewTabs views={views} active={list.view} counts={query.data?.viewCounts} onSelect={list.setView} /> : null}
        <div className="flex min-w-0 flex-1 basis-72 flex-wrap items-center gap-2 lg:justify-end lg:pb-1.5">
          <SearchBox label={searchLabel} value={list.q} onChange={list.setQuery} />
          {filters.some((filter) => !filter.external) ? <FilterButton filters={filters} list={list} /> : null}
        </div>
      </div>
      <FilterChips filters={filters} list={list} />

      {query.isPending ? (
        <SkeletonRows />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} what="this list" />
      ) : rows.length === 0 ? (
        filtered ? (
          <EmptyState
            icon={<SearchX />}
            title="Nothing matches"
            description="Try other words or fewer filters."
            action={<Button onClick={() => list.clearFilters(external)}>Clear search and filters</Button>}
          />
        ) : list.page > 1 ? (
          <EmptyState title="This page is empty" action={<Button onClick={() => list.setPage(1)}>Go to the first page</Button>} />
        ) : (
          <EmptyState {...empty} />
        )
      ) : (
        <>
          <div className={cn("overflow-x-auto transition-opacity duration-150", query.isPlaceholderData && "opacity-60")} aria-busy={query.isPlaceholderData || undefined}>
            <table aria-label={label} className="w-full table-fixed border-collapse text-left" style={{ minWidth: table.getTotalSize() }}>
              <colgroup>
                {visible.map((column) => (
                  <col key={column.id} style={{ width: column.getSize() }} />
                ))}
              </colgroup>
              <thead>
                <tr className="border-b border-line">
                  {visible.map((column) => (
                    <HeaderCell key={column.id} column={byId.get(column.id)!} sort={list.sort} onSort={list.setSort} />
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={(event) => openRow(event, row.original)}
                    className={cn("group h-[58px] border-b border-line", rowHref && "cursor-pointer hover:bg-panel", isUrgent?.(row.original) && "bg-selected hover:bg-selected")}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const column = byId.get(cell.column.id)!;
                      return (
                        <td
                          key={cell.id}
                          className={cn(
                            "truncate px-3 py-1.5 align-middle",
                            column.align === "end" && "text-right tabular-nums",
                            column.locked && "sticky left-0 z-1 bg-canvas group-hover:bg-panel",
                            column.locked && isUrgent?.(row.original) && "bg-selected group-hover:bg-selected",
                          )}
                        >
                          {column.cell(row.original)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
            {summary ? <div className="text-sm text-muted">{summary}</div> : null}
            <Pagination list={list} rowCount={query.data.rowCount} />
          </div>
        </>
      )}
    </div>
  );
}

function HeaderCell<T>({ column, sort, onSort }: { column: DataColumn<T>; sort: string; onSort: (sort: string) => void }) {
  const isUp = sort === column.sort;
  const isDown = sort === `-${column.sort}`;
  const active = Boolean(column.sort) && (isUp || isDown);
  return (
    <th
      scope="col"
      aria-sort={active ? (isUp ? "ascending" : "descending") : undefined}
      className={cn("h-12 px-3 text-sm font-normal text-muted", column.align === "end" && "text-right", column.locked && "sticky left-0 z-2 bg-canvas")}
    >
      {column.sort ? (
        <button
          type="button"
          onClick={() => onSort(isUp ? `-${column.sort}` : column.sort!)}
          className={cn("-mx-1 inline-flex min-h-9 max-w-full items-center gap-1 rounded-lg px-1 hover:text-text pointer-coarse:min-h-11", active && "font-medium text-text")}
        >
          <span className="truncate">{column.header}</span>
          {isDown ? <ChevronDown aria-hidden="true" className="size-3.5 shrink-0" /> : <ChevronUp aria-hidden="true" className={cn("size-3.5 shrink-0", !active && "opacity-50")} />}
        </button>
      ) : (
        <span className="block truncate">{column.header}</span>
      )}
    </th>
  );
}

