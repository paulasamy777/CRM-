import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Facts as a label and a value, one per line. Rows with nothing to show are left out. */
export function DetailList({ rows, className, narrow }: { rows: { label: string; value: ReactNode }[]; className?: string; /** For side cards: a smaller label, so short values stay on the same line. */ narrow?: boolean }) {
  return (
    <dl className={cn("divide-y divide-line", className)}>
      {rows
        .filter(({ value }) => value !== null && value !== undefined && value !== "")
        .map(({ label, value }) => (
          <div key={label} className="flex flex-wrap gap-x-4 gap-y-0.5 py-3">
            <dt className={cn("shrink-0 text-muted", narrow ? "w-27" : "w-36")}>{label}</dt>
            <dd className={cn("min-w-0 flex-1 break-words whitespace-pre-line", narrow ? "basis-28" : "basis-44")}>{value}</dd>
          </div>
        ))}
    </dl>
  );
}
