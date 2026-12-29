"use client";

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { DataTable, NameCell, useListState, type DataColumn } from "@/components/data-table";
import { DateRangeChip, useDateRange } from "@/components/date-range";
import { DetailList } from "@/components/DetailList";
import { useMoneyChanged } from "@/components/payments/useBookingSaved";
import { PageBody } from "@/components/shell/PageHeader";
import { Button, ReasonDialog, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { PaymentIssue } from "@/lib/api/schemas/payment";
import { useCan } from "@/lib/auth/Can";
import { formatDateTime } from "@/lib/dates";
import { formatAmount, formatEgp } from "@/lib/money";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { PaymentsHeader } from "./PaymentsHeader";

const NO_KEYS: string[] = [];
const VIEWS = [
  { key: "open", label: "Open" },
  { key: "resolved", label: "Resolved" },
];
const EMPTY: Record<string, { title: string; description: string }> = {
  open: { title: "No payment issues", description: "A payment with a wrong amount or currency, or one that came after the hold ended, shows up here." },
  resolved: { title: "Nothing resolved in this period", description: "Pick a longer period to see earlier ones." },
};
const KINDS: Record<PaymentIssue["kind"], string> = { amount: "Wrong amount", currency: "Wrong currency", late: "Arrived after the hold ended" };

const receivedText = ({ received, currency }: PaymentIssue) => `${currency} ${formatAmount(received)}`;

export function IssuesScreen() {
  const { params: dates } = useDateRange();
  const list = useListState(NO_KEYS, { view: "open", sort: "received", dates: (_filters, view) => (view === "open" ? {} : dates) });
  const query = useQuery({ queryKey: queryKeys.payments.issues(list.params), queryFn: ({ signal }) => api.payments.issues(list.params, signal), placeholderData: keepPreviousData, refetchInterval: 60_000 });
  const canResolve = useCan("payments.record");
  const [issue, setIssue] = useState<PaymentIssue | null>(null);
  const columns = useMemo<DataColumn<PaymentIssue>[]>(
    () => [
      { id: "family", header: "Family", sort: "name", locked: true, size: 230, cell: (row) => <NameCell href={routes.booking(row.bookingId)} title={row.travellerName} detail={`Booked by ${row.bookerName}`} /> },
      { id: "issue", header: "Issue", size: 230, cell: (row) => <NameCell title={KINDS[row.kind]} detail={row.tripName} /> },
      { id: "expected", header: "Expected", size: 120, align: "end", cell: (row) => formatEgp(row.expected) },
      { id: "received", header: "Received", size: 120, align: "end", cell: receivedText },
      { id: "at", header: "Arrived", sort: "received", size: 190, cell: (row) => formatDateTime(row.receivedAt) },
      {
        id: "actions",
        header: list.view === "resolved" ? "How it ended" : "Actions",
        size: 210,
        cell: (row) =>
          row.status === "resolved" ? (
            <NameCell title={<span className="font-normal">{row.resolution}</span>} detail={`By ${row.resolvedBy}`} />
          ) : canResolve ? (
            <Button size="sm" aria-label={`Resolve the issue of ${row.travellerName}`} onClick={() => setIssue(row)}>
              Resolve
            </Button>
          ) : null,
      },
    ],
    [canResolve, list.view],
  );
  return (
    <>
      <PaymentsHeader active="issues" badge={list.view === "open" ? null : <DateRangeChip />} />
      <PageBody>
        <DataTable id="issues" label="Payment issues" columns={columns} list={list} query={query} views={VIEWS} searchLabel="Search students or parents" rowHref={(row) => routes.booking(row.bookingId)} empty={EMPTY[list.view] ?? EMPTY.open} />
      </PageBody>
      {issue ? <ResolveDialog issue={issue} onClose={() => setIssue(null)} /> : null}
    </>
  );
}

function ResolveDialog({ issue, onClose }: { issue: PaymentIssue; onClose: () => void }) {
  const changed = useMoneyChanged();
  const resolve = useMutation({
    mutationFn: (reason: string) => api.payments.resolveIssue(issue.id, reason),
    onSuccess: () => {
      changed();
      toast.success("Issue resolved");
      onClose();
    },
  });
  return (
    <ReasonDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Resolve payment issue"
      description="This only closes the issue. Sort out the money first, from the booking or with Paymob."
      confirmLabel="Resolve"
      hint="Say what was done. Saved in the history with your name."
      pending={resolve.isPending}
      error={resolve.isError ? getErrorMessage(resolve.error) : undefined}
      onConfirm={(reason) => resolve.mutate(reason)}
    >
      <DetailList
        className="border-y border-line"
        rows={[
          { label: "Student", value: issue.travellerName },
          { label: "Issue", value: KINDS[issue.kind] },
          { label: "Expected", value: formatEgp(issue.expected) },
          { label: "Received", value: `${receivedText(issue)}, ${formatDateTime(issue.receivedAt)}` },
        ]}
      />
    </ReasonDialog>
  );
}
