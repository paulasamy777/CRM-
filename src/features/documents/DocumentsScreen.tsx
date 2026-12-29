"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, FileCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { DataTable, NameCell, useListState, type DataColumn, type Selection } from "@/components/data-table";
import { DateRangeChip, useDateRange } from "@/components/date-range";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { Button, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { DocumentRow } from "@/lib/api/schemas/document";
import { formatDate, formatRelative } from "@/lib/dates";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { useNow } from "@/lib/useNow";
import { allMatch, CheckResult, typeName } from "./checks";

const FILTER_KEYS = ["trip", "type"];
const VIEWS = [
  { key: "submitted", label: "Waiting" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];
const EMPTY: Record<string, { title: string; description: string }> = {
  submitted: { title: "No IDs are waiting", description: "New uploads show up here, oldest first." },
  approved: { title: "Nothing approved yet", description: "Approved IDs are kept until 30 days after the trip." },
  rejected: { title: "No rejected IDs", description: "A rejected ID stays here until the family sends a new one." },
};

function Ago({ at }: { at: string }) {
  return <>{formatRelative(at, useNow())}</>;
}

const columns: DataColumn<DocumentRow>[] = [
  { id: "name", header: "Student", sort: "name", locked: true, size: 210, cell: (row) => <NameCell href={routes.document(row.id)} title={row.travellerName} detail={`${typeName(row.type)}${row.resubmitted ? " · sent again" : ""}`} /> },
  { id: "trip", header: "Trip", sort: "trip", size: 200, cell: (row) => row.tripName },
  {
    id: "check",
    header: "Check against booking",
    size: 240,
    cell: (row) =>
      row.status === "submitted" ? (
        <CheckResult checks={row.checks} />
      ) : (
        <span className="text-muted">{row.rejectionReason ?? (row.reviewedBy ? `By ${row.reviewedBy}` : "—")}</span>
      ),
  },
  { id: "uploaded", header: "Uploaded", sort: "uploaded", size: 130, cell: (row) => <Ago at={row.submittedAt} /> },
  { id: "deadline", header: "Deadline", sort: "deadline", size: 130, cell: (row) => (row.deadline ? formatDate(row.deadline.slice(0, 10)) : "—") },
];

export function DocumentsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { params: dates } = useDateRange();
  // Waiting uploads are never hidden behind a date (design 8.2).
  const list = useListState(FILTER_KEYS, { view: "submitted", sort: "uploaded", dates: (_filters, view) => (view === "submitted" ? {} : dates) });
  const query = useQuery({ queryKey: queryKeys.documents.list(list.params), queryFn: ({ signal }) => api.documents.list(list.params, signal), placeholderData: keepPreviousData, refetchInterval: 60_000 });
  const options = useQuery({ queryKey: queryKeys.bookings.options, queryFn: ({ signal }) => api.bookings.options(signal), staleTime: 300_000 });
  const waiting = query.data?.viewCounts?.submitted;

  const start = useMutation({
    mutationFn: () => api.documents.queue(),
    onSuccess: ({ ids }) => {
      queryClient.setQueryData(queryKeys.documents.queue, { ids });
      if (ids.length) router.push(routes.document(ids[0]));
      else toast.success("No IDs are waiting");
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  return (
    <>
      <PageHeader
        title="ID review"
        badge={list.view === "submitted" ? null : <DateRangeChip />}
        description={waiting === undefined ? "Oldest first" : waiting === 0 ? "Nothing is waiting" : `${waiting} ${waiting === 1 ? "upload" : "uploads"} waiting, oldest first`}
        actions={
          <Button variant="primary" loading={start.isPending} disabled={waiting === 0} onClick={() => start.mutate()}>
            Review one by one <ArrowRight />
          </Button>
        }
      />
      <PageBody>
        <DataTable
          id="documents"
          label="Uploads"
          columns={columns}
          list={list}
          query={query}
          views={VIEWS}
          filters={[
            { key: "trip", label: "Trip", options: (options.data?.trips ?? []).map(({ id, name }) => ({ value: id, label: name })) },
            { key: "type", label: "Document", options: [{ value: "national_id", label: "National ID" }, { value: "passport", label: "Passport" }] },
          ]}
          searchLabel="Search students or trips"
          rowHref={(row) => routes.document(row.id)}
          rowLabel={(row) => row.travellerName}
          bulkActions={list.view === "submitted" ? (selection) => <BulkApprove selection={selection} /> : undefined}
          empty={EMPTY[list.view] ?? EMPTY.submitted}
        />
      </PageBody>
    </>
  );
}

/** Only for uploads where every check matches. Rejecting is one by one, because each family needs its own reason (design 9.4). */
function BulkApprove({ selection }: { selection: Selection<DocumentRow> }) {
  const queryClient = useQueryClient();
  const matching = selection.rows.filter((row) => allMatch(row.checks));
  const approve = useMutation({
    mutationFn: () => api.documents.bulkApprove(matching.map((row) => row.id)),
    onSuccess: ({ done, failed }) => {
      for (const queryKey of [queryKeys.documents.all, queryKeys.navCounts, queryKeys.overview.all, queryKeys.bookings.all]) void queryClient.invalidateQueries({ queryKey });
      if (failed.length) toast.error(`${done.length} approved, ${failed.length} not approved`, { description: failed.map((item) => `${item.name}: ${item.reason}`).join(". ") });
      else toast.success(done.length === 1 ? "1 ID approved" : `${done.length} IDs approved`);
      selection.keep(selection.rows.filter((row) => !done.includes(row.id)).map((row) => row.id));
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });
  const others = selection.count - matching.length;
  if (selection.isAll) return <span className="px-2 text-sm text-muted">Pick the rows one by one to approve them</span>;
  return (
    <>
      <Button size="sm" variant="primary" icon={<FileCheck />} disabled={matching.length === 0} loading={approve.isPending} onClick={() => approve.mutate()}>
        Approve {matching.length || ""}
      </Button>
      {others ? <span className="px-1 text-sm whitespace-nowrap text-muted">{others === 1 ? "1 needs" : `${others} need`} a look first</span> : null}
    </>
  );
}
