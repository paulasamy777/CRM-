"use client";

import { useId, useState, type ReactNode } from "react";
import { Button, Card } from "@/components/ui";
import { cn } from "@/lib/cn";

export interface ChartTable {
  columns: string[];
  rows: (string | number)[][];
}

export function Legend({ items }: { items: { label: string; color: string; value?: ReactNode }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2">
          <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", item.color)} />
          <span className="text-muted">{item.label}</span>
          {item.value === undefined ? null : <span className="font-medium tabular-nums">{item.value}</span>}
        </li>
      ))}
    </ul>
  );
}

/** A chart with one sentence that says what it shows, and the same numbers as a table (design 12.2). */
export function ChartCard({ title, summary, legend, table, children, className }: { title: string; summary: string; legend?: ReactNode; table: ChartTable; children: ReactNode; className?: string }) {
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  return (
    <Card aria-labelledby={id} className={cn("flex flex-col gap-4 p-4 sm:p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={id}>{title}</h2>
          <p className="text-sm text-muted">{summary}</p>
        </div>
        <Button variant="ghost" size="sm" aria-pressed={asTable} onClick={() => setAsTable(!asTable)} className="-mt-1 -mr-2 text-muted">
          {asTable ? "Chart" : "Table"}
          <span className="sr-only"> of {title}</span>
        </Button>
      </div>
      {asTable ? (
        <div tabIndex={0} className="max-h-72 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-canvas">
              <tr className="border-b border-line">
                {table.columns.map((column, index) => (
                  <th key={column} scope="col" className={cn("py-2 pr-4 font-normal text-muted", index > 0 && "text-right last:pr-0")}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, index) => (
                <tr key={index} className="border-b border-line last:border-0">
                  {row.map((cell, column) => (
                    <td key={column} className={cn("py-2 pr-4 whitespace-nowrap", column > 0 && "text-right tabular-nums last:pr-0")}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {legend}
          {/* The sentence above and the table hold the same facts, so the drawing stays silent. */}
          <div aria-hidden="true" className="min-h-0 flex-1">
            {children}
          </div>
        </>
      )}
    </Card>
  );
}
