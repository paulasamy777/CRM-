"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { DataTable, NameCell, useListState, type DataColumn } from "@/components/data-table";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { api } from "@/lib/api";
import type { FamilyRow } from "@/lib/api/schemas/directory";
import { formatDate } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";

const NO_KEYS: string[] = [];
const columns: DataColumn<FamilyRow>[] = [
  { id: "name", header: "Family", sort: "name", locked: true, size: 250, cell: (row) => <NameCell href={routes.family(row.id)} title={row.name} detail={row.email} /> },
  { id: "phone", header: "Mobile", size: 150, cell: (row) => <span className="tabular-nums">{formatPhone(row.phone)}</span> },
  { id: "travellers", header: "Travellers", size: 230, cell: (row) => row.travellers.join(", ") || <span className="text-muted">None yet</span> },
  { id: "bookings", header: "Bookings", sort: "bookings", size: 110, align: "end", cell: (row) => row.bookings },
  { id: "outstanding", header: "Left to pay", sort: "outstanding", size: 130, align: "end", cell: (row) => (row.outstanding ? formatEgp(row.outstanding) : <span className="text-muted">Nothing</span>) },
  { id: "joined", header: "Joined", sort: "joined", size: 130, cell: (row) => formatDate(row.createdAt.slice(0, 10)) },
];

export function FamiliesScreen() {
  const list = useListState(NO_KEYS, { sort: "name" });
  const query = useQuery({ queryKey: queryKeys.directory.families(list.params), queryFn: ({ signal }) => api.directory.families(list.params, signal), placeholderData: keepPreviousData, staleTime: 60_000 });
  return (
    <>
      <PageHeader title="Families" />
      <PageBody>
        <DataTable id="families" label="Families" columns={columns} list={list} query={query} searchLabel="Search by name, mobile or email" rowHref={(row) => routes.family(row.id)} empty={{ title: "No families yet", description: "A family shows up here when they make an account on the site." }} />
      </PageBody>
    </>
  );
}
