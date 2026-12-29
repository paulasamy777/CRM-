"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Ellipsis, Send } from "lucide-react";
import { useMemo, useState } from "react";
import { DataTable, NameCell, useListState, type DataColumn, type Selection } from "@/components/data-table";
import { DateRangeChip, useDateRange } from "@/components/date-range";
import { RecordPaymentDialog } from "@/components/payments/RecordPaymentDialog";
import { WaiveDialog } from "@/components/payments/WaiveDialog";
import { ReminderDialog } from "@/components/reminders/ReminderDialog";
import { PageBody } from "@/components/shell/PageHeader";
import { StatusChip } from "@/components/status/StatusChip";
import { Button, IconButton, Menu, MenuItem } from "@/components/ui";
import { api } from "@/lib/api";
import type { InstallmentRow } from "@/lib/api/schemas/payment";
import { useCan } from "@/lib/auth/Can";
import { formatDate } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { PaymentsHeader } from "./PaymentsHeader";

const FILTER_KEYS = ["trip", "method"];
const VIEWS = [
  { key: "overdue", label: "Overdue" },
  { key: "due", label: "Not paid yet" },
  { key: "paid", label: "Paid" },
  { key: "all", label: "All" },
];
const METHODS = { card: "Card", instapay: "InstaPay", cash: "Cash", manual: "Manual correction" };
const EMPTY: Record<string, { title: string; description: string }> = {
  overdue: { title: "Nothing is overdue", description: "Installments show up here the day after they were due." },
  due: { title: "Nothing left to pay in this period", description: "Pick a longer period to see later installments." },
  paid: { title: "No payments in this period", description: "Pick a longer period to see earlier payments." },
  all: { title: "No installments in this period", description: "Pick a longer period to see more." },
};
const NONE = <span className="text-muted">—</span>;

type Open = { kind: "record" | "waive"; row: InstallmentRow } | { kind: "remind"; ids: string[]; selection?: Selection<InstallmentRow> } | null;

function createColumns({ setOpen, view, showFinance }: { setOpen: (open: Open) => void; view: string; showFinance: boolean }): DataColumn<InstallmentRow>[] {
  const isPaid = view === "paid";
  return [
    {
      id: "family",
      header: "Family",
      sort: "name",
      locked: true,
      size: 200,
      cell: (row) => <NameCell href={routes.booking(row.bookingId)} title={row.travellerName} detail={`Booked by ${row.bookerName}`} />,
    },
    { id: "trip", header: "Trip", sort: "trip", size: 175, cell: (row) => row.tripName },
    { id: "installment", header: "Installment", size: 120, cell: (row) => row.label },
    { id: "amount", header: "Amount", sort: "amount", size: 110, align: "end", cell: (row) => formatEgp(row.amount) },
    { id: "lateFee", header: "Late fee", size: 95, align: "end", hidden: isPaid, cell: (row) => (row.lateFee ? <span className="text-danger">{formatEgp(row.lateFee)}</span> : NONE) },
    { id: "due", header: "Due", sort: "due", size: 115, hidden: isPaid, cell: (row) => formatDate(row.dueDate) },
    ...(view === "all" || isPaid
      ? [{ id: "received", header: "Received", sort: "received", size: 170, cell: (row: InstallmentRow) => (row.method ? <NameCell title={<span className="font-normal">{formatDate(row.receivedAt!.slice(0, 10))}</span>} detail={METHODS[row.method]} /> : NONE) }]
      : []),
    // Hiding a column is not protection: the server leaves these out for everyone without finance.view.
    ...(showFinance && (view === "all" || isPaid)
      ? [
          { id: "cardFee", header: "Card fee", size: 110, align: "end" as const, cell: (row: InstallmentRow) => (row.cardFee ? formatEgp(row.cardFee) : NONE) },
          { id: "charged", header: "Charged", size: 125, align: "end" as const, cell: (row: InstallmentRow) => (row.charged === undefined ? NONE : formatEgp(row.charged)) },
        ]
      : []),
    { id: "status", header: "Status", size: 120, hidden: view !== "all" && view !== "due", cell: (row) => <StatusChip kind="installment" status={row.status} quiet /> },
    ...(isPaid
      ? []
      : [
          {
            id: "actions",
            header: "Actions",
            size: 205,
            cell: (row: InstallmentRow) => {
              const can = (action: InstallmentRow["allowedActions"][number]) => row.allowedActions.includes(action);
              return (
                <span className="flex items-center gap-1.5">
                  {can("record_payment") ? (
                    <Button size="sm" onClick={() => setOpen({ kind: "record", row })}>
                      Record payment
                    </Button>
                  ) : null}
                  {can("waive_late_fee") || can("remind") ? (
                    <Menu
                      trigger={
                        <IconButton label={`More for ${row.travellerName}, ${row.label}`}>
                          <Ellipsis />
                        </IconButton>
                      }
                    >
                      {can("remind") ? <MenuItem onSelect={() => setOpen({ kind: "remind", ids: [row.bookingId] })}>Send reminder</MenuItem> : null}
                      {can("waive_late_fee") ? <MenuItem onSelect={() => setOpen({ kind: "waive", row })}>Waive late fee</MenuItem> : null}
                    </Menu>
                  ) : null}
                </span>
              );
            },
          },
        ]),
  ];
}

export function InstallmentsScreen() {
  const { params: dates } = useDateRange();
  // Overdue money is never hidden behind a date (design 8.2).
  const list = useListState(FILTER_KEYS, { view: "overdue", sort: "due", dates: (_filters, view) => (view === "overdue" ? {} : dates) });
  const query = useQuery({ queryKey: queryKeys.payments.list(list.params), queryFn: ({ signal }) => api.payments.list(list.params, signal), placeholderData: keepPreviousData, staleTime: 60_000 });
  const options = useQuery({ queryKey: queryKeys.bookings.options, queryFn: ({ signal }) => api.bookings.options(signal), staleTime: 300_000 });
  const [open, setOpen] = useState<Open>(null);
  const showFinance = useCan("finance.view");
  const canRemind = useCan("bookings.manage");
  const columns = useMemo(() => createColumns({ setOpen, view: list.view, showFinance }), [list.view, showFinance]);
  const close = () => setOpen(null);
  const { rowCount = 0, totals } = query.data ?? {};
  const row = open && "row" in open ? open.row : null;

  return (
    <>
      <PaymentsHeader active="installments" badge={list.view === "overdue" ? null : <DateRangeChip />} />
      <PageBody>
        <DataTable
          // Each view has its own columns, so each keeps its own layout.
          key={list.view}
          id={`installments-${list.view}`}
          label="Installments"
          columns={columns}
          list={list}
          query={query}
          views={VIEWS}
          filters={[
            { key: "trip", label: "Trip", options: (options.data?.trips ?? []).map(({ id, name }) => ({ value: id, label: name })) },
            { key: "method", label: "Paid by", options: Object.entries(METHODS).map(([value, label]) => ({ value, label })) },
          ]}
          searchLabel="Search students or parents"
          rowHref={(item) => routes.booking(item.bookingId)}
          rowLabel={(item) => `${item.travellerName}, ${item.label}`}
          bulkActions={
            canRemind && list.view === "overdue"
              ? (selection) =>
                  selection.isAll ? (
                    <span className="px-2 text-sm whitespace-nowrap text-muted">Pick rows on this page to send reminders</span>
                  ) : (
                    <Button size="sm" variant="primary" icon={<Send />} onClick={() => setOpen({ kind: "remind", ids: [...new Set(selection.rows.map((item) => item.bookingId))], selection })}>
                      Send payment reminder
                    </Button>
                  )
              : undefined
          }
          empty={EMPTY[list.view] ?? EMPTY.all}
          summary={
            totals && rowCount
              ? `${formatEgp(totals.amount)} in ${rowCount === 1 ? "1 installment" : `${rowCount} installments`}${totals.lateFee ? `, and ${formatEgp(totals.lateFee)} in late fees` : ""}${showFinance && totals.cardFee ? `, and ${formatEgp(totals.cardFee)} in card fees` : ""}`
              : null
          }
        />
      </PageBody>
      {open?.kind === "record" && row ? <RecordPaymentDialog bookingId={row.bookingId} name={row.travellerName} installment={row} onClose={close} /> : null}
      {open?.kind === "waive" && row ? <WaiveDialog bookingId={row.bookingId} name={row.travellerName} installment={row} onClose={close} /> : null}
      <ReminderDialog input={open?.kind === "remind" ? { kind: "payment", target: { ids: open.ids } } : null} onClose={close} onSent={() => open?.kind === "remind" && open.selection?.clear()} />
    </>
  );
}
