"use client";

import { cn } from "@/lib/cn";
import type { ViewSpec } from "./types";

/** The scrolling row of views. They are buttons, because they keep the other filters in the URL. */
export function ViewTabs({ views, active, counts, onSelect }: { views: readonly ViewSpec[]; active: string; counts?: Record<string, number>; onSelect: (key: string) => void }) {
  return (
    <div role="group" aria-label="Views" className="flex min-w-0 overflow-x-auto [scrollbar-width:none]">
      {views.map((view) => {
        const count = counts?.[view.key || "all"];
        return (
          <button
            key={view.key}
            type="button"
            aria-pressed={view.key === active}
            onClick={() => onSelect(view.key)}
            className={cn(
              "-outline-offset-2 flex h-11 shrink-0 items-center border-b-2 border-transparent px-3 text-sm whitespace-nowrap text-muted transition-colors duration-150 hover:text-text",
              view.key === active && "border-strong font-medium text-text",
            )}
          >
            {view.label}
            {count === undefined ? null : <span className="tabular-nums">&nbsp;· {count}</span>}
          </button>
        );
      })}
    </div>
  );
}
