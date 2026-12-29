"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { SaveError } from "@/components/SaveError";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { StatusChip } from "@/components/status/StatusChip";
import { Button, Checkbox, Chip, toast } from "@/components/ui";
import { api } from "@/lib/api";
import type { DocumentChecks, DocumentDetail } from "@/lib/api/schemas/document";
import { useCan } from "@/lib/auth/Can";
import { formatDate, formatDateTime } from "@/lib/dates";
import { useShortcuts } from "@/lib/keys";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { typeName } from "./checks";
import { FileViewer } from "@/components/FileViewer";
import { RejectDialog } from "./RejectDialog";

const back = { href: routes.idReview, label: "ID review" };
const DECIDED = "decided";

/**
 * The order the reviewer started with. It stays the same even when new uploads arrive (design 9.4),
 * so it is fetched once and never refreshed on its own.
 */
function useQueue(id: string) {
  const router = useRouter();
  const queue = useQuery({ queryKey: queryKeys.documents.queue, queryFn: ({ signal }) => api.documents.queue(signal), staleTime: Infinity, gcTime: Infinity });
  const ids = queue.data?.ids ?? [];
  const index = ids.indexOf(id);
  const go = (target: string | undefined) => (target ? () => router.push(routes.document(target)) : undefined);
  return {
    ids,
    index,
    previous: index > 0 ? go(ids[index - 1]) : undefined,
    next: index >= 0 ? go(ids[index + 1]) : undefined,
  };
}

export function DocumentScreen({ id }: { id: string }) {
  const query = useQuery({
    queryKey: queryKeys.documents.detail(id),
    queryFn: ({ signal }) => api.documents.get(id, signal),
    // The links in it stop working after a few minutes, and private photos do not stay in memory.
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  if (query.isPending || query.isError) {
    return (
      <>
        <PageHeader title="Upload" back={back} />
        <PageBody>
          {query.isError ? (
            <ErrorState error={query.error} onRetry={() => query.refetch()} what="this upload" />
          ) : (
            <Loading className="grid max-w-4xl gap-5 sm:grid-cols-2">
              <Skeleton className="aspect-[8/5]" />
              <Skeleton className="aspect-[8/5]" />
            </Loading>
          )}
        </PageBody>
      </>
    );
  }
  return <Loaded document={query.data} onReload={() => query.refetch()} />;
}

function Loaded({ document, onReload }: { document: DocumentDetail; onReload: () => void }) {
  const { id, version, traveller, status, checks, type } = document;
  const router = useRouter();
  const queryClient = useQueryClient();
  const queue = useQueue(id);
  const canOpenBooking = useCan("bookings.view");
  const [ticked, setTicked] = useState<DocumentChecks>(checks ?? { name: false, dateOfBirth: false, readable: false });
  const [isMissing, setMissing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const isWaiting = status === "submitted";
  const isAllTicked = Object.values(ticked).every(Boolean);

  const moveOn = (message: string) => {
    toast.success(message);
    const decided = new Set([...(queryClient.getQueryData<string[]>([DECIDED]) ?? []), id]);
    queryClient.setQueryData([DECIDED], [...decided]);
    for (const queryKey of [queryKeys.navCounts, queryKeys.overview.all, queryKeys.bookings.all]) void queryClient.invalidateQueries({ queryKey });
    void queryClient.invalidateQueries({ queryKey: queryKeys.documents.all, predicate: ({ queryKey }) => queryKey[1] === "list" });
    // The next one after this, then any that were passed over.
    const rest = [...queue.ids.slice(queue.index + 1), ...queue.ids.slice(0, Math.max(queue.index, 0))].filter((other) => !decided.has(other));
    if (queue.index >= 0 && rest.length) router.push(routes.document(rest[0]));
    else {
      queryClient.removeQueries({ queryKey: queryKeys.documents.queue });
      router.push(routes.idReview);
    }
  };
  const approve = useMutation({
    mutationFn: () => api.documents.approve(id, { version }),
    onSuccess: () => moveOn(`${traveller.name}'s ID approved`),
  });
  const tryApprove = () => {
    setMissing(!isAllTicked);
    if (isAllTicked && !approve.isPending && !approve.isSuccess) approve.mutate();
  };
  useShortcuts({
    a: isWaiting ? tryApprove : undefined,
    r: isWaiting ? () => setRejecting(true) : undefined,
    arrowleft: queue.previous,
    arrowright: queue.next,
  });

  const rows: { key: keyof DocumentChecks; label: string; value: string }[] = [
    { key: "name", label: "Name", value: traveller.name },
    { key: "dateOfBirth", label: "Date of birth", value: formatDate(traveller.dateOfBirth) },
    { key: "readable", label: type === "passport" ? "Photo page is readable" : "Both sides are readable", value: "" },
  ];

  return (
    <>
      <PageHeader
        back={back}
        title={traveller.name}
        badge={isWaiting ? null : <StatusChip kind="document" status={status} />}
        description={
          <>
            {typeName(type)} · {document.tripName}
            {[traveller.grade, traveller.schoolName].filter(Boolean).length ? ` · ${[traveller.grade, traveller.schoolName].filter(Boolean).join(", ")}` : ""}
            <span className="block text-sm">
              Sent {formatDateTime(document.submittedAt)}
              {document.resubmitted ? ", after a rejection" : ""}
              {document.deadline ? ` · Deadline ${formatDate(document.deadline.slice(0, 10))}` : ""}
              {canOpenBooking ? (
                <>
                  {" · "}
                  <Link href={routes.booking(document.bookingId)} prefetch={false} className="underline">
                    Open the booking
                  </Link>
                </>
              ) : null}
            </span>
          </>
        }
        actions={
          queue.index >= 0 ? (
            <div className="flex items-center gap-2">
              <span className="mr-1 text-sm text-muted tabular-nums">
                {queue.index + 1} of {queue.ids.length}
              </span>
              <Button disabled={!queue.previous} onClick={queue.previous}>
                Previous
              </Button>
              <Button disabled={!queue.next} onClick={queue.next}>
                Next
              </Button>
            </div>
          ) : null
        }
      />
      <PageBody className={isWaiting ? "pb-40" : undefined}>
        <div className="max-w-4xl">
          <div className="grid gap-5 sm:grid-cols-2">
            {document.files.map((file) => (
              <FileViewer key={file.url} url={file.url} kind={file.kind} label={type === "passport" ? "Photo page" : file.side === "front" ? "Front" : "Back"} onExpired={onReload} />
            ))}
          </div>
          {document.rejectionReason ? (
            <p className="mt-6 rounded-control border border-danger-line bg-danger-bg p-3">
              Rejected{document.rejectedSides.length ? ` (${document.rejectedSides.join(" and ")})` : ""}: {document.rejectionReason}
            </p>
          ) : null}
          {document.reviewedBy && document.reviewedAt && !isWaiting ? (
            <p className="mt-2 text-sm text-muted">
              Reviewed by {document.reviewedBy}, {formatDateTime(document.reviewedAt)}
            </p>
          ) : null}
          <h2 className="mt-8 mb-1">{isWaiting ? "Matches the booking?" : "In the booking"}</h2>
          {isWaiting ? <p className="mb-2 text-sm text-muted">Compare the photos with these details, and tick each one.</p> : null}
          <ul className="border-t border-line">
            {rows.map(({ key, label, value }) =>
              isWaiting || value ? (
                <li key={key} className="flex min-h-13 flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-3">
                  {isWaiting ? (
                    <Checkbox label={label} checked={ticked[key]} onCheckedChange={(on) => setTicked({ ...ticked, [key]: on })} className="w-60" />
                  ) : (
                    <span className="w-44 text-muted">{label}</span>
                  )}
                  <span className="min-w-0 flex-1 font-medium break-words">{value}</span>
                  {isWaiting && checks ? <Chip tone={checks[key] ? "success" : "warning"}>{checks[key] ? "Matches" : key === "readable" ? "Hard to read" : "Differs"}</Chip> : null}
                </li>
              ) : null,
            )}
          </ul>
        </div>
      </PageBody>
      {isWaiting ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-canvas px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 lg:left-64 lg:px-10">
          <SaveError
            error={approve.error}
            onReload={() => {
              approve.reset();
              onReload();
            }}
          />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="min-w-0 flex-1 basis-56 text-sm" role={isMissing && !isAllTicked ? "alert" : undefined}>
              {isMissing && !isAllTicked ? (
                <span className="text-danger">Tick the three checks before you approve.</span>
              ) : (
                <span className="text-muted">
                  Rejecting asks for a reason, and the family gets it on WhatsApp.
                  <span className="hidden pointer-fine:xl:inline"> Keys: A approve, R reject, arrows to move.</span>
                </span>
              )}
            </p>
            <div className="flex gap-2 max-sm:w-full">
              <Button size="lg" className="max-sm:flex-1" icon={<X />} disabled={approve.isPending} onClick={() => setRejecting(true)}>
                Reject
              </Button>
              <Button size="lg" variant="primary" className="max-sm:flex-1 sm:min-w-32" icon={<Check />} loading={approve.isPending || approve.isSuccess} onClick={tryApprove}>
                Approve
              </Button>
            </div>
          </div>
        </div>
      ) : null}
      {rejecting ? <RejectDialog document={document} onClose={() => setRejecting(false)} onRejected={() => moveOn(`${traveller.name}'s family will get the reason`)} /> : null}
    </>
  );
}
