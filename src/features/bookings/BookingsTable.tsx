"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { DataTable, ExportMenu, useListState, type FilterSpec } from "@/components/data-table";
import { useDateRange } from "@/components/date-range";
import { api } from "@/lib/api";
import type { BookingOptions } from "@/lib/api/schemas/booking";
import { useCan } from "@/lib/auth/Can";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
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
  { key: "trip", label: "Trip", options: (options?.trips ?? []).map(({ id, name }) => ({ value: id, label: name })) },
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

export function BookingsTable() {
  const { params: dates } = useDateRange();
  const list = useListState(FILTER_KEYS, { sort: "name", dates });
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
  return (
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
      bulkActions={canExport ? ({ target }) => <ExportMenu size="sm" input={{ kind: "bookings", params: list.params, target }} /> : undefined}
      empty={EMPTY}
    />
  );
}
