"use client";

import { DndContext } from "@dnd-kit/core";
import { horizontalListSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { UseQueryResult } from "@tanstack/react-query";
import { columnOrderingFeature, columnSizingFeature, columnVisibilityFeature, tableFeatures, useTable, type ColumnDef } from "@tanstack/react-table";
import { ChevronDown, ChevronUp, GripVertical, Rows3, Rows4, SearchX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, type MouseEvent, type ReactNode } from "react";
import { useDateRange } from "@/components/date-range/useDateRange";
import { EmptyState, ErrorState, SkeletonRows } from "@/components/feedback";
import { Button, Checkbox, IconButton } from "@/components/ui";
import type { Page } from "@/lib/api";
import { cn } from "@/lib/cn";
import { BulkBar } from "./BulkBar";
import { ColumnMenu, useColumnDrag } from "./ColumnMenu";
import { EditableCell } from "./EditableCell";
import { ExportMenu } from "./ExportMenu";
import { FilterButton, FilterChips } from "./Filters";
import { Pagination } from "./Pagination";
import { ResizeHandle, useColumnResize, type ColumnResize } from "./resize";
import { SaveView, useSavedViews } from "./SaveView";
import { SearchBox } from "./SearchBox";
import type { DataColumn, FilterSpec, ViewSpec } from "./types";
import type { ListState } from "./useListState";
import { useSelection, type Selection } from "./useSelection";
import { useTableLayout } from "./useTableLayout";
import { useVirtualRows } from "./useVirtualRows";
import { ViewTabs } from "./ViewTabs";

const features = tableFeatures({ columnOrderingFeature, columnSizingFeature, columnVisibilityFeature });
const DEFAULT_SIZE = 150;
const CHECKBOX_WIDTH = 44;
const NO_ROWS: never[] = [];
const ALL_ROWS: ViewSpec[] = [{ key: "", label: "All" }];
const NO_FILTERS: FilterSpec[] = [];

export interface DataTableProps<T extends { id: string }> {
  /** Names the table in preferences and saved views, for example "bookings". */
  id: string;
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
  /** Turns selection on. Returns the buttons for the bar at the bottom. */
  bulkActions?: (selection: Selection<T>) => ReactNode;
  /** Names a row for its checkbox. Needed with `bulkActions`. */
  rowLabel?: (row: T) => string;
  /** Turns the Export button on. The name of the export, such as "bookings". */
  exportKind?: string;
  /** The line under the table, for example the sum of the current view. */
  summary?: ReactNode;
}

/**
 * The one table behind every list (DSH-40 to DSH-46). The server searches, filters, sorts and
 * pages. This component shows the result and writes the choices to the URL.
 */
export function DataTable<T extends { id: string }>({ id, label, columns, list, query, views = ALL_ROWS, filters = NO_FILTERS, searchLabel, rowHref, isUrgent, empty, bulkActions, rowLabel, exportKind, summary }: DataTableProps<T>) {
  const router = useRouter();
  const { setRange } = useDateRange();
  const rows = query.data?.rows ?? NO_ROWS;
  const defs = useMemo(
    () =>
      columns.map((column): ColumnDef<typeof features, T> => ({
        id: column.id,
        header: column.header,
        cell: ({ row }) => column.cell(row.original),
        size: column.size ?? DEFAULT_SIZE,
        minSize: 80,
        meta: column,
      })),
    [columns],
  );
  const saved = useSavedViews(id, list);
  const layout = useTableLayout(id, columns, saved.active, (next) => saved.active && saved.update.mutate({ id: saved.active.id, layout: next }));
  const resize = useColumnResize(layout.widths, layout.setWidths);
  const drag = useColumnDrag(layout);
  const table = useTable({
    features,
    data: rows as T[],
    columns: defs,
    getRowId: (row) => row.id,
    state: {
      columnOrder: layout.columns.map((column) => column.id),
      columnVisibility: Object.fromEntries([...layout.hidden].map((column) => [column, false])),
      columnSizing: resize.widths,
    },
  });
  const visible = table.getVisibleLeafColumns();
  const selected = useSelection(rows as T[], query.data?.rowCount ?? 0, list.params);
  const body = useRef<HTMLTableSectionElement>(null);
  const rowHeight = layout.density === "compact" ? 44 : 58;
  const { slice, before, after } = useVirtualRows(body, rows.length, rowHeight);
  const totalWidth = table.getTotalSize() + (bulkActions ? CHECKBOX_WIDTH : 0);
  const isSized = Object.keys(resize.widths).length > 0;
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
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line pb-2 min-[1400px]:flex-nowrap min-[1400px]:pb-0">
        <ViewTabs
          views={views}
          saved={saved.views}
          active={list.view}
          activeSaved={saved.active?.id}
          counts={query.data?.viewCounts}
          onSelect={list.setView}
          onSelectSaved={list.openSaved}
        >
          <SaveView saved={saved} list={list} layout={layout.layout} />
        </ViewTabs>
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-[1399px]:w-full min-[1400px]:shrink-0 min-[1400px]:flex-nowrap min-[1400px]:pb-1.5">
          <SearchBox label={searchLabel} value={list.q} onChange={list.setQuery} />
          {filters.some((filter) => !filter.external) ? <FilterButton filters={filters} list={list} /> : null}
          <ColumnMenu layout={layout} />
          <DensityButton density={layout.density} onChange={layout.setDensity} />
          {exportKind ? <ExportMenu input={{ kind: exportKind, params: list.params, columns: visible.map((column) => column.id) }} /> : null}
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
        ) : list.params.from ? (
          <EmptyState title="Nothing in this period" description="The date filter hides the rest." action={<Button onClick={() => setRange("")}>Show all dates</Button>} />
        ) : (
          <EmptyState {...empty} />
        )
      ) : (
        <>
          <div className={cn("overflow-x-auto transition-opacity duration-150", query.isPlaceholderData && "opacity-60")} aria-busy={query.isPlaceholderData || undefined}>
            {/* The drag helpers add elements of their own, which a table does not allow inside it. */}
            <DndContext id={`${id}-header`} {...drag}>
              <SortableContext items={visible.map((column) => column.id)} strategy={horizontalListSortingStrategy}>
                <table
                  aria-label={label}
                  className="table-fixed border-collapse text-left"
                  style={{ width: isSized ? totalWidth : "100%", minWidth: isSized ? "100%" : totalWidth }}
                >
                  <colgroup>
                    {bulkActions ? <col style={{ width: CHECKBOX_WIDTH }} /> : null}
                    {visible.map((column) => (
                      <col key={column.id} style={{ width: column.getSize() }} />
                    ))}
                    {/* Takes the space that is left, so chosen widths stay exact. */}
                    {isSized ? <col /> : null}
                  </colgroup>
                  <thead>
                    <tr className="border-b border-line">
                      {bulkActions ? (
                        <th scope="col" className="sticky left-0 z-2 bg-canvas px-3">
                          <Checkbox hideLabel label="Select this page" checked={selected.pageState} onCheckedChange={selected.togglePage} />
                        </th>
                      ) : null}
                      {visible.map((column) => (
                        <HeaderCell key={column.id} column={byId.get(column.id)!} sort={list.sort} onSort={list.setSort} resize={resize} offset={bulkActions ? CHECKBOX_WIDTH : 0} />
                      ))}
                      {isSized ? <td /> : null}
                    </tr>
                  </thead>
              <tbody ref={body}>
                    <SpacerRow height={before} />
                    {table
                      .getRowModel()
                      .rows.slice(...slice)
                      .map((row) => {
                        const item = row.original;
                        const marked = selected.has(item.id) || Boolean(isUrgent?.(item));
                        const sticky = cn("sticky z-1", marked ? "bg-selected" : "bg-canvas group-hover:bg-panel");
                        return (
                          <tr
                            key={row.id}
                            onClick={(event) => openRow(event, item)}
                            style={{ height: rowHeight }}
                            className={cn("group border-b border-line", rowHref && "cursor-pointer", marked ? "bg-selected" : rowHref && "hover:bg-panel")}
                          >
                            {bulkActions ? (
                              <td className={cn("left-0 px-3", sticky)}>
                                <Checkbox hideLabel label={`Select ${rowLabel?.(item) ?? item.id}`} checked={selected.has(item.id)} onCheckedChange={(on) => selected.toggleRow(item, on)} />
                              </td>
                            ) : null}
                            {row.getVisibleCells().map((cell) => {
                              const column = byId.get(cell.column.id)!;
                              return (
                                <td
                                  key={cell.id}
                                  style={column.locked && bulkActions ? { left: CHECKBOX_WIDTH } : undefined}
                                  className={cn("truncate px-3 py-1 align-middle", column.align === "end" && "text-right tabular-nums", column.locked && cn("left-0", sticky))}
                                >
                                  {column.edit && (column.edit.canEdit?.(item) ?? true) ? (
                                    <EditableCell row={item} edit={column.edit}>
                                      {column.cell(item)}
                                    </EditableCell>
                                  ) : (
                                    column.cell(item)
                                  )}
                                </td>
                              );
                            })}
                            {isSized ? <td /> : null}
                          </tr>
                        );
                      })}
                    <SpacerRow height={after} />
              </tbody>
                </table>
              </SortableContext>
            </DndContext>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
            {summary ? <div className="text-sm text-muted">{summary}</div> : null}
            <Pagination list={list} rowCount={query.data.rowCount} />
          </div>
        </>
      )}
      {bulkActions ? (
        <BulkBar state={selected} rowCount={query.data?.rowCount ?? 0}>
          {bulkActions(selected.selection)}
        </BulkBar>
      ) : null}
    </div>
  );
}

/** Stands in for the rows above or below the screen. */
const SpacerRow = ({ height }: { height: number }) => (height > 0 ? <tr aria-hidden="true" style={{ height }} /> : null);

function DensityButton({ density, onChange }: { density: "comfortable" | "compact"; onChange: (density: "comfortable" | "compact") => void }) {
  const compact = density === "compact";
  return (
    <IconButton label="Compact rows" aria-pressed={compact} variant="outline" size="md" onClick={() => onChange(compact ? "comfortable" : "compact")} className="aria-pressed:bg-subtle">
      {compact ? <Rows4 /> : <Rows3 />}
    </IconButton>
  );
}

function HeaderCell<T>({ column, sort, onSort, resize, offset }: { column: DataColumn<T>; sort: string; onSort: (sort: string) => void; resize: ColumnResize; offset: number }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: column.id, disabled: column.locked });
  const isUp = sort === column.sort;
  const isDown = sort === `-${column.sort}`;
  const active = Boolean(column.sort) && (isUp || isDown);
  return (
    <th
      ref={setNodeRef}
      scope="col"
      data-column={column.id}
      aria-sort={active ? (isUp ? "ascending" : "descending") : undefined}
      style={{ transform: CSS.Translate.toString(transform), transition, left: column.locked ? offset : undefined }}
      className={cn("group/head relative h-12 px-3 text-sm font-normal text-muted", column.locked && "sticky z-2 bg-canvas", isDragging && "z-3 bg-canvas shadow-float")}
    >
      <span className={cn("flex min-w-0 items-center gap-1", column.align === "end" && "justify-end")}>
        {column.locked ? null : (
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Move ${column.header}`}
            className="-ml-2 hidden h-8 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-md hover:bg-subtle lg:flex pointer-coarse:hidden"
          >
            <GripVertical aria-hidden="true" className="size-3.5" />
          </button>
        )}
        {column.sort ? (
          <button
            type="button"
            onClick={() => onSort(isUp ? `-${column.sort}` : column.sort!)}
            className={cn("-mx-1 inline-flex min-h-9 min-w-0 items-center gap-1 rounded-lg px-1 hover:text-text pointer-coarse:min-h-11", active && "font-medium text-text")}
          >
            <span className="truncate">{column.header}</span>
            {isDown ? <ChevronDown aria-hidden="true" className="size-3.5 shrink-0" /> : <ChevronUp aria-hidden="true" className={cn("size-3.5 shrink-0", !active && "opacity-50")} />}
          </button>
        ) : (
          <span className="truncate">{column.header}</span>
        )}
      </span>
      <ResizeHandle label={column.header} column={column.id} size={column.size ?? DEFAULT_SIZE} resize={resize} />
    </th>
  );
}
