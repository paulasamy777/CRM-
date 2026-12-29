"use client";

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { DataTable, NameCell, useListState, type DataColumn } from "@/components/data-table";
import { DateRangeChip, useDateRange } from "@/components/date-range";
import { DetailList } from "@/components/DetailList";
import { FileViewer } from "@/components/FileViewer";
import { useMoneyChanged } from "@/components/payments/useBookingSaved";
import { SaveError } from "@/components/SaveError";
import { PageBody } from "@/components/shell/PageHeader";
import { Button, Chip, Dialog, ReasonDialog, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { Receipt } from "@/lib/api/schemas/payment";
import { useCan } from "@/lib/auth/Can";
import { formatDateTime, formatRelative } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { useNow } from "@/lib/useNow";
import { PaymentsHeader } from "./PaymentsHeader";

const NO_KEYS: string[] = [];
const VIEWS = [
  { key: "waiting", label: "Waiting" },
  { key: "accepted", label: "Accepted" },
  { key: "rejected", label: "Rejected" },
];
const EMPTY: Record<string, { title: string; description: string }> = {
  waiting: { title: "No receipts are waiting", description: "InstaPay receipts that families upload show up here, oldest first." },
  accepted: { title: "No accepted receipts in this period", description: "Pick a longer period to see earlier ones." },
  rejected: { title: "No rejected receipts in this period", description: "Pick a longer period to see earlier ones." },
};
const REJECT_REASONS = ["The amount is not the installment amount.", "The transfer has not arrived in our account.", "The receipt is for another account.", "The photo is blurry, so we cannot read it."];

const Ago = ({ at }: { at: string }) => <>{formatRelative(at, useNow())}</>;

function Difference({ receipt: { claimed, expected } }: { receipt: Receipt }) {
  if (claimed === expected) return <Chip tone="success">Same amount</Chip>;
  return <Chip tone="warning">{`${formatEgp(Math.abs(claimed - expected))} ${claimed < expected ? "less" : "more"}`}</Chip>;
}

export function ReceiptsScreen() {
  const { params: dates } = useDateRange();
  const list = useListState(NO_KEYS, { view: "waiting", sort: "sent", dates: (_filters, view) => (view === "waiting" ? {} : dates) });
  const query = useQuery({ queryKey: queryKeys.payments.receipts(list.params), queryFn: ({ signal }) => api.payments.receipts(list.params, signal), placeholderData: keepPreviousData, refetchInterval: 60_000 });
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const columns = useMemo<DataColumn<Receipt>[]>(
    () => [
      { id: "family", header: "Family", sort: "name", locked: true, size: 230, cell: (row) => <NameCell href={routes.booking(row.bookingId)} title={row.travellerName} detail={`Booked by ${row.bookerName}`} /> },
      { id: "installment", header: "Installment", size: 220, cell: (row) => <NameCell title={<span className="font-normal">{row.label}</span>} detail={row.tripName} /> },
      { id: "expected", header: "Expected", size: 120, align: "end", cell: (row) => formatEgp(row.expected) },
      { id: "claimed", header: "Family wrote", size: 130, align: "end", cell: (row) => formatEgp(row.claimed) },
      { id: "check", header: "Check", size: 160, cell: (row) => (row.status === "waiting" ? <Difference receipt={row} /> : <span className="text-muted">{row.rejectionReason ?? `By ${row.reviewedBy}`}</span>) },
      { id: "sent", header: "Sent", sort: "sent", size: 130, cell: (row) => <Ago at={row.submittedAt} /> },
      {
        id: "actions",
        header: "Actions",
        size: 110,
        cell: (row) => (
          <Button size="sm" aria-label={`${row.status === "waiting" ? "Review" : "Open"} the receipt of ${row.travellerName}`} onClick={() => setReceipt(row)}>
            {row.status === "waiting" ? "Review" : "Open"}
          </Button>
        ),
      },
    ],
    [],
  );
  return (
    <>
      <PaymentsHeader active="receipts" badge={list.view === "waiting" ? null : <DateRangeChip />} />
      <PageBody>
        <DataTable id="receipts" label="InstaPay receipts" columns={columns} list={list} query={query} views={VIEWS} searchLabel="Search students, parents or references" empty={EMPTY[list.view] ?? EMPTY.waiting} />
      </PageBody>
      {receipt ? <ReceiptDialog receipt={receipt} onReload={() => query.refetch()} onClose={() => setReceipt(null)} /> : null}
    </>
  );
}

function ReceiptDialog({ receipt, onReload, onClose }: { receipt: Receipt; onReload: () => void; onClose: () => void }) {
  const { id, travellerName, expected, claimed } = receipt;
  const changed = useMoneyChanged();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [rejecting, setRejecting] = useState(false);
  const canDecide = useCan("payments.record") && receipt.status === "waiting";
  const done = (message: string) => () => {
    changed();
    toast.success(message);
    onClose();
  };
  const accept = useMutation({ mutationFn: () => api.payments.acceptReceipt(id, idempotencyKey), onSuccess: done(`${formatEgp(expected)} recorded for ${travellerName}`) });
  const reject = useMutation({ mutationFn: (reason: string) => api.payments.rejectReceipt(id, reason), onSuccess: done("Receipt rejected") });

  if (rejecting)
    return (
      <ReasonDialog
        open
        onOpenChange={(open) => !open && setRejecting(false)}
        title={`Reject ${travellerName}'s receipt`}
        description="The installment stays unpaid until the family sends another receipt or pays another way."
        suggestions={REJECT_REASONS}
        confirmLabel="Reject"
        danger
        pending={reject.isPending}
        error={reject.isError ? getErrorMessage(reject.error) : undefined}
        onConfirm={(reason) => reject.mutate(reason)}
      />
    );
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !accept.isPending && onClose()}
      size="lg"
      title={`${travellerName}'s receipt`}
      description={`${receipt.label} · ${receipt.tripName}`}
      footer={
        canDecide ? (
          <>
            <Button disabled={accept.isPending} onClick={() => setRejecting(true)}>
              Reject
            </Button>
            <Button variant="primary" loading={accept.isPending} onClick={() => accept.mutate()}>
              Accept {formatEgp(expected)}
            </Button>
          </>
        ) : null
      }
    >
      <div className="grid items-start gap-x-6 gap-y-4 sm:grid-cols-2">
        <FileViewer url={receipt.file.url} kind={receipt.file.kind} label="Receipt" onExpired={onReload} />
        <div className="min-w-0">
          <p className="text-muted">Expected</p>
          <p className="text-3xl font-semibold tracking-tight tabular-nums">{formatEgp(expected)}</p>
          <DetailList
            narrow
            className="mt-3 border-t border-line"
            rows={[
              { label: "Family wrote", value: formatEgp(claimed) },
              { label: "Reference", value: receipt.reference ?? "Not given" },
              { label: "Sent", value: formatDateTime(receipt.submittedAt) },
              { label: "Reviewed by", value: receipt.reviewedBy },
              { label: "Reason", value: receipt.rejectionReason },
            ]}
          />
          {canDecide && claimed !== expected ? (
            <p className="mt-2 rounded-control border border-warning-line bg-warning-bg p-3 text-sm">
              Accepting records {formatEgp(expected)}. If another amount arrived, reject this receipt, and record what arrived from the booking as a manual correction.
            </p>
          ) : null}
        </div>
      </div>
      <SaveError error={accept.error} />
    </Dialog>
  );
}
