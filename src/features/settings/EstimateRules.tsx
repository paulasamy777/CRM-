"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, MoreHorizontal, Plus, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { EmptyState, ErrorState, Loading, Skeleton } from "@/components/feedback";
import { SaveError } from "@/components/SaveError";
import { UnsavedGuard } from "@/components/UnsavedGuard";
import { StatusChip } from "@/components/status/StatusChip";
import { Button, Card, IconButton, Menu, MenuItem, MoneyInput, NumberInput, PercentInput, Popover, Checkbox, Select, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { Adjustments, EstimateRule, Estimates } from "@/lib/api/schemas/settings";
import { estimateFor, overlap, ruleFor } from "@/lib/estimate";
import { formatAmount, formatEgp } from "@/lib/money";
import { queryKeys } from "@/lib/query/keys";
import { PlanExtras } from "./PlanExtras";
import { RuleDialog } from "./RuleDialog";
import { describeLength, describeMonths, describeSize, MONTHS } from "./rules";

const COLUMNS = "sm:grid sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1.3fr)_10.5rem_5.5rem_2.5rem] sm:items-center sm:gap-x-4";

export function EstimateRules() {
  const query = useQuery({ queryKey: queryKeys.settings.estimates, queryFn: ({ signal }) => api.settings.estimates(signal), staleTime: 60_000 });
  if (query.isPending)
    return (
      <Loading>
        <Skeleton className="h-96" />
      </Loading>
    );
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} what="the estimate rules" />;
  return <Loaded estimates={query.data} reload={() => query.refetch()} />;
}

type RulePatch = Partial<Omit<EstimateRule, "id" | "version">>;

function Loaded({ estimates, reload }: { estimates: Estimates; reload: () => void }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState<EstimateRule | "new" | null>(null);
  const [draft, setDraft] = useState<Adjustments>(estimates.adjustments);
  const put = (rule: EstimateRule) =>
    queryClient.setQueryData<Estimates>(queryKeys.settings.estimates, (old) => old && { ...old, rules: old.rules.some(({ id }) => id === rule.id) ? old.rules.map((item) => (item.id === rule.id ? rule : item)) : [...old.rules, rule] });
  const save = useMutation({
    mutationFn: ({ rule, patch }: { rule: EstimateRule; patch: RulePatch }) => api.settings.saveRule(rule.id, { version: rule.version, ...patch }),
    onSuccess: put,
  });
  const rules = estimates.rules.toSorted((a, b) => a.destination.localeCompare(b.destination) || a.days - b.days || (a.minSize ?? 0) - (b.minSize ?? 0));
  const active = rules.filter((rule) => rule.status === "active");
  const clashes = active.flatMap((a, index) => active.slice(index + 1).filter((b) => overlap(a, b)).map((b) => [a, b] as const));

  return (
    <div className="flex flex-col gap-10">
      <section className="min-w-0">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="min-w-0 flex-1 basis-64">
            <h2>Estimate rules</h2>
            <p className="text-sm text-muted">Base prices for one student, behind the range schools see on Plan a school trip.</p>
          </div>
          <Button variant="primary" icon={<Plus />} onClick={() => setOpen("new")}>
            Add rule
          </Button>
        </div>
        {clashes.length ? (
          <div role="status" className="mb-3 rounded-control border border-warning-line bg-warning-bg p-3 text-sm">
            <p className="font-medium text-warning">More than one rule in use covers the same trip</p>
            <ul className="mt-1 list-disc pl-5">
              {clashes.map(([a, b]) => (
                <li key={`${a.id}-${b.id}`}>
                  {a.destination}, {describeLength(a.days).toLowerCase()}: {describeSize(a).toLowerCase()} and {describeSize(b).toLowerCase()}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <Card>
          {rules.length ? (
            <>
              <div aria-hidden="true" className={`hidden border-b border-line px-5 py-3 text-sm text-muted ${COLUMNS}`}>
                <span>Destination</span>
                <span>Length</span>
                <span>Group size</span>
                <span>Base price</span>
                <span>Status</span>
              </div>
              <ul aria-label="Estimate rules" className="divide-y divide-line">
                {rules.map((rule) => (
                  <li key={rule.id} className={`relative px-4 py-2.5 sm:px-5 ${COLUMNS}`}>
                    <p className="font-medium max-sm:pr-12">{rule.destination}</p>
                    <p className="max-sm:text-sm max-sm:text-muted">{describeLength(rule.days)}</p>
                    <p className="max-sm:text-sm max-sm:text-muted">{describeSize(rule)}</p>
                    <PriceCell rule={rule} onSave={(price) => save.mutateAsync({ rule, patch: { price } })} />
                    <div>
                      <StatusChip kind="rule" status={rule.status} />
                    </div>
                    <div className="max-sm:absolute max-sm:top-2 max-sm:right-2">
                      <Menu trigger={<IconButton variant="ghost" label={`Actions for ${rule.destination}, ${describeLength(rule.days)}, ${describeSize(rule)}`}><MoreHorizontal /></IconButton>}>
                        <MenuItem onSelect={() => setOpen(rule)}>Edit rule</MenuItem>
                        <MenuItem onSelect={() => save.mutate({ rule, patch: { status: rule.status === "active" ? "paused" : "active" } }, { onError: (error) => toast.error(getErrorMessage(error)) })}>{rule.status === "active" ? "Pause" : "Use again"}</MenuItem>
                      </Menu>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <EmptyState title="No rules yet" description="Schools see Priced on request until you add one." />
          )}
        </Card>
        <p className="mt-2 text-sm text-muted">Click a price to change it. Enter saves, Esc cancels. Trips without a rule show as Priced on request.</p>
      </section>
      <PlanExtras />
      <AdjustmentsForm key={estimates.version} estimates={estimates} draft={draft} setDraft={setDraft} reload={reload} />
      <TryIt rules={rules} adjustments={draft} />
      {open ? <RuleDialog rule={open === "new" ? null : open} rules={active} onClose={() => setOpen(null)} onSaved={put} /> : null}
    </div>
  );
}

function PriceCell({ rule, onSave }: { rule: EstimateRule; onSave: (price: number) => Promise<unknown> }) {
  const [draft, setDraft] = useState<{ price: number | null } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const name = `${rule.destination}, ${describeLength(rule.days)}, ${describeSize(rule)}`;
  const close = () => {
    setDraft(null);
    setError(undefined);
  };
  if (!draft)
    return (
      <button type="button" onClick={() => setDraft({ price: rule.price })} aria-label={`Change the price of ${name}: ${formatEgp(rule.price)}`} className="-ml-2.5 flex min-h-10 items-center rounded-control border border-transparent px-2.5 tabular-nums hover:border-input-line hover:bg-panel pointer-coarse:min-h-11">
        <span>
          <span className="sm:hidden">EGP </span>
          {formatAmount(rule.price)}
        </span>
      </button>
    );
  const save = async () => {
    if (!draft.price) return setError("Enter a price");
    if (draft.price === rule.price) return close();
    setPending(true);
    try {
      await onSave(draft.price);
      close();
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setPending(false);
    }
  };
  return (
    <form
      noValidate
      className="flex items-start gap-1 max-sm:my-2 sm:-ml-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !pending) close();
      }}
    >
      <MoneyInput autoFocus className="min-w-0 flex-1" label={`Price of ${name}`} hideLabel disabled={pending} value={draft.price} onValueChange={(price) => setDraft({ price })} error={error} />
      <IconButton type="submit" label="Save price" disabled={pending}><Check /></IconButton>
      <IconButton label="Cancel" disabled={pending} className="sm:hidden" onClick={close}><X /></IconButton>
    </form>
  );
}

type Percents = { [K in keyof Adjustments]: Adjustments[K] | null };

function AdjustmentsForm({ estimates, draft, setDraft, reload }: { estimates: Estimates; draft: Adjustments; setDraft: (next: Adjustments) => void; reload: () => void }) {
  const queryClient = useQueryClient();
  // What is typed, which can be empty for a moment. The last good value feeds "Try it".
  const [typed, setTyped] = useState<Percents>(draft);
  const [checked, setChecked] = useState(false);
  const save = useMutation({
    mutationFn: () => api.settings.saveAdjustments({ ...draft, version: estimates.version }),
    onSuccess: (next) => {
      queryClient.setQueryData(queryKeys.settings.estimates, next);
      toast.success("Saved");
    },
  });
  const isChanged = JSON.stringify(typed) !== JSON.stringify(estimates.adjustments);
  const set = (patch: Partial<Percents>) => {
    const next = { ...typed, ...patch };
    setTyped(next);
    if (!Object.values(patch).includes(null)) setDraft({ ...draft, ...patch } as Adjustments);
  };
  const missing = (value: number | null) => (checked && value === null ? "Enter a number" : undefined);
  const undo = () => {
    save.reset();
    setTyped(estimates.adjustments);
    setDraft(estimates.adjustments);
    setChecked(false);
  };
  return (
    <section className="min-w-0">
      <UnsavedGuard when={isChanged} />
      <h2>Adjustments</h2>
      <p className="mb-3 text-sm text-muted">Applied on top of the base price.</p>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setChecked(true);
          if (!Object.values(typed).includes(null)) save.mutate();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <PercentInput signed label="Under 30 students" value={typed.under30} onValueChange={(under30) => set({ under30 })} error={missing(typed.under30)} />
          <PercentInput signed label="Over 80 students" value={typed.over80} onValueChange={(over80) => set({ over80 })} error={missing(typed.over80)} />
          <div className="min-w-0">
            <PercentInput signed label="Peak months" value={typed.peak} onValueChange={(peak) => set({ peak })} error={missing(typed.peak)} />
            <PeakMonths months={draft.peakMonths} onChange={(peakMonths) => set({ peakMonths })} />
          </div>
          <PercentInput label="Range shown, either side" value={typed.range} onValueChange={(range) => set({ range })} error={missing(typed.range)} />
        </div>
        <SaveError error={save.error} onReload={reload} />
        {isChanged ? (
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" disabled={save.isPending} onClick={undo}>
              Undo changes
            </Button>
            <Button type="submit" variant="strong" loading={save.isPending}>
              Save adjustments
            </Button>
          </div>
        ) : null}
      </form>
    </section>
  );
}

function PeakMonths({ months, onChange }: { months: number[]; onChange: (months: number[]) => void }) {
  return (
    <Popover
      label="Peak months"
      trigger={
        <button type="button" className="mt-1.5 min-h-8 text-left text-sm text-muted underline underline-offset-3 hover:text-text pointer-coarse:min-h-11">
          {months.length ? describeMonths(months) : "Pick the months"}
        </button>
      }
    >
      <div className="grid grid-cols-2 gap-x-6 gap-y-3 p-4">
        {MONTHS.map((label, index) => {
          const month = index + 1;
          return <Checkbox key={label} label={label} checked={months.includes(month)} onCheckedChange={(on) => onChange((on ? [...months, month] : months.filter((item) => item !== month)).toSorted((a, b) => a - b))} />;
        })}
      </div>
    </Popover>
  );
}

/** What a school would see, with the numbers on the screen, saved or not. */
function TryIt({ rules, adjustments }: { rules: EstimateRule[]; adjustments: Adjustments }) {
  const destinations = [...new Set(rules.map((rule) => rule.destination))];
  const [trip, setTrip] = useState<{ destination: string; days: number | null; students: number | null; month: number }>({ destination: destinations[0] ?? "", days: rules[0]?.days ?? 1, students: 60, month: 3 });
  const { days, students } = trip;
  let result: ReactNode = <p className="text-muted">Fill in the trip to see its range.</p>;
  if (trip.destination && days && students) {
    const rule = ruleFor(rules, { destination: trip.destination, days, students });
    if (rule) {
      const { low, high, lines } = estimateFor(rule, adjustments, { students, month: trip.month });
      result = (
        <>
          <p className="text-xl font-medium tabular-nums">{low === high ? formatEgp(low) : `${formatEgp(low)} – ${formatAmount(high)}`}</p>
          <p className="text-sm text-muted">
            For one student. Base price {formatEgp(rule.price)}
            {lines.map(({ label, percent }) => `, ${label.toLowerCase()} ${percent > 0 ? "+" : "−"}${Math.abs(percent)}%`).join("")}.
          </p>
        </>
      );
    } else
      result = (
        <>
          <p className="text-xl font-medium">Priced on request</p>
          <p className="text-sm text-muted">No rule in use covers this trip.</p>
        </>
      );
  }
  if (!destinations.length) return null;
  return (
    <section aria-label="Try it" className="min-w-0">
      <h2>Try it</h2>
      <p className="mb-3 text-sm text-muted">See the range for a sample trip. It uses the numbers above, even before you save them.</p>
      <Card className="p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Select label="Destination" value={trip.destination} onChange={(event) => setTrip({ ...trip, destination: event.target.value })} options={destinations.map((value) => ({ value, label: value }))} />
          <NumberInput label="Days" value={days} onValueChange={(value) => setTrip({ ...trip, days: value })} />
          <NumberInput label="Students" value={students} onValueChange={(value) => setTrip({ ...trip, students: value })} />
          <Select label="Month" value={String(trip.month)} onChange={(event) => setTrip({ ...trip, month: Number(event.target.value) })} options={MONTHS.map((label, index) => ({ value: String(index + 1), label }))} />
        </div>
        <div role="status" className="mt-5 border-t border-line pt-4">
          {result}
        </div>
      </Card>
    </section>
  );
}
