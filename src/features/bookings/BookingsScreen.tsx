"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { DataTable, ExportMenu, useListState, type FilterSpec, type Selection } from "@/components/data-table";
import { DateRangeChip, useDateRange } from "@/components/date-range";
import { ReminderDialog } from "@/components/reminders/ReminderDialog";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { TripPicker } from "@/components/TripPicker";
import { Button } from "@/components/ui";
import { api } from "@/lib/api";
import type { BookingOptions, BookingRow } from "@/lib/api/schemas/booking";
import type { ReminderInput } from "@/lib/api/schemas/reminder";
import { useCan } from "@/lib/auth/Can";
import { formatEgp } from "@/lib/money";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { BulkStatus } from "./BulkStatus";
import { createBookingColumns } from "./columns";

const FILTER_KEYS = ["trip", "school", "status", "payment", "document", "gender", "nationality"];
const VIEWS = [
  { key: "", label: "All" },
  { key: "overdue", label: "Payment overdue" },
  { key: "no-id", label: "ID missing" },
  { key: "no-room", label: "No room pick" },
];
const EMPTY = { title: "No bookings here", description: "Bookings from the website appear here as families make them." };

const buildFilters = (options: BookingOptions | undefined): FilterSpec[] => [
  { key: "trip", label: "Trip", external: true, options: (options?.trips ?? []).map(({ id, name }) => ({ value: id, label: name })) },
  { key: "school", label: "School", options: (options?.schools ?? []).map(({ id, name }) => ({ value: id, label: name })) },
  {
    key: "status",
    label: "Booking status",
    options: [
      { value: "confirmed", label: "Confirmed" },
      { value: "held", label: "Held" },
      { value: "cancelled", label: "Cancelled" },
      { value: "expired", label: "Expired" },
    ],
  },
  {
    key: "payment",
    label: "Payment",
    options: [
      { value: "overdue", label: "Overdue" },
      { value: "due", label: "Something left to pay" },
      { value: "paid", label: "Paid in full" },
    ],
  },
  {
    key: "document",
    label: "ID",
    options: [
      { value: "missing", label: "Missing" },
      { value: "submitted", label: "Waiting review" },
      { value: "rejected", label: "Rejected" },
      { value: "approved", label: "Approved" },
    ],
  },
  {
    key: "gender",
    label: "Gender",
    options: [
      { value: "female", label: "Female" },
      { value: "male", label: "Male" },
    ],
  },
  { key: "nationality", label: "Nationality", options: (options?.nationalities ?? []).map((name) => ({ value: name, label: name })) },
];

/** The whole screen, because the title, the trip picker and the table share one state. */
export function BookingsScreen() {
  const { params: dates } = useDateRange();
  // One trip is a full list on its own, so the date filter steps aside (design 8.2).
  const list = useListState(FILTER_KEYS, { sort: "name", dates: ({ trip }) => (trip.length === 1 ? {} : dates) });
  const tripId = list.filters.trip.length === 1 ? list.filters.trip[0] : null;
  const [reminder, setReminder] = useState<{ input: ReminderInput; selection: Selection<BookingRow> } | null>(null);
  const query = useQuery({
    queryKey: queryKeys.bookings.list(list.params),
    queryFn: ({ signal }) => api.bookings.list(list.params, signal),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
  const options = useQuery({ queryKey: queryKeys.bookings.options, queryFn: ({ signal }) => api.bookings.options(signal), staleTime: 300_000 });
  const queryClient = useQueryClient();
  const canEdit = useCan("bookings.manage");
  const canExport = useCan("exports.run");
  const columns = useMemo(
    () =>
      createBookingColumns(
        canEdit
          ? async (row, dietary) => {
              await api.bookings.update(row.id, { dietary });
              await queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all });
            }
          : undefined,
      ),
    [canEdit, queryClient],
  );
  const { rowCount = 0, totals } = query.data ?? {};
  const unpaid = (list.view === "overdue" ? totals?.overdue : totals?.outstanding) ?? 0;
  const remind = (kind: ReminderInput["kind"], selection: Selection<BookingRow>) => setReminder({ input: { kind, target: selection.target }, selection });
  return (
    <>
      <PageHeader
        title="Bookings"
        badge={tripId ? null : <DateRangeChip />}
        description={<TripPicker trips={options.data?.trips} value={tripId} onChange={(id) => list.setFilter("trip", id ? [id] : [])} allLabel="All trips" />}
      />
      <PageBody>
        <DataTable
          id="bookings"
          label="Bookings"
          columns={columns}
          list={list}
          query={query}
          views={VIEWS}
          filters={buildFilters(options.data)}
          searchLabel="Search students or parents"
          rowHref={(row) => routes.booking(row.id)}
          rowLabel={(row) => row.travellerName}
          exportKind={canExport ? "bookings" : undefined}
          bulkActions={
            canEdit || canExport
              ? (selection) => (
                  <>
                    {canEdit ? (
                      <>
                        <Button size="sm" variant="primary" icon={<Send />} onClick={() => remind("payment", selection)}>
                          Send payment reminder
                        </Button>
                        <Button size="sm" icon={<Upload />} onClick={() => remind("document", selection)}>
                          Remind to upload ID
                        </Button>
                      </>
                    ) : null}
                    {canExport ? <ExportMenu size="sm" input={{ kind: "bookings", params: list.params, target: selection.target }} /> : null}
                    {canEdit ? <BulkStatus selection={selection} /> : null}
                  </>
                )
              : undefined
          }
          empty={EMPTY}
          summary={unpaid > 0 ? `${formatEgp(unpaid)} unpaid across ${rowCount === 1 ? "this booking" : `these ${rowCount} bookings`}` : null}
        />
      </PageBody>
      <ReminderDialog
        input={reminder?.input ?? null}
        onClose={() => setReminder(null)}
        onSent={({ failed }) => (failed.length ? reminder?.selection.keep(failed.map((item) => item.id)) : reminder?.selection.clear())}
      />
    </>
  );
}
