"use client";

import { NameCell, type DataColumn } from "@/components/data-table";
import { Chip } from "@/components/ui";
import type { RequestRow } from "@/lib/api/schemas/request";
import { formatRelative } from "@/lib/dates";
import { describeDue } from "@/lib/due";
import { formatEgp } from "@/lib/money";
import { routes } from "@/lib/routes";
import { useNow } from "@/lib/useNow";
import { askedFor, QUOTE_STATUS, sourceLabel, tripLength } from "@/lib/requestText";

const NONE = <span className="text-muted">—</span>;

/** What is next for this request, whatever its stage. */
export function RequestStatus({ request }: { request: Pick<RequestRow, "stage" | "replyDueAt" | "lostReason"> & { quote: Pick<NonNullable<RequestRow["quote"]>, "status"> | null } }) {
  const now = useNow();
  if (request.replyDueAt) {
    const due = describeDue({ due: "reply", dueAt: request.replyDueAt }, now);
    return <Chip tone={due.tone}>{due.text}</Chip>;
  }
  if (request.stage === "lost") return <span className="text-muted">{request.lostReason}</span>;
  if (!request.quote) return <span className="text-muted">No quote yet</span>;
  const { label, tone } = QUOTE_STATUS[request.quote.status];
  return tone === "neutral" ? <span className="text-muted">{request.quote.status === "draft" ? "Quote not sent" : label}</span> : <Chip tone={tone}>{label}</Chip>;
}

function Received({ at }: { at: string }) {
  return <>{formatRelative(at, useNow())}</>;
}

export const requestColumns: DataColumn<RequestRow>[] = [
  { id: "school", header: "School", sort: "school", locked: true, size: 250, cell: (row) => <NameCell href={routes.request(row.id)} title={row.schoolName} detail={row.contactName} /> },
  { id: "asked", header: "They asked for", sort: "students", size: 260, cell: askedFor },
  { id: "received", header: "Received", sort: "received", size: 125, cell: (row) => <Received at={row.receivedAt} /> },
  { id: "status", header: "Reply", sort: "reply", size: 190, cell: (row) => <RequestStatus request={row} /> },
  { id: "source", header: "Source", size: 130, cell: (row) => sourceLabel(row.source) },
  { id: "owner", header: "Owner", sort: "owner", size: 140, cell: (row) => row.owner?.name ?? <span className="text-muted">Nobody yet</span> },
  { id: "total", header: "Quote", size: 130, align: "end", hidden: true, cell: (row) => (row.quote ? formatEgp(row.quote.total) : NONE) },
  { id: "length", header: "Length", size: 150, hidden: true, cell: (row) => tripLength(row.days) },
];
