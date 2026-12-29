"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { DataTable, NameCell, useListState, type DataColumn, type FilterSpec } from "@/components/data-table";
import { DateRangeChip, useDateRange } from "@/components/date-range";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { Button } from "@/components/ui";
import { api } from "@/lib/api";
import type { AuditRow } from "@/lib/api/schemas/admin";
import { formatDateTime } from "@/lib/dates";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";

const KEYS = ["person", "area", "record"];
const AREAS: Record<AuditRow["area"], { label: string; href: (id: string) => string }> = {
  booking: { label: "Booking", href: routes.booking },
  request: { label: "Request", href: routes.request },
  trip: { label: "Trip", href: (id) => routes.trip(id) },
  school: { label: "School", href: routes.school },
  family: { label: "Family", href: routes.family },
  team: { label: "Team", href: () => routes.team },
  role: { label: "Role", href: (id) => `${routes.roles}?role=${id}` },
  settings: { label: "Settings", href: routes.settingsSection },
  content: { label: "Website content", href: routes.contentSection },
};
const AREA_OPTIONS = Object.entries(AREAS).map(([value, { label }]) => ({ value, label }));

/** Read only: nobody edits or deletes a line (RBAC-06). */
export function AuditScreen() {
  const { params: dates } = useDateRange();
  const list = useListState(KEYS, { sort: "-at", dates });
  const query = useQuery({ queryKey: queryKeys.audit.list(list.params), queryFn: ({ signal }) => api.audit.list(list.params, signal), placeholderData: keepPreviousData });
  const people = useQuery({ queryKey: queryKeys.audit.people, queryFn: ({ signal }) => api.audit.people(signal), staleTime: 300_000 });
  const recordId = list.filters.record[0];
  const record = recordId ? query.data?.rows.find((row) => row.record.id === recordId)?.record.label : null;
  const filters: FilterSpec[] = [
    { key: "person", label: "Person", options: (people.data ?? []).map((name) => ({ value: name, label: name })) },
    { key: "area", label: "Area", options: AREA_OPTIONS },
    { key: "record", label: "Record", external: true, options: record ? [{ value: recordId, label: record }] : [] },
  ];
  const columns: DataColumn<AuditRow>[] = [
    { id: "at", header: "When", sort: "at", locked: true, size: 190, cell: (row) => formatDateTime(row.at) },
    { id: "by", header: "Who", size: 150, cell: (row) => row.by },
    { id: "record", header: "Record", size: 240, cell: (row) => <NameCell href={AREAS[row.area].href(row.record.id)} title={row.record.label} detail={AREAS[row.area].label} /> },
    { id: "action", header: "What changed", size: 200, cell: (row) => row.action },
    { id: "before", header: "Before", size: 170, cell: (row) => <Text value={row.before} /> },
    { id: "after", header: "After", size: 190, cell: (row) => <Text value={row.after} /> },
    { id: "reason", header: "Reason", size: 220, cell: (row) => <Text value={row.reason} /> },
    {
      id: "only",
      header: "History",
      size: 120,
      cell: (row) =>
        recordId ? null : (
          <Button size="sm" variant="ghost" aria-label={`Only this record: ${row.record.label}`} onClick={() => list.setFilter("record", [row.record.id])}>
            Only this
          </Button>
        ),
    },
  ];
  return (
    <>
      <PageHeader
        title="Audit log"
        badge={<DateRangeChip />}
        description={
          recordId ? (
            <Button size="sm" icon={<X />} onClick={() => list.setFilter("record", [])}>
              Only {record ?? "one record"}
            </Button>
          ) : (
            "Every change to money, status, access and settings."
          )
        }
      />
      <PageBody>
        <DataTable id="audit" label="Audit log" columns={columns} list={list} query={query} filters={filters} searchLabel="Search records, changes or reasons" empty={{ title: "No changes in this period", description: "Pick a longer period to see earlier ones." }} />
      </PageBody>
    </>
  );
}

const Text = ({ value }: { value: string | null }) => (value ? <span title={value}>{value}</span> : <span className="text-muted">None</span>);
