"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";
import type { HistoryEntry } from "@/lib/api/schemas/common";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/dates";

export function HistoryList({ entries }: { entries: readonly HistoryEntry[] }) {
  return (
    <ol className="divide-y divide-line">
      {entries.map((entry) => (
        <li key={entry.id} className="py-3">
          <p>
            <span className="font-medium">{entry.action}</span>
            {entry.before !== null && entry.after !== null ? (
              <>
                : <span className="text-muted">{entry.before}</span> to {entry.after}
              </>
            ) : entry.after ? (
              `: ${entry.after}`
            ) : null}
          </p>
          {entry.reason ? <p className="break-words">“{entry.reason}”</p> : null}
          <p className="text-sm text-muted">
            {entry.by}, {formatDateTime(entry.at)}
          </p>
        </li>
      ))}
    </ol>
  );
}

/** Closed until someone asks for it. */
export function History({ entries }: { entries: readonly HistoryEntry[] }) {
  const [open, setOpen] = useState(false);
  if (entries.length === 0) return null;
  return (
    <section>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="-ml-1 flex min-h-11 items-center gap-1.5 rounded-lg px-1 font-medium hover:underline">
        {open ? "Hide" : "Show"} history ({entries.length})
        <ChevronRight aria-hidden="true" className={cn("size-4 transition-transform duration-150", open && "rotate-90")} />
      </button>
      {open ? <HistoryList entries={entries} /> : null}
    </section>
  );
}
