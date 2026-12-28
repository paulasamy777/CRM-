"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button, IconButton } from "@/components/ui";
import type { SelectionState } from "./useSelection";

/** Floats at the bottom while something is selected. */
export function BulkBar<T extends { id: string }>({ state, rowCount, children }: { state: SelectionState<T>; rowCount: number; children: ReactNode }) {
  const { selection, canSelectAll, selectAll } = state;
  const text = `${selection.isAll ? "All " : ""}${selection.count} selected`;
  return (
    <>
      <p aria-live="polite" className="sr-only">
        {selection.count ? text : ""}
      </p>
      {selection.count === 0 ? null : (
        <>
          {/* Leaves room, so the bar never covers the last row or the page buttons. */}
          <div aria-hidden="true" className="h-24" />
          <div className="pointer-events-none fixed inset-x-3 bottom-4 z-20 flex justify-center lg:left-[17rem]">
            <div
              role="region"
              aria-label="Selected rows"
              className="pointer-events-auto flex max-w-full animate-[pop-in_150ms_ease-out] items-center gap-2 overflow-x-auto rounded-dialog border border-line bg-canvas p-2 pl-4 shadow-float"
            >
              <span className="text-sm font-medium whitespace-nowrap tabular-nums">{text}</span>
              {canSelectAll ? (
                <Button variant="ghost" size="sm" onClick={selectAll}>
                  Select all {rowCount}
                </Button>
              ) : null}
              <span aria-hidden="true" className="mx-1 h-6 w-px shrink-0 bg-line" />
              {children}
              <IconButton label="Clear selection" onClick={selection.clear}>
                <X />
              </IconButton>
            </div>
          </div>
        </>
      )}
    </>
  );
}
