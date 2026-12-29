"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ellipsis, Mail, MessageCircle } from "lucide-react";
import { useState } from "react";
import { DetailList } from "@/components/DetailList";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { History } from "@/components/History";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { StatusChip } from "@/components/status/StatusChip";
import { IconButton, Menu, MenuItem, ReasonDialog, Select, toast } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { api, getErrorMessage } from "@/lib/api";
import type { RequestDetail, RequestStage } from "@/lib/api/schemas/request";
import { useCan } from "@/lib/auth/Can";
import { formatDateTime } from "@/lib/dates";
import { formatAmount, formatEgp } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { RequestStatus } from "./columns";
import { QuotePanel } from "./QuotePanel";
import { formatMonth, sourceLabel, tripLength } from "@/lib/requestText";

const back = { href: routes.requests, label: "Requests" };
const range = ({ min, max }: { min: number; max: number }) => (min === max ? formatEgp(min) : `${formatEgp(min)} – ${formatAmount(max)}`);
const LOST_REASONS = ["The price was above their budget", "They chose another company", "They moved the trip", "No answer"];

/** Puts a saved request in the cache, and refreshes the lists that show it. */
export function useRequestSaved() {
  const queryClient = useQueryClient();
  return (request: RequestDetail) => {
    queryClient.setQueryData(queryKeys.requests.detail(request.id), request);
    void queryClient.invalidateQueries({ queryKey: queryKeys.requests.all, predicate: ({ queryKey }) => queryKey[1] !== "detail" });
    void queryClient.invalidateQueries({ queryKey: queryKeys.navCounts });
    void queryClient.invalidateQueries({ queryKey: queryKeys.overview.all });
  };
}

export function RequestScreen({ id }: { id: string }) {
  const query = useQuery({
    queryKey: queryKeys.requests.detail(id),
    queryFn: ({ signal }) => api.requests.get(id, signal),
    // While someone writes a quote, a newer version must not slip in unseen. Saving finds it instead (design 6.5).
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  if (query.isPending) {
    return (
      <>
        <PageHeader title="Request" back={back} />
        <PageBody>
          <Loading className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
            <Skeleton className="h-96" />
            <Skeleton className="h-96" />
          </Loading>
        </PageBody>
      </>
    );
  }
  if (query.isError) {
    return (
      <>
        <PageHeader title="Request" back={back} />
        <PageBody>
          <ErrorState error={query.error} onRetry={() => query.refetch()} what="this request" />
        </PageBody>
      </>
    );
  }
  return <Loaded request={query.data} onReload={() => query.refetch()} />;
}

function Loaded({ request, onReload }: { request: RequestDetail; onReload: () => void }) {
  const { id, version, contact, stage } = request;
  const saved = useRequestSaved();
  const canManage = useCan("requests.manage");
  const [losing, setLosing] = useState(false);
  const options = useQuery({ queryKey: queryKeys.requests.options, queryFn: ({ signal }) => api.requests.options(signal), staleTime: 300_000, enabled: canManage });
  const move = useMutation({
    mutationFn: (input: { stage: RequestStage; reason?: string }) => api.requests.setStage(id, { version, ...input }),
    onSuccess: (next) => {
      setLosing(false);
      saved(next);
      toast.success(next.stage === "lost" ? "Marked as lost" : "Marked as contacted");
    },
    onError: (error, { stage: to }) => to !== "lost" && toast.error(getErrorMessage(error)),
  });
  const assign = useMutation({
    mutationFn: (ownerId: string | null) => api.requests.assign(id, { version, ownerId }),
    onSuccess: saved,
    onError: (error) => toast.error(getErrorMessage(error)),
  });
  const firstName = contact.name.split(" ")[0];
  const menu = canManage && (request.allowedStages.length > 0 || Boolean(contact.email));
  const owners = options.data?.owners ?? (request.owner ? [request.owner] : []);

  return (
    <>
      <PageHeader
        back={back}
        title={request.schoolName}
        badge={stage === "new" ? <RequestStatus request={request} /> : <StatusChip kind="request" status={stage} />}
        description={[contact.role ? `${contact.name}, ${contact.role.toLowerCase()}` : contact.name, `received ${formatDateTime(request.receivedAt)}`].join(" · ")}
        actions={
          <>
            {contact.phone ? (
              <a className={buttonClasses("outline", "md", "hover:bg-subtle")} href={`https://wa.me/${contact.phone.slice(1)}`} target="_blank" rel="noopener noreferrer">
                <MessageCircle />
                WhatsApp {firstName}
              </a>
            ) : null}
            {menu ? (
              <Menu
                trigger={
                  <IconButton label="More actions" variant="outline" size="md">
                    <Ellipsis />
                  </IconButton>
                }
              >
                {contact.email ? (
                  <MenuItem asChild>
                    <a href={`mailto:${contact.email}`}>
                      <Mail />
                      Email {firstName}
                    </a>
                  </MenuItem>
                ) : null}
                {request.allowedStages.includes("contacted") ? (
                  <MenuItem onSelect={() => move.mutate({ stage: "contacted" })}>{stage === "lost" ? "Open again" : "Mark as contacted"}</MenuItem>
                ) : null}
                {request.allowedStages.includes("lost") ? (
                  <MenuItem danger onSelect={() => setLosing(true)}>
                    Mark as lost
                  </MenuItem>
                ) : null}
              </Menu>
            ) : null}
          </>
        }
      />
      <PageBody className="grid items-start gap-x-10 gap-y-8 max-lg:pb-36 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0">
          <h2 className="mb-2">What they asked for</h2>
          <DetailList
            className="border-t border-line"
            rows={[
              { label: "Destination", value: request.destination },
              { label: "When", value: `${formatMonth(request.month)} · ${tripLength(request.days)}` },
              { label: "Group", value: [`${request.students} students`, request.grades && request.grades.toLowerCase(), request.teachers && `${request.teachers} teachers`].filter(Boolean).join(", ") },
              { label: "Budget", value: request.budget && `${range(request.budget)} per student` },
              { label: "Extras", value: request.extras.join(", ") },
              { label: "Pickup", value: request.pickup },
              { label: "Notes", value: request.notes },
              { label: "Mobile", value: contact.phone && formatPhone(contact.phone) },
              { label: "Email", value: contact.email },
              { label: "Source", value: sourceLabel(request.source) },
              { label: "Lost because", value: request.lostReason },
              {
                label: "Owner",
                value: canManage ? (
                  <Select
                    hideLabel
                    label="Owner"
                    className="max-w-60"
                    value={request.owner?.id ?? ""}
                    disabled={assign.isPending || !options.data}
                    onChange={(event) => assign.mutate(event.target.value || null)}
                    options={[{ value: "", label: "Nobody yet" }, ...owners.map(({ id: value, name: label }) => ({ value, label }))]}
                  />
                ) : (
                  (request.owner?.name ?? "Nobody yet")
                ),
              },
            ]}
          />
          {request.estimate ? (
            <p className="mt-4 mb-2">
              On the form they saw an estimate of <strong className="font-medium">{range(request.estimate)}</strong> per student.
            </p>
          ) : null}
          <History entries={request.history} />
        </div>
        {/* A new version of the quote, or a new answer from the school, starts the form again. */}
        <QuotePanel key={`${request.quote?.version}-${request.quote?.status}`} request={request} canManage={canManage} onReload={onReload} />
      </PageBody>
      <ReasonDialog
        open={losing}
        onOpenChange={setLosing}
        title="Mark as lost"
        description={stage === "quoted" ? "The school can no longer approve the quote." : undefined}
        suggestions={LOST_REASONS}
        confirmLabel="Mark as lost"
        danger
        pending={move.isPending}
        error={move.isError ? getErrorMessage(move.error) : undefined}
        onConfirm={(reason) => move.mutate({ stage: "lost", reason })}
      />
    </>
  );
}
