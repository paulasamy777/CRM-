"use client";

import { useState } from "react";
import { DateInput, MoneyInput, Select } from "@/components/ui";
import type { QuoteInstallment } from "@/lib/api/schemas/request";
import { cairoDate } from "@/lib/dates";
import { describePlan, PLAN_SIZES, splitPlan } from "./plan";

/** How many installments, then the amounts and dates for those who need other ones. */
export function PlanFields({ price, plan, onChange, error }: { price: number; plan: QuoteInstallment[]; onChange: (plan: QuoteInstallment[]) => void; error?: string }) {
  const [open, setOpen] = useState(false);
  const isOpen = open || Boolean(error);
  const update = (index: number, changes: Partial<QuoteInstallment>) => onChange(plan.map((item, i) => (i === index ? { ...item, ...changes } : item)));
  return (
    <div className="flex flex-col gap-3">
      <Select
        label="Payment plan"
        value={String(plan.length)}
        onChange={(event) => onChange(splitPlan(price, Number(event.target.value), plan))}
        options={PLAN_SIZES.map((count) => ({ value: String(count), label: count === 1 ? "Full payment at booking" : `${count} installments` }))}
        hint={describePlan(plan)}
        error={error}
      />
      <button type="button" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)} className="min-h-8 self-start rounded text-sm font-medium hover:underline pointer-coarse:min-h-11">
        {isOpen ? "Hide" : "Change"} amounts and dates
      </button>
      {isOpen ? (
        <ol className="flex flex-col gap-3">
          {plan.map((item, index) => (
            <li key={index} className="grid gap-3 min-[360px]:grid-cols-2">
              <MoneyInput label={item.label} value={item.amount || null} onValueChange={(amount) => update(index, { amount: amount ?? 0 })} />
              {index === 0 ? (
                <p className="self-end pb-3 text-sm text-muted">At booking</p>
              ) : (
                <DateInput label="Due on" min={cairoDate()} value={item.dueDate} onValueChange={(dueDate) => update(index, { dueDate })} />
              )}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
