"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useQueryState } from "nuqs";
import { DataTable, NameCell, useListState, type DataColumn } from "@/components/data-table";
import { DateRangeChip, useDateRange } from "@/components/date-range";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { NewTripDialog } from "@/components/trips/NewTripDialog";
import { Button } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { TripRow } from "@/lib/api/schemas/trip";
import { useCan } from "@/lib/auth/Can";
import { formatDateRange } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";

const NO_KEYS: string[] = [];
const VIEWS = [
  { key: "published", label: "Published" },
  { key: "draft", label: "Drafts" },
  { key: "archived", label: "Archived" },
];
const EMPTY: Record<string, { title: string; description: string }> = {
  published: { title: "No trips on the site", description: "A trip shows up here when you publish it." },
  draft: { title: "No drafts", description: "Start one with New trip, or turn a won request into a trip." },
  archived: { title: "Nothing archived", description: "Trips you archive are kept here." },
};

function Seats({ row: { seats, seatsBooked } }: { row: TripRow }) {
  if (!seats) return <span className="text-muted">Not set</span>;
  const part = Math.min(100, Math.round((seatsBooked / seats) * 100));
  return (
    <span className="block">
      <span className="tabular-nums">
        {seatsBooked} of {seats}
      </span>
      <span aria-hidden="true" className="mt-1 block h-1.5 w-24 overflow-hidden rounded-full bg-subtle">
        <span className="block h-full rounded-full bg-chart-1" style={{ width: `${part}%` }} />
      </span>
    </span>
  );
}

const columns: DataColumn<TripRow>[] = [
  {
    id: "name",
    header: "Trip",
    sort: "name",
    locked: true,
    size: 290,
    cell: (row) => (
      <span className="flex items-center gap-3">
        {row.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.cover.url} alt="" className="h-9 w-12 shrink-0 rounded-lg object-cover max-sm:hidden" />
        ) : (
          <span aria-hidden="true" className="h-9 w-12 shrink-0 rounded-lg bg-subtle max-sm:hidden" />
        )}
        <NameCell href={routes.trip(row.id)} title={row.name} detail={row.destination} />
      </span>
    ),
  },
  { id: "dates", header: "Dates", sort: "dates", size: 170, cell: (row) => formatDateRange(row.startDate, row.endDate) },
  { id: "school", header: "Who can book", sort: "school", size: 210, cell: (row) => row.schoolName ?? "Everyone" },
  { id: "seats", header: "Seats sold", sort: "seats", size: 130, cell: (row) => <Seats row={row} /> },
  { id: "collected", header: "Collected", sort: "collected", size: 130, align: "end", cell: (row) => formatEgp(row.collected) },
  { id: "manager", header: "Trip manager", sort: "manager", size: 140, cell: (row) => row.managerName ?? <span className="text-muted">Nobody yet</span> },
];

export function TripsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const canManage = useCan("trips.manage");
  const { params: dates } = useDateRange();
  const list = useListState(NO_KEYS, { view: "published", sort: "dates", dates });
  const query = useQuery({ queryKey: queryKeys.trips.list(list.params), queryFn: ({ signal }) => api.trips.list(list.params, signal), placeholderData: keepPreviousData, staleTime: 60_000 });
  // In the URL, so other screens can link to it.
  const [isNew, setNew] = useQueryState("new");
  const isOpen = isNew !== null && canManage;
  const options = useQuery({ queryKey: queryKeys.trips.options, queryFn: ({ signal }) => api.trips.options(signal), staleTime: 300_000, enabled: isOpen });
  const create = useMutation({
    mutationFn: api.trips.create,
    onSuccess: ({ id }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.trips.all });
      router.push(routes.trip(id));
    },
  });
  return (
    <>
      <PageHeader
        title="Trips"
        badge={<DateRangeChip />}
        actions={
          canManage ? (
            <Button variant="primary" icon={<Plus />} onClick={() => setNew("1")}>
              New trip
            </Button>
          ) : null
        }
      />
      <PageBody>
        <DataTable id="trips" label="Trips" columns={columns} list={list} query={query} views={VIEWS} searchLabel="Search trips or schools" rowHref={(row) => routes.trip(row.id)} empty={EMPTY[list.view] ?? EMPTY.published} />
      </PageBody>
      {isOpen ? (
        <NewTripDialog
          title="New trip"
          description="This is all a draft needs. Nobody sees it until you publish."
          confirmLabel="Create draft"
          destinations={options.data?.destinations}
          pending={create.isPending || create.isSuccess}
          error={create.isError ? getErrorMessage(create.error) : undefined}
          onClose={() => setNew(null)}
          onSubmit={(values) => create.mutate(values)}
        />
      ) : null}
    </>
  );
}
