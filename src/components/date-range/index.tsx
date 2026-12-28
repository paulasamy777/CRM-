"use client";

import { CalendarDays, ChevronDown, X } from "lucide-react";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/feedback";
import { Button, Panel } from "@/components/ui";
import { cn } from "@/lib/cn";
import { customRange, RANGE_PRESETS, rangeLabel } from "@/lib/range";
import { useDateRange } from "./useDateRange";

export { useDateRange } from "./useDateRange";

// Loaded when someone opens the filter (design 12.4).
const Calendar = dynamic(() => import("./Calendar"), { loading: () => <Skeleton className="h-72" /> });

/** One trigger with the current range. A popover on wide screens, a drawer on phones. */
export function GlobalDateFilter() {
  const { range, days, setRange } = useDateRange();
  return (
    <Panel
      title="Dates"
      className="p-2"
      trigger={
        <button
          type="button"
          className="flex h-10 w-full items-center gap-2.5 rounded-control border border-transparent px-3 text-left text-[15px] transition-colors duration-150 hover:bg-subtle data-[state=open]:bg-subtle pointer-coarse:h-11"
        >
          <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-muted" />
          <span className="min-w-0 flex-1 truncate">
            <span className="sr-only">Dates: </span>
            {rangeLabel(range)}
          </span>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted" />
        </button>
      }
    >
      {(close) => {
        const choose = (next: string) => {
          setRange(next);
          close();
        };
        return (
          <>
            <ul className="mb-2 border-b border-line pb-2">
              {RANGE_PRESETS.map((preset) => (
                <li key={preset.value}>
                  <button
                    type="button"
                    aria-pressed={preset.value === range}
                    onClick={() => choose(preset.value)}
                    className={cn("flex h-9 w-full items-center rounded-lg px-3 text-left text-muted hover:bg-subtle hover:text-text pointer-coarse:h-11", preset.value === range && "bg-subtle font-medium text-text")}
                  >
                    {preset.label}
                  </button>
                </li>
              ))}
            </ul>
            <Calendar value={days} onChange={(span) => choose(customRange(span))} />
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" disabled={!range} onClick={() => choose("")}>
                Reset
              </Button>
            </div>
          </>
        );
      }}
    </Panel>
  );
}

/** Goes next to the title of a page that uses the filter, so nobody misreads a filtered total. */
export function DateRangeChip() {
  const { range, setRange } = useDateRange();
  if (!range) return null;
  return (
    <button
      type="button"
      onClick={() => setRange("")}
      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line pr-2 pl-3 text-sm font-normal hover:bg-subtle pointer-coarse:h-11"
    >
      {rangeLabel(range)}
      <X aria-hidden="true" className="size-3.5 text-muted" />
      <span className="sr-only">Remove the date filter</span>
    </button>
  );
}
