"use client";

import { Check, Plus, Trash2 } from "lucide-react";
import { Button, DateInput, IconButton, MoneyInput, PercentInput, Select } from "@/components/ui";
import type { PlanInstallment } from "@/lib/api/schemas/trip";
import { addDays } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { planRest } from "@/lib/plan";

export type PlanRow = Omit<PlanInstallment, "value"> & { value: number | null };

const newRow = (kind: PlanRow["kind"] = "amount"): PlanRow => ({ id: crypto.randomUUID(), label: "", kind, value: null, dueDate: null });

export const toPlanDraft = (items: readonly PlanInstallment[]): PlanRow[] => (items.length ? [...items] : [newRow(), newRow()]);

/** Names follow the order, so they are never typed by hand. */
export const fromPlanDraft = (rows: readonly PlanRow[]): PlanInstallment[] =>
  rows.map((row, index) => ({ ...row, value: row.value ?? 0, label: index === 0 ? "Deposit" : `Installment ${index + 1}`, dueDate: index === 0 ? null : row.dueDate }));

/** The whole plan in one form, because changing one amount always changes another. */
export function PlanFields({ plan, onChange, price, startDate, error }: { plan: PlanRow[]; onChange: (plan: PlanRow[]) => void; price: number; startDate: string; error?: string }) {
  const change = (index: number, patch: Partial<PlanRow>) => onChange(plan.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const rows = fromPlanDraft(plan);
  const rest = planRest(price, rows);
  const lastIndex = plan.length - 1;
  const last = plan[lastIndex];
  const lastNeeds = last.kind === "amount" ? (last.value ?? 0) + rest : 0;
  return (
    <div className="flex flex-col gap-4">
      <ol className="flex flex-col gap-4">
        {plan.map((row, index) => (
          <li key={row.id} className="flex items-start gap-2">
            <fieldset className="min-w-0 flex-1">
              <legend className="mb-2 text-sm text-muted">{index === 0 ? "To book the seat" : rows[index].label}</legend>
              <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-3 md:grid-cols-[minmax(0,1fr)_5.5rem_minmax(0,1fr)]">
                {row.kind === "amount" ? (
                  <MoneyInput key="amount" label="Amount" value={row.value} onValueChange={(value) => change(index, { value })} />
                ) : (
                  <PercentInput key="percent" label="Part of the price" value={row.value} onValueChange={(value) => change(index, { value })} />
                )}
                <Select
                  label="In"
                  value={row.kind}
                  onChange={(event) => change(index, { kind: event.target.value as PlanRow["kind"], value: null })}
                  options={[
                    { value: "amount", label: "EGP" },
                    { value: "percent", label: "%" },
                  ]}
                />
                {index ? (
                  <div className="col-span-2 md:col-span-1">
                    <DateInput label="Due on" min={plan[index - 1].dueDate ? addDays(plan[index - 1].dueDate!, 1) : undefined} max={addDays(startDate, -1)} value={row.dueDate} onValueChange={(dueDate) => change(index, { dueDate })} />
                  </div>
                ) : null}
              </div>
            </fieldset>
            {plan.length > 2 ? (
              <span className="mt-14 w-9 shrink-0">
                {index > 0 ? (
                  <IconButton label={`Remove ${rows[index].label}`} onClick={() => onChange(plan.filter((_, i) => i !== index))}>
                    <Trash2 />
                  </IconButton>
                ) : null}
              </span>
            ) : null}
          </li>
        ))}
      </ol>
      <Button size="sm" variant="ghost" icon={<Plus />} className="-ml-2 self-start" onClick={() => onChange([...plan, newRow(last.kind)])}>
        Add installment
      </Button>
      <div aria-live="polite" className="flex min-h-9 flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {rest === 0 ? (
          <span className="flex items-center gap-1.5 text-success">
            <Check aria-hidden="true" className="size-4" /> Adds up to {formatEgp(price)}
          </span>
        ) : (
          <>
            <span className="text-warning">{rest > 0 ? `${formatEgp(rest)} left to reach ${formatEgp(price)}` : `${formatEgp(-rest)} over ${formatEgp(price)}`}</span>
            {lastNeeds > 0 ? (
              <Button size="sm" onClick={() => change(lastIndex, { value: lastNeeds })}>
                Make the last one {formatEgp(lastNeeds)}
              </Button>
            ) : null}
          </>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
