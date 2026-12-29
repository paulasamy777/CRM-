"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DataTable, NameCell, useListState, type DataColumn } from "@/components/data-table";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { Button } from "@/components/ui";
import { api } from "@/lib/api";
import type { SchoolRow } from "@/lib/api/schemas/directory";
import { useCan } from "@/lib/auth/Can";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { SchoolDialog } from "./SchoolDialog";

const NO_KEYS: string[] = [];
const columns: DataColumn<SchoolRow>[] = [
  { id: "name", header: "School", sort: "name", locked: true, size: 280, cell: (row) => <NameCell href={routes.school(row.id)} title={row.name} /> },
  { id: "code", header: "Code", size: 160, cell: (row) => <span className="font-mono text-sm">{row.code}</span> },
  { id: "coordinator", header: "Coordinator", size: 200, cell: (row) => row.coordinatorName ?? <span className="text-muted">None yet</span> },
  { id: "trips", header: "Trips", sort: "trips", size: 90, align: "end", cell: (row) => row.trips },
  { id: "students", header: "Students booked", sort: "students", size: 160, align: "end", cell: (row) => row.students },
];

export function SchoolsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const canEdit = useCan("directory.manage");
  const list = useListState(NO_KEYS, { sort: "name" });
  const query = useQuery({ queryKey: queryKeys.directory.schools(list.params), queryFn: ({ signal }) => api.directory.schools(list.params, signal), placeholderData: keepPreviousData, staleTime: 60_000 });
  const [adding, setAdding] = useState(false);
  const create = useMutation({
    mutationFn: api.directory.createSchool,
    onSuccess: ({ id }) => {
      for (const queryKey of [queryKeys.directory.all, queryKeys.trips.options, queryKeys.bookings.options]) void queryClient.invalidateQueries({ queryKey });
      router.push(routes.school(id));
    },
  });
  const add = canEdit ? (
    <Button variant="primary" icon={<Plus />} onClick={() => setAdding(true)}>
      Add school
    </Button>
  ) : null;
  return (
    <>
      <PageHeader title="Schools" actions={add} />
      <PageBody>
        <DataTable id="schools" label="Schools" columns={columns} list={list} query={query} searchLabel="Search schools or codes" rowHref={(row) => routes.school(row.id)} empty={{ title: "No schools yet", description: "Add a school to give it a code and private trips." }} />
      </PageBody>
      {adding ? <SchoolDialog title="Add school" confirmLabel="Add school" pending={create.isPending || create.isSuccess} error={create.error} onClose={() => { create.reset(); setAdding(false); }} onSave={(values) => create.mutate({ ...values, coordinators: [] })} /> : null}
    </>
  );
}
