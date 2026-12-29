"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { CopyButton } from "@/components/CopyButton";
import { DetailList } from "@/components/DetailList";
import { SaveError } from "@/components/SaveError";
import { DayList } from "@/components/trips/DayList";
import { NewTripDialog } from "@/components/trips/NewTripDialog";
import { UnsavedGuard } from "@/components/UnsavedGuard";
import { Button, ButtonLink, Checkbox, Chip, DateInput, MoneyInput, NumberInput, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { Quote, QuoteInput, RequestDetail } from "@/lib/api/schemas/request";
import { cairoDate, formatDate, formatDateTime } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { checkQuote, describePlan, fitPlan, type QuoteErrors } from "./plan";
import { PlanFields } from "./PlanFields";
import { QuotePreview } from "./QuotePreview";
import { useRequestSaved } from "./RequestScreen";
import { QUOTE_STATUS } from "@/lib/requestText";

const pickInput = ({ pricePerStudent, students, freeTeacherSeats, validUntil, installments, extras, days }: QuoteInput): QuoteInput => ({ pricePerStudent, students, freeTeacherSeats, validUntil, installments, extras, days });

/** A side panel on wide screens. On a phone its footer is a bar fixed to the bottom (design 9.2). */
function PanelFrame({ title, note, badge, children, footer }: { title: string; note?: ReactNode; badge?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col rounded-card border border-line bg-panel lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)]">
      <div className="flex min-h-0 flex-col gap-4 p-5 lg:overflow-y-auto">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2>{title}</h2>
            {badge}
          </div>
          {note ? <p className="mt-0.5 text-sm text-muted">{note}</p> : null}
        </div>
        {children}
      </div>
      {footer ? (
        <div className="flex flex-col gap-3 border-t border-line p-4 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 max-lg:bg-panel max-lg:pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5">{footer}</div>
      ) : null}
    </section>
  );
}

const Total = ({ quote }: { quote: Pick<QuoteInput, "pricePerStudent" | "students"> }) => (
  <p className="flex flex-wrap items-baseline justify-between gap-x-4">
    <span className="text-muted">Total for {quote.students} students</span>
    <span className="text-xl font-semibold tabular-nums">{formatEgp(quote.pricePerStudent * quote.students)}</span>
  </p>
);

export function QuotePanel({ request, canManage, onReload }: { request: RequestDetail; canManage: boolean; onReload: () => void }) {
  const { quote, stage } = request;
  const [revising, setRevising] = useState(false);
  const isClosed = stage === "won" || stage === "lost";
  if (canManage && !isClosed && (!quote || quote.status === "draft" || quote.status === "changes_requested" || revising)) {
    return <QuoteForm request={request} onReload={onReload} onCancel={revising ? () => setRevising(false) : undefined} />;
  }
  if (!quote) return <PanelFrame title="Quote">{<p className="text-muted">No quote was sent.</p>}</PanelFrame>;
  return <SentQuote request={request} quote={quote} canManage={canManage && !isClosed} onRevise={() => setRevising(true)} />;
}

function SentQuote({ request, quote, canManage, onRevise }: { request: RequestDetail; quote: Quote; canManage: boolean; onRevise: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [converting, setConverting] = useState(false);
  const { label, tone } = QUOTE_STATUS[quote.status];
  const convert = useMutation({
    mutationFn: (values: { name: string; startDate: string; endDate: string }) => api.requests.convert(request.id, values),
    onSuccess: ({ tripId }) => {
      for (const queryKey of [queryKeys.requests.all, queryKeys.overview.all, queryKeys.bookings.options]) void queryClient.invalidateQueries({ queryKey });
      toast.success("Draft trip created");
      router.push(routes.trip(tripId));
    },
  });
  const isApproved = quote.status === "approved";
  const isLate = quote.status === "sent" && quote.validUntil < cairoDate();
  return (
    <PanelFrame
      title="Quote"
      badge={<Chip tone={isLate ? "warning" : tone}>{isLate ? "Out of date" : label}</Chip>}
      note={quote.sentAt ? `Version ${quote.version}, sent ${formatDateTime(quote.sentAt)}` : undefined}
      footer={
        <>
          <Total quote={quote} />
          {quote.tripId ? (
            <ButtonLink href={routes.trip(quote.tripId)} variant="strong" className="hover:bg-strong-hover">
              Open the trip
            </ButtonLink>
          ) : canManage ? (
            <div className="flex gap-2">
              {isApproved ? null : (
                <Button className="flex-1" onClick={onRevise}>
                  Change the quote
                </Button>
              )}
              {isApproved ? (
                <Button className="flex-1" variant="primary" onClick={() => setConverting(true)}>
                  Convert to trip
                </Button>
              ) : null}
            </div>
          ) : null}
        </>
      }
    >
      {isApproved ? <p>The school approved this quote.</p> : null}
      {quote.link ? (
        <div className="flex items-center gap-2 rounded-control border border-line bg-canvas py-1 pr-1 pl-3">
          <span className="min-w-0 flex-1 truncate text-sm text-muted">{quote.link}</span>
          <CopyButton text={quote.link} label="Copy link" variant="ghost" />
        </div>
      ) : null}
      <DetailList
        className="border-y border-line"
        rows={[
          { label: "Price per student", value: formatEgp(quote.pricePerStudent) },
          { label: "Free teacher seats", value: quote.freeTeacherSeats },
          { label: "Valid until", value: formatDate(quote.validUntil) },
          { label: "Payment plan", value: describePlan(quote.installments) },
          { label: "Extras", value: quote.extras.filter((extra) => extra.offered).map((extra) => `${extra.name}, ${formatEgp(extra.price)}`).join("\n") },
        ]}
      />
      <div>
        <h3 className="mb-2 text-sm font-medium">Itinerary</h3>
        <DayList days={quote.days} readOnly onChange={() => {}} />
      </div>
      {converting ? (
        <NewTripDialog
          title="Convert to trip"
          description="Creates a draft trip with the price, plan, extras and itinerary of this quote. Nothing is published."
          confirmLabel="Create draft trip"
          fixedDestination
          length={quote.days.length}
          defaults={{ name: `${request.destination} with ${request.schoolName}`, destination: request.destination }}
          pending={convert.isPending || convert.isSuccess}
          error={convert.isError ? getErrorMessage(convert.error) : undefined}
          onClose={() => setConverting(false)}
          onSubmit={({ name, startDate, endDate }) => convert.mutate({ name, startDate, endDate })}
        />
      ) : null}
    </PanelFrame>
  );
}

function QuoteForm({ request, onReload, onCancel }: { request: RequestDetail; onReload: () => void; onCancel?: () => void }) {
  const { id, version, quote } = request;
  const saved = useRequestSaved();
  const base = pickInput(quote ?? request.suggestion);
  const [draft, setDraft] = useState(base);
  const [checked, setChecked] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const isDirty = JSON.stringify(draft) !== JSON.stringify(base);
  const problems = checkQuote(draft);
  const errors: QuoteErrors = checked ? problems : {};
  const isValid = Object.keys(problems).length === 0;
  const set = (changes: Partial<QuoteInput>) => setDraft((current) => ({ ...current, ...changes }));

  const save = useMutation({
    mutationFn: () => api.requests.saveQuote(id, { version, quote: draft }),
    onSuccess: (next) => {
      saved(next);
      toast.success("Draft saved");
    },
  });
  const send = useMutation({
    mutationFn: () => api.requests.sendQuote(id, { version, quote: draft }),
    onSuccess: (next) => {
      saved(next);
      toast.success(`Quote sent to ${next.contact.name}`);
    },
  });
  const busy = save.isPending || send.isPending;
  const ifValid = (run: () => void) => () => {
    setChecked(true);
    if (isValid) run();
  };

  return (
    <PanelFrame
      title={quote?.status === "sent" || quote?.status === "changes_requested" ? `Quote, version ${quote.version + 1}` : "Quote"}
      note={quote ? undefined : "Filled in from the request and the estimate rule."}
      footer={
        <>
          <Total quote={draft} />
          <SaveError
            error={save.error}
            onReload={() => {
              save.reset();
              onReload();
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button className="flex-1" disabled={busy} onClick={ifValid(() => setPreviewing(true))}>
              Preview
            </Button>
            <Button className="flex-1" disabled={busy || (!isDirty && Boolean(quote))} loading={save.isPending} onClick={ifValid(() => save.mutate())}>
              Save draft
            </Button>
            <Button className="flex-1 basis-32" variant="primary" disabled={busy} onClick={ifValid(() => setPreviewing(true))}>
              Send quote
            </Button>
          </div>
          {checked && !isValid ? (
            <p role="alert" className="text-sm text-danger">
              Check the fields in red first.
            </p>
          ) : null}
        </>
      }
    >
      <UnsavedGuard when={isDirty && !send.isSuccess} />
      {quote?.status === "changes_requested" && quote.schoolNote ? (
        <div className="rounded-control border border-warning-line bg-warning-bg p-3">
          <p className="text-sm font-medium text-warning">The school asked for a change</p>
          <p className="break-words">{quote.schoolNote}</p>
        </div>
      ) : null}
      {onCancel ? (
        <p className="text-sm text-muted">
          The school keeps seeing version {quote?.version} until you send this one.{" "}
          <button type="button" className="font-medium text-text underline" onClick={onCancel}>
            Keep version {quote?.version}
          </button>
        </p>
      ) : null}
      <div className="grid gap-4 min-[360px]:grid-cols-2">
        <MoneyInput
          label="Price per student"
          value={draft.pricePerStudent || null}
          onValueChange={(price) => set({ pricePerStudent: price ?? 0, ...(price ? { installments: fitPlan(price, draft.installments) } : {}) })}
          error={errors.pricePerStudent}
        />
        <NumberInput label="Students" value={draft.students || null} onValueChange={(students) => set({ students: students ?? 0 })} error={errors.students} />
        <NumberInput label="Free teacher seats" value={draft.freeTeacherSeats} onValueChange={(seats) => set({ freeTeacherSeats: seats ?? 0 })} />
        <DateInput label="Valid until" min={cairoDate()} value={draft.validUntil || null} onValueChange={(date) => set({ validUntil: date ?? "" })} error={errors.validUntil} />
      </div>
      <PlanFields price={draft.pricePerStudent} plan={draft.installments} onChange={(installments) => set({ installments })} error={errors.installments} />
      {draft.extras.length ? (
        <fieldset>
          <legend className="text-sm font-medium">Extras</legend>
          <p className="mb-2 text-sm text-muted">Families choose these when they book. Not in the total.</p>
          <div className="flex flex-col gap-3">
            {draft.extras.map((extra) => (
              <Checkbox
                key={extra.id}
                label={`${extra.name}, + ${formatEgp(extra.price)}`}
                checked={extra.offered}
                onCheckedChange={(offered) => set({ extras: draft.extras.map((item) => (item.id === extra.id ? { ...item, offered } : item)) })}
              />
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="flex flex-col">
        <h3 className="mb-2 text-sm font-medium">Itinerary</h3>
        <DayList days={draft.days} onChange={(days) => set({ days })} />
        {errors.days ? <p className="text-sm text-danger">{errors.days}</p> : null}
      </div>
      {previewing ? (
        <QuotePreview
          request={request}
          quote={draft}
          sending={send.isPending}
          error={send.error}
          onClose={() => {
            send.reset();
            setPreviewing(false);
          }}
          onSend={() => send.mutate()}
        />
      ) : null}
    </PanelFrame>
  );
}
