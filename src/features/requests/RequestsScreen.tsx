"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { parseAsString, useQueryState } from "nuqs";
import { DataTable, useListState } from "@/components/data-table";
import { DateRangeChip, useDateRange } from "@/components/date-range";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { Button, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import { useCan } from "@/lib/auth/Can";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { requestColumns } from "./columns";
import { LeadDialog } from "./LeadDialog";
import { SOURCES } from "@/lib/requestText";

const FILTER_KEYS = ["source", "owner", "destination"];
const VIEWS = [
  { key: "new", label: "New" },
  { key: "contacted", label: "Contacted" },
  { key: "quoted", label: "Quoted" },
  { key: "won", label: "Won" },
  { key: "lost", label: "Lost" },
];
const EMPTY: Record<string, { title: string; description: string }> = {
  new: { title: "No new requests", description: "Plan a Trip forms from the website and leads you add show up here." },
  contacted: { title: "Nobody is waiting for a quote", description: "Requests come here after the first call or message." },
  quoted: { title: "No quotes are out", description: "A request comes here once its quote is sent." },
  won: { title: "No approved quotes yet", description: "Requests come here when a quote becomes a trip." },
  lost: { title: "No lost requests", description: "Each one keeps its reason." },
};

export function RequestsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { params: dates } = useDateRange();
  // New requests are never hidden behind a date (design 8.2).
  const list = useListState(FILTER_KEYS, { view: "new", sort: "reply", dates: (_filters, view) => (view === "new" ? {} : dates) });
  const [adding, setAdding] = useQueryState("new", parseAsString);
  const canManage = useCan("requests.manage");
  const canExport = useCan("exports.run");
  const query = useQuery({ queryKey: queryKeys.requests.list(list.params), queryFn: ({ signal }) => api.requests.list(list.params, signal), placeholderData: keepPreviousData, refetchInterval: 60_000 });
  const options = useQuery({ queryKey: queryKeys.requests.options, queryFn: ({ signal }) => api.requests.options(signal), staleTime: 300_000 });
  const next = useMutation({
    mutationFn: () => api.requests.next(),
    onSuccess: ({ id }) => {
      if (id) router.push(routes.request(id));
      else toast.success("No new requests are waiting");
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });
  const firstDue = list.view === "new" ? query.data?.rows.find((row) => row.replyDueAt)?.id : undefined;

  return (
    <>
      <PageHeader
        title="Requests"
        description="Trip requests from schools, closest reply first."
        badge={list.view === "new" ? null : <DateRangeChip />}
        actions={
          canManage ? (
            <>
              <Button icon={<Plus />} onClick={() => setAdding("1")}>
                New lead
              </Button>
              <Button variant="primary" loading={next.isPending} onClick={() => next.mutate()}>
                Open next request <ArrowRight />
              </Button>
            </>
          ) : null
        }
      />
      <PageBody>
        <DataTable
          id="requests"
          label="Requests"
          columns={requestColumns}
          list={list}
          query={query}
          views={VIEWS}
          filters={[
            { key: "source", label: "Source", options: SOURCES },
            { key: "owner", label: "Owner", options: [...(options.data?.owners ?? []).map(({ id, name }) => ({ value: id, label: name })), { value: "none", label: "Nobody yet" }] },
            { key: "destination", label: "Destination", options: (options.data?.destinations ?? []).map((name) => ({ value: name, label: name })) },
          ]}
          searchLabel="Search schools or contacts"
          rowHref={(row) => routes.request(row.id)}
          isUrgent={(row) => row.id === firstDue}
          exportKind={canExport ? "requests" : undefined}
          empty={EMPTY[list.view] ?? EMPTY.new}
        />
      </PageBody>
      {adding && canManage ? (
        <LeadDialog
          options={options.data}
          onClose={() => setAdding(null)}
          onCreated={async (id) => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.requests.all });
            void queryClient.invalidateQueries({ queryKey: queryKeys.navCounts });
            await setAdding(null);
            toast.success("Lead added");
            router.push(routes.request(id));
          }}
        />
      ) : null}
    </>
  );
}
