"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useQueryState } from "nuqs";
import { useMemo } from "react";
import { DataTable, NameCell, useListState, type DataColumn } from "@/components/data-table";
import { DateRangeChip, useDateRange } from "@/components/date-range";
import { PageBody } from "@/components/shell/PageHeader";
import { StatusChip } from "@/components/status/StatusChip";
import { Button } from "@/components/ui";
import { api } from "@/lib/api";
import type { CancellationRow } from "@/lib/api/schemas/payment";
import { formatDate, formatRelative } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { useNow } from "@/lib/useNow";
import { CancellationDialog } from "./CancellationDialog";
import { PaymentsHeader } from "./PaymentsHeader";

const NO_KEYS: string[] = [];
const VIEWS = [
  { key: "waiting", label: "Waiting" },
  { key: "processing", label: "Processing" },
  { key: "done", label: "Done" },
];
const EMPTY: Record<string, { title: string; description: string }> = {
  waiting: { title: "No cancellations are waiting", description: "When a family asks to cancel, the request shows up here. The seat stays theirs until you decide." },
  processing: { title: "No refunds are on their way", description: "Card refunds stay here until Paymob confirms them." },
  done: { title: "No decided requests in this period", description: "Pick a longer period to see earlier ones." },
};

const Ago = ({ at }: { at: string }) => <>{formatRelative(at, useNow())}</>;

export function CancellationsScreen() {
  const { params: dates } = useDateRange();
  const list = useListState(NO_KEYS, { view: "waiting", sort: "requested", dates: (_filters, view) => (view === "done" ? dates : {}) });
  const query = useQuery({
    queryKey: queryKeys.payments.cancellations(list.params),
    queryFn: ({ signal }) => api.cancellations.list(list.params, signal),
    placeholderData: keepPreviousData,
    refetchInterval: ({ state }) => (state.data?.rows.some((row) => row.status === "processing") ? 3_000 : 60_000),
  });
  // In the URL, so the booking page and a shared link open the right request.
  const [review, setReview] = useQueryState("review", { history: "push" });
  const columns = useMemo<DataColumn<CancellationRow>[]>(
    () => [
      { id: "family", header: "Family", sort: "name", locked: true, size: 230, cell: (row) => <NameCell href={routes.booking(row.bookingId)} title={row.travellerName} detail={`Booked by ${row.bookerName}`} /> },
      { id: "trip", header: "Trip", sort: "trip", size: 210, cell: (row) => <NameCell title={<span className="font-normal">{row.tripName}</span>} detail={`Leaves ${formatDate(row.departure)}`} /> },
      { id: "requested", header: "Asked", sort: "requested", size: 130, cell: (row) => <Ago at={row.requestedAt} /> },
      { id: "paid", header: "Paid", size: 120, align: "end", cell: (row) => formatEgp(row.paid) },
      { id: "refund", header: list.view === "waiting" ? "Suggested refund" : "Refund", size: 145, align: "end", cell: (row) => formatEgp(row.refund) },
      { id: "status", header: "Status", size: 170, cell: (row) => <StatusChip kind="cancellation" status={row.status} /> },
      {
        id: "actions",
        header: "Actions",
        size: 110,
        cell: (row) => {
          const label = row.status === "requested" || row.status === "failed" ? "Review" : "Open";
          return (
            <Button size="sm" aria-label={`${label} the request of ${row.travellerName}`} onClick={() => setReview(row.id)}>
              {label}
            </Button>
          );
        },
      },
    ],
    [list.view, setReview],
  );
  return (
    <>
      <PaymentsHeader active="cancellations" badge={list.view === "done" ? <DateRangeChip /> : null} />
      <PageBody>
        <DataTable id="cancellations" label="Cancellations" columns={columns} list={list} query={query} views={VIEWS} searchLabel="Search students or parents" empty={EMPTY[list.view] ?? EMPTY.waiting} />
      </PageBody>
      {review ? <CancellationDialog key={review} id={review} onClose={() => setReview(null, { history: "replace" })} /> : null}
    </>
  );
}
