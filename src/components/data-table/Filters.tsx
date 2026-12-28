"use client";

import { ListFilter, X } from "lucide-react";
import { Button, Checkbox, Panel } from "@/components/ui";
import type { FilterSpec } from "./types";
import type { ListState } from "./useListState";

export function FilterButton({ filters, list }: { filters: readonly FilterSpec[]; list: ListState }) {
  const shown = filters.filter((filter) => !filter.external);
  const count = shown.reduce((sum, filter) => sum + list.filters[filter.key].length, 0);
  return (
    <Panel
      title="Filter"
      align="end"
      trigger={
        <Button icon={<ListFilter />}>
          Filter
          {count ? (
            <span className="tabular-nums">
              · {count}
              <span className="sr-only"> on</span>
            </span>
          ) : null}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        {shown.map((filter) => (
          <fieldset key={filter.key} className="min-w-0">
            <legend className="mb-2 text-sm font-medium">{filter.label}</legend>
            <div className="flex flex-col gap-2.5 pointer-coarse:gap-4">
              {filter.options.map((option) => {
                const chosen = list.filters[filter.key];
                return (
                  <Checkbox
                    key={option.value}
                    label={option.label}
                    checked={chosen.includes(option.value)}
                    onCheckedChange={(on) => list.setFilter(filter.key, on ? [...chosen, option.value] : chosen.filter((value) => value !== option.value))}
                  />
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
    </Panel>
  );
}

/** One removable chip per chosen value, so nobody misreads a filtered list. */
export function FilterChips({ filters, list }: { filters: readonly FilterSpec[]; list: ListState }) {
  const chips = filters
    .filter((filter) => !filter.external)
    .flatMap((filter) =>
      list.filters[filter.key].map((value) => ({
        filter,
        value,
        label: filter.options.find((option) => option.value === value)?.label ?? value,
      })),
    );
  if (chips.length === 0) return null;
  return (
    <ul aria-label="Filters in use" className="flex flex-wrap items-center gap-2 py-3">
      {chips.map(({ filter, value, label }) => (
        <li key={`${filter.key}:${value}`}>
          <button
            type="button"
            onClick={() => list.setFilter(filter.key, list.filters[filter.key].filter((item) => item !== value))}
            className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border border-line bg-panel pr-2 pl-3 text-sm hover:bg-subtle pointer-coarse:h-11"
          >
            <span className="truncate">
              <span className="text-muted">{filter.label}:</span> {label}
            </span>
            <X aria-hidden="true" className="size-3.5 shrink-0 text-muted" />
            <span className="sr-only">Remove this filter</span>
          </button>
        </li>
      ))}
      <li>
        <Button variant="ghost" size="sm" onClick={() => list.clearFilters(filters.filter((filter) => filter.external).map((filter) => filter.key))}>
          Clear all
        </Button>
      </li>
    </ul>
  );
}
