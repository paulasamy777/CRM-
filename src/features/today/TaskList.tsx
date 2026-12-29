"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { EmptyState, ErrorState, SkeletonRows } from "@/components/feedback";
import { ReminderDialog } from "@/components/reminders/ReminderDialog";
import { Button, ButtonLink, Checkbox, Chip, Segmented, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { Task, TaskScope } from "@/lib/api/schemas/overview";
import type { ReminderInput } from "@/lib/api/schemas/reminder";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/dates";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { useNow } from "@/lib/useNow";
import { describeDue } from "@/lib/due";

const GROUPS = [
  { key: "now", label: "Now" },
  { key: "today", label: "Today" },
  { key: "week", label: "This week" },
] as const;

function actionOf(task: Task): { label: string; href: string } | { label: string; reminder: ReminderInput } {
  const { action } = task;
  switch (action.kind) {
    case "reply":
      return { label: "Reply", href: routes.request(action.requestId) };
    case "remind":
      return { label: "Send reminders", reminder: { kind: "payment", target: { filter: { view: "overdue", filters: { trip: [action.tripId] } } } } };
    case "review_documents":
      return { label: "Review", href: routes.idReview };
    case "review_cancellations":
      return { label: "Review", href: routes.cancellations };
    case "open_request":
      return { label: "Open", href: routes.request(action.requestId) };
    case "open_trip":
      return { label: "Open", href: routes.trip(action.tripId) };
    case "assign_manager":
      return { label: "Assign", href: routes.trip(action.tripId) };
  }
}

export function TaskList() {
  const [scope, setScope] = useState<TaskScope>("mine");
  const [reminder, setReminder] = useState<ReminderInput | null>(null);
  const [showDone, setShowDone] = useState(false);
  const now = useNow();
  const queryClient = useQueryClient();
  const tasks = useQuery({ queryKey: queryKeys.overview.tasks(scope), queryFn: ({ signal }) => api.overview.tasks(scope, signal), refetchInterval: 60_000 });
  const complete = useMutation({
    mutationFn: (id: string) => api.overview.completeTask(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.overview.all }),
    onError: (error) => toast.error(getErrorMessage(error)),
  });
  const open = tasks.data?.open ?? [];
  const done = tasks.data?.doneToday ?? [];

  return (
    <section aria-labelledby="tasks-title" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="tasks-title" aria-live="polite">
          {tasks.data ? (open.length === 1 ? "1 thing needs you" : `${open.length} things need you`) : "Tasks"}
        </h2>
        <Segmented
          label="Whose tasks"
          value={scope}
          onValueChange={setScope}
          options={[
            { value: "mine", label: "Mine" },
            { value: "everyone", label: "Everyone" },
          ]}
        />
      </div>

      {tasks.isPending ? (
        <SkeletonRows rows={5} />
      ) : tasks.isError ? (
        <ErrorState error={tasks.error} onRetry={() => tasks.refetch()} what="your tasks" />
      ) : open.length === 0 ? (
        <EmptyState icon={<CircleCheck />} title="Nothing needs you right now" description="New requests, uploads and overdue payments show up here." className="rounded-card border border-line" />
      ) : (
        <div className="flex flex-col gap-6">
          {GROUPS.map((group) => {
            const items = open.filter((task) => task.group === group.key);
            if (items.length === 0) return null;
            return (
              <div key={group.key}>
                <h3 className="mb-1.5 text-sm font-medium">
                  {group.label} <span className="ml-1 font-normal text-muted tabular-nums">{items.length}</span>
                </h3>
                <ul className="border-t border-line">
                  {items.map((task) => {
                    const urgent = task === open[0] && task.group === "now";
                    const due = describeDue(task, now);
                    const action = actionOf(task);
                    const variant = urgent ? "primary" : "outline";
                    return (
                      <li key={task.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-3 py-3", urgent && "bg-selected")}>
                        {task.canComplete ? (
                          <Checkbox
                            hideLabel
                            label={`Mark done: ${task.title}`}
                            checked={complete.isPending && complete.variables === task.id}
                            disabled={complete.isPending}
                            onCheckedChange={() => complete.mutate(task.id)}
                          />
                        ) : null}
                        <div className="min-w-0 flex-1 basis-52">
                          <p className="font-medium break-words">{task.title}</p>
                          <p className="text-sm break-words text-muted">{task.detail}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 max-sm:w-full max-sm:justify-between">
                          {due.tone ? <Chip tone={due.tone}>{due.text}</Chip> : <span className="text-sm text-muted">{due.text}</span>}
                          <span className="flex justify-end sm:w-36">
                            {"href" in action ? (
                              <ButtonLink size="sm" variant={variant} href={action.href} prefetch={false}>
                                {action.label}
                                <span className="sr-only">: {task.title}</span>
                              </ButtonLink>
                            ) : (
                              <Button size="sm" variant={variant} onClick={() => setReminder(action.reminder)}>
                                {action.label}
                                <span className="sr-only">: {task.title}</span>
                              </Button>
                            )}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {done.length ? (
        <div className="mt-5 text-sm">
          <p className="text-muted">
            {done.length} done today ·{" "}
            <button type="button" aria-expanded={showDone} onClick={() => setShowDone(!showDone)} className="min-h-8 rounded font-medium text-text hover:underline pointer-coarse:min-h-11">
              {showDone ? "Hide" : "Show"}
            </button>
          </p>
          {showDone ? (
            <ul className="mt-2 flex flex-col gap-2">
              {done.map((task) => (
                <li key={task.id} className="flex flex-wrap gap-x-2 text-muted">
                  <CircleCheck aria-hidden="true" className="size-4 shrink-0 self-center text-success" />
                  <span className="text-text">{task.title}</span>
                  <span>
                    {task.by}, {formatTime(task.at)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <ReminderDialog input={reminder} onClose={() => setReminder(null)} />
    </section>
  );
}
