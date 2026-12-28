"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "@/components/ui";
import { PAGE_SIZES, type ListState } from "./useListState";

export function Pagination({ list, rowCount }: { list: ListState; rowCount: number }) {
  const { page, pageSize } = list;
  const last = Math.max(1, Math.ceil(rowCount / pageSize));
  const from = (page - 1) * pageSize + 1;
  return (
    <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2">
      {rowCount > PAGE_SIZES[0] ? (
        <label className="flex items-center gap-2 text-sm text-muted">
          Rows per page
          <select
            value={pageSize}
            onChange={(event) => list.setPageSize(Number(event.target.value))}
            className="h-9 rounded-lg border border-line bg-canvas px-2 text-base text-text pointer-coarse:h-11"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size}>{size}</option>
            ))}
          </select>
        </label>
      ) : null}
      <nav aria-label="Pages" className="flex items-center gap-1">
        <span aria-live="polite" className="mr-2 text-sm text-muted tabular-nums">
          {rowCount === 0 ? "0" : `${Math.min(from, rowCount)}–${Math.min(page * pageSize, rowCount)}`} of {rowCount}
        </span>
        <IconButton label="Previous page" variant="outline" disabled={page <= 1} onClick={() => list.setPage(Math.min(page - 1, last))}>
          <ChevronLeft />
        </IconButton>
        <IconButton label="Next page" variant="outline" disabled={page >= last} onClick={() => list.setPage(page + 1)}>
          <ChevronRight />
        </IconButton>
      </nav>
    </div>
  );
}
