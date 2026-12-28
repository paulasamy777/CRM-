"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { useState } from "react";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { Button, Dialog, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { BulkResult } from "@/lib/api/schemas/bulk";
import type { ReminderInput } from "@/lib/api/schemas/reminder";
import { formatPhone } from "@/lib/phone";
import { queryKeys } from "@/lib/query/keys";

const families = (count: number) => (count === 1 ? "1 family" : `${count} families`);

/** Shows the message and every recipient before anything is sent (design 9.1, 9.3). */
export function ReminderDialog({ input, onClose, onSent }: { input: ReminderInput | null; onClose: () => void; onSent?: (result: BulkResult) => void }) {
  return input ? <Body key={JSON.stringify(input)} input={input} onClose={onClose} onSent={onSent} /> : null;
}

function Body({ input, onClose, onSent }: { input: ReminderInput; onClose: () => void; onSent?: (result: BulkResult) => void }) {
  const queryClient = useQueryClient();
  // One key per opened dialog, so a retry never messages a family twice.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  // Always asked again, because someone may have paid a minute ago.
  const preview = useQuery({ queryKey: queryKeys.reminder(input), queryFn: ({ signal }) => api.reminders.preview(input, signal), staleTime: 0, gcTime: 0 });
  const send = useMutation({
    mutationFn: () => api.reminders.send(input, idempotencyKey),
    onSuccess: (result) => {
      const { done, failed } = result;
      if (failed.length === 0) toast.success(`Reminder sent to ${families(done.length)}`);
      else toast.error(`${done.length} sent, ${failed.length} failed`, { description: failed.map((item) => `${item.name}: ${item.reason}`).join(". "), duration: 12_000 });
      void queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.overview.all });
      onSent?.(result);
      onClose();
    },
  });
  const count = preview.data?.recipients.length ?? 0;

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !send.isPending && onClose()}
      title={input.kind === "payment" ? "Send payment reminder" : "Remind to upload ID"}
      description="Each family gets this on WhatsApp, with their own names and amounts."
      footer={
        <>
          <Button onClick={onClose} disabled={send.isPending}>
            Cancel
          </Button>
          <Button variant="primary" icon={<Send />} disabled={count === 0} loading={send.isPending} onClick={() => send.mutate()}>
            {count ? `Send to ${families(count)}` : "Send"}
          </Button>
        </>
      }
    >
      {preview.isPending ? (
        <Loading className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </Loading>
      ) : preview.isError ? (
        <ErrorState error={preview.error} onRetry={() => preview.refetch()} what="the message" />
      ) : (
        <div className="flex flex-col gap-5">
          {preview.data.message ? (
            <blockquote className="rounded-card rounded-tl-sm bg-subtle px-4 py-3 break-words whitespace-pre-line">{preview.data.message}</blockquote>
          ) : null}
          {count ? (
            <section>
              <h3 className="mb-1 text-sm font-medium">Goes to {families(count)}</h3>
              <ul className="divide-y divide-line">
                {preview.data.recipients.map((item) => (
                  <li key={item.bookingId} className="flex flex-wrap justify-between gap-x-4 py-2">
                    <span className="min-w-0">
                      {item.family} <span className="text-muted">for {item.traveller}</span>
                    </span>
                    <span className="text-muted tabular-nums">{formatPhone(item.phone)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p>Nobody here needs this reminder.</p>
          )}
          {preview.data.skipped.length ? (
            <section>
              <h3 className="mb-1 text-sm font-medium">Skipped</h3>
              <ul className="divide-y divide-line text-muted">
                {preview.data.skipped.map((item, index) => (
                  <li key={index} className="flex flex-wrap justify-between gap-x-4 py-2">
                    <span>{item.name}</span>
                    <span>{item.reason}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {send.isError ? (
            <p role="alert" className="text-sm text-danger">
              {getErrorMessage(send.error)}
            </p>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}
