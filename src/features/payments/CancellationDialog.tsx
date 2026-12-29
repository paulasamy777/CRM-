"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { DetailList } from "@/components/DetailList";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { useMoneyChanged } from "@/components/payments/useBookingSaved";
import { SaveError } from "@/components/SaveError";
import { StatusChip } from "@/components/status/StatusChip";
import { Button, Dialog, MoneyInput, RadioCards, ReasonDialog, Spinner, Textarea, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { CancellationDetail, RefundInput } from "@/lib/api/schemas/payment";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { describeTiers } from "@/lib/tiers";

/** The review of one request: what was paid, the tier for today, and the refund staff decide on (design 10.4). */
export function CancellationDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const changed = useMoneyChanged();
  const query = useQuery({
    queryKey: queryKeys.payments.cancellation(id),
    queryFn: ({ signal }) => api.cancellations.get(id, signal),
    staleTime: 0,
    // The refund is a process, not a click: ask until Paymob confirms it.
    refetchInterval: ({ state }) => (state.data?.status === "processing" ? 2_000 : false),
  });
  const status = query.data?.status;
  const [wasProcessing, setWasProcessing] = useState(false);
  if (status === "processing" && !wasProcessing) setWasProcessing(true);
  const isSettled = wasProcessing && status !== undefined && status !== "processing";
  useEffect(() => {
    if (isSettled) changed();
  }, [isSettled, changed]);

  if (query.data) return <Loaded key={query.data.version} request={query.data} onReload={() => query.refetch()} onClose={onClose} />;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} size="lg" title="Cancellation request">
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} what="this request" />
      ) : (
        <Loading className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </Loading>
      )}
    </Dialog>
  );
}

const days = (count: number) => (count < 0 ? "after departure" : count === 0 ? "today" : count === 1 ? "1 day left" : `${count} days left`);

function Loaded({ request, onReload, onClose }: { request: CancellationDetail; onReload: () => void; onClose: () => void }) {
  const { id, version, paid, paidByCard, paidByHand, suggested, tier, status, decision } = request;
  const formId = useId();
  const changed = useMoneyChanged();
  const queryClient = useQueryClient();
  const canRefund = request.allowedActions.includes("refund");
  // One key per opened review, so a double tap or a retry never refunds twice.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState<number | null>(decision?.amount ?? suggested);
  const [method, setMethod] = useState<RefundInput["method"]>(status !== "failed" && paidByCard > 0 && paidByCard >= suggested ? "card" : "hand");
  const [reason, setReason] = useState(decision?.reason ?? "");
  const [checked, setChecked] = useState(false);
  const [declining, setDeclining] = useState(false);

  const saved = (next: CancellationDetail) => {
    queryClient.setQueryData(queryKeys.payments.cancellation(id), next);
    changed();
  };
  const refund = useMutation({
    mutationFn: (input: RefundInput) => api.cancellations.refund(input, idempotencyKey),
    onSuccess: (next) => {
      saved(next);
      if (next.status === "processing") return;
      toast.success(next.status === "closed" ? "Booking cancelled without a refund" : `${formatEgp(next.refund)} refund recorded`);
      onClose();
    },
  });
  const decline = useMutation({
    mutationFn: (text: string) => api.cancellations.decline(id, { version, reason: text }),
    onSuccess: (next) => {
      saved(next);
      toast.success("Request declined. The booking stays as it was.");
      onClose();
    },
  });

  if (declining)
    return (
      <ReasonDialog
        open
        onOpenChange={(open) => !open && setDeclining(false)}
        title="Decline the request"
        description={`${request.travellerName} keeps the seat, and the payments stay as they are.`}
        confirmLabel="Decline"
        pending={decline.isPending}
        error={decline.isError ? getErrorMessage(decline.error) : undefined}
        onConfirm={(text) => decline.mutate(text)}
      />
    );

  const errors = {
    amount:
      amount === null
        ? "Enter an amount, or 0 for no refund"
        : amount > paid
          ? `The family paid ${formatEgp(paid)}`
          : method === "card" && amount > paidByCard
            ? `Only ${formatEgp(paidByCard)} was paid by card. Refund the rest by hand.`
            : undefined,
    reason: reason.trim() ? undefined : "Write a reason",
  };
  const show: Partial<typeof errors> = checked ? errors : {};
  const isFirst = status === "requested";
  const confirm = amount ? `${isFirst ? "Cancel and refund" : "Refund"} ${formatEgp(amount)}` : isFirst ? "Cancel without a refund" : "Close without a refund";

  return (
    <Dialog
      open
      keepOpen={canRefund}
      onOpenChange={(open) => !open && !refund.isPending && onClose()}
      size="lg"
      title={isFirst ? `Cancel ${request.travellerName}'s booking?` : `${request.travellerName}'s cancellation`}
      description={
        <>
          {request.tripName} ·{" "}
          <Link href={routes.booking(request.bookingId)} prefetch={false} className="underline">
            {request.code}
          </Link>
        </>
      }
      footer={
        canRefund ? (
          <>
            {request.allowedActions.includes("decline") ? (
              <Button className="sm:mr-auto" disabled={refund.isPending} onClick={() => setDeclining(true)}>
                Decline the request
              </Button>
            ) : null}
            <Button type="submit" form={formId} variant="danger" loading={refund.isPending}>
              {confirm}
            </Button>
          </>
        ) : null
      }
    >
      <div className="grid items-start gap-x-8 gap-y-5 sm:grid-cols-2">
        <section className="min-w-0">
          <blockquote className="rounded-card rounded-tl-sm bg-subtle px-4 py-3 break-words">{request.familyNote || "No reason given."}</blockquote>
          <p className="mt-1 text-sm text-muted">Asked {formatDateTime(request.requestedAt)}</p>
          <DetailList
            narrow
            className="mt-3 border-y border-line"
            rows={[
              { label: "Paid", value: [paidByCard ? `${formatEgp(paidByCard)} by card` : "", paidByHand ? `${formatEgp(paidByHand)} by InstaPay or cash` : ""].filter(Boolean).join("\n") || "Nothing" },
              { label: "Departure", value: `${formatDate(request.departure)}, ${days(request.daysBefore)}` },
            ]}
          />
          <h3 className="mt-4 mb-1 text-sm font-medium">Refund rules of this trip</h3>
          <ul className="text-sm">
            {describeTiers(request.tiers).map((item) => {
              const isToday = canRefund && item.tier.minDays === tier?.minDays;
              return (
                <li key={item.tier.minDays} className={cn("flex justify-between gap-3 rounded-lg px-2 py-1.5", isToday ? "bg-selected font-medium" : "text-muted")}>
                  <span>
                    {item.label}
                    {isToday ? " (today)" : ""}
                  </span>
                  <span className="tabular-nums">{item.tier.percent}%</span>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="min-w-0">
          {status === "failed" ? (
            <p role="alert" className="mb-4 rounded-control border border-danger-line bg-danger-bg p-3">
              The card refund failed{decision?.failure ? `: ${decision.failure}` : "."} The booking is cancelled, but the money has not gone back yet.
            </p>
          ) : null}
          {canRefund ? (
            <form
              id={formId}
              noValidate
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                setChecked(true);
                if (!errors.amount && !errors.reason) refund.mutate({ cancellationId: id, version, amount: amount!, method: amount ? method : "hand", reason: reason.trim() });
              }}
            >
              <div>
                <MoneyInput label="Refund" value={amount} onValueChange={setAmount} error={show.amount} />
                <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Common amounts">
                  <Button size="sm" onClick={() => setAmount(suggested)}>
                    Suggested {formatEgp(suggested)}
                  </Button>
                  {paid && paid !== suggested ? (
                    <Button size="sm" onClick={() => setAmount(paid)}>
                      All {formatEgp(paid)}
                    </Button>
                  ) : null}
                  {suggested ? (
                    <Button size="sm" onClick={() => setAmount(0)}>
                      None
                    </Button>
                  ) : null}
                </div>
              </div>
              {amount === 0 ? null : (
                <RadioCards
                  label="How it goes back"
                  value={method}
                  onValueChange={setMethod}
                  options={[
                    { value: "card", label: "To the card", description: paidByCard ? "Paymob sends it, usually in a few days." : "Nothing was paid by card.", disabled: paidByCard === 0 },
                    { value: "hand", label: "By hand", description: "You send it yourself by InstaPay or cash. This only records it." },
                  ]}
                />
              )}
              <Textarea label="Reason" rows={3} value={reason} onChange={(event) => setReason(event.target.value)} error={show.reason} hint="Saved in the history with your name." />
              {isFirst ? <p className="text-sm text-muted">The booking is cancelled right away, and the seat goes back on sale. This cannot be undone.</p> : null}
              <SaveError
                error={refund.error}
                onReload={() => {
                  refund.reset();
                  onReload();
                }}
              />
            </form>
          ) : (
            <div aria-live="polite">
              <StatusChip kind="cancellation" status={status} />
              {status === "processing" ? (
                <p className="mt-3 flex items-start gap-3">
                  <Spinner className="mt-1" />
                  <span>Paymob is sending {formatEgp(request.refund)} back to the card. You can close this, and the list shows when it is confirmed.</span>
                </p>
              ) : null}
              {decision ? (
                <DetailList
                  narrow
                  className="mt-2"
                  rows={[
                    { label: "Refund", value: decision.amount ? formatEgp(decision.amount) : "None" },
                    { label: "Sent", value: decision.amount ? (decision.method === "card" ? "To the card" : "By hand") : null },
                    { label: "Decided", value: `${formatDateTime(decision.at)}, by ${decision.by}` },
                    { label: "Reason", value: decision.reason },
                  ]}
                />
              ) : status === "requested" ? (
                <p className="mt-3 text-muted">Suggested refund: {formatEgp(suggested)}. Only people who may refund can decide.</p>
              ) : null}
            </div>
          )}
        </section>
      </div>
    </Dialog>
  );
}
