"use client";

import type { ReactNode } from "react";
import type { SavedView } from "@/lib/api/schemas/saved-view";
import type { ViewSpec } from "./types";

const tab =
  "-outline-offset-2 flex h-11 shrink-0 items-center border-b-2 border-transparent px-3 text-sm whitespace-nowrap text-muted transition-colors duration-150 hover:text-text aria-pressed:border-strong aria-pressed:font-medium aria-pressed:text-text";

/** The scrolling row of views. They are buttons, because the built-in ones keep the other filters in the URL. */
export function ViewTabs({
  views,
  saved,
  active,
  activeSaved,
  counts,
  onSelect,
  onSelectSaved,
  children,
}: {
  views: readonly ViewSpec[];
  saved: readonly SavedView[];
  active: string;
  activeSaved: string | undefined;
  counts?: Record<string, number>;
  onSelect: (key: string) => void;
  onSelectSaved: (view: SavedView) => void;
  children?: ReactNode;
}) {
  return (
    <div role="group" aria-label="Views" className="flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] max-[1399px]:basis-full">
      {views.map((view) => {
        const count = activeSaved ? undefined : counts?.[view.key || "all"];
        return (
          <button key={view.key} type="button" aria-pressed={!activeSaved && view.key === active} onClick={() => onSelect(view.key)} className={tab}>
            {view.label}
            {count === undefined ? null : <span className="tabular-nums">&nbsp;· {count}</span>}
          </button>
        );
      })}
      {saved.map((view) => (
        <button key={view.id} type="button" aria-pressed={view.id === activeSaved} onClick={() => onSelectSaved(view)} className={tab}>
          {view.name}
        </button>
      ))}
      {children}
    </div>
  );
}
