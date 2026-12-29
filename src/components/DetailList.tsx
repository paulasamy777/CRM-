import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Facts as a label and a value, one per line. Rows with nothing to show are left out. */
export function DetailList({ rows, className }: { rows: { label: string; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn("divide-y divide-line", className)}>
      {rows
        .filter(({ value }) => value !== null && value !== undefined && value !== "")
        .map(({ label, value }) => (
          <div key={label} className="flex flex-wrap gap-x-4 gap-y-0.5 py-3">
            <dt className="w-36 shrink-0 text-muted">{label}</dt>
            <dd className="min-w-0 flex-1 basis-44 break-words whitespace-pre-line">{value}</dd>
          </div>
        ))}
    </dl>
  );
}
