"use client";

import { MoneyInput, NumberInput, PercentInput, RadioCards, Select } from "@/components/ui";
import type { LateFeeRule } from "@/lib/api/schemas/trip";
import { exampleLateFee } from "@/lib/lateFee";
import { formatEgp } from "@/lib/money";

export interface LateFeeDraft {
  kind: LateFeeRule["kind"];
  amount: number | null;
  initial: number | null;
  percent: number | null;
  per: "day" | "week";
  graceDays: number | null;
  cap: number | null;
}

export const lateFeeDraft = (rule: LateFeeRule): LateFeeDraft => ({ amount: null, initial: null, percent: null, per: "day", graceDays: 0, cap: null, ...rule });

export const checkLateFee = ({ kind, amount, initial, percent, graceDays, cap }: LateFeeDraft) => ({
  amount: (kind === "fixed" || kind === "growing") && !amount ? "Enter an amount" : undefined,
  initial: kind === "growing" && initial === null ? "Enter an amount, or 0" : undefined,
  percent: kind === "percentage" && !percent ? "Enter a percentage" : undefined,
  graceDays: kind !== "none" && graceDays === null ? "Enter a number, or 0" : undefined,
  cap: kind === "growing" && cap !== null && cap < (initial ?? 0) ? "This is below the first amount" : undefined,
});

export function toLateFee({ kind, amount, initial, percent, per, graceDays, cap }: LateFeeDraft): LateFeeRule {
  const grace = graceDays ?? 0;
  if (kind === "fixed") return { kind, amount: amount ?? 0, graceDays: grace };
  if (kind === "percentage") return { kind, percent: percent ?? 0, graceDays: grace, cap: cap || null };
  if (kind === "growing") return { kind, initial: initial ?? 0, amount: amount ?? 0, per, graceDays: grace, cap: cap || null };
  return { kind: "none" };
}

export function LateFeeFields({ draft, set, errors, example }: { draft: LateFeeDraft; set: (patch: Partial<LateFeeDraft>) => void; errors: Partial<Record<keyof LateFeeDraft, string>>; /** An installment of this trip, to show what the rule comes to. */ example: number }) {
  const { kind } = draft;
  const isReady = kind !== "none" && !Object.values(checkLateFee(draft)).some(Boolean);
  const days = (draft.graceDays ?? 0) + 10;
  return (
    <>
      <RadioCards
        label="Late fee"
        hideLabel
        columns={2}
        value={kind}
        onValueChange={(next) => set({ kind: next })}
        options={[
          { value: "none", label: "None" },
          { value: "fixed", label: "Fixed amount" },
          { value: "percentage", label: "Percentage", description: "Of the late installment" },
          { value: "growing", label: "Growing", description: "Adds up every day or week" },
        ]}
      />
      {kind === "none" ? null : (
        <div className="grid items-start gap-4 sm:grid-cols-2">
          {kind === "growing" ? <MoneyInput label="First amount" value={draft.initial} onValueChange={(initial) => set({ initial })} error={errors.initial} /> : null}
          {kind === "percentage" ? (
            <PercentInput label="Percentage" value={draft.percent} onValueChange={(percent) => set({ percent })} error={errors.percent} />
          ) : (
            <MoneyInput key={kind} label={kind === "growing" ? "Then add" : "Amount"} value={draft.amount} onValueChange={(amount) => set({ amount })} error={errors.amount} />
          )}
          {kind === "growing" ? (
            <Select
              label="Every"
              value={draft.per}
              onChange={(event) => set({ per: event.target.value as LateFeeDraft["per"] })}
              options={[
                { value: "day", label: "Day" },
                { value: "week", label: "Week" },
              ]}
            />
          ) : null}
          <NumberInput label="Grace days" hint="Days after the due date without a fee." value={draft.graceDays} onValueChange={(graceDays) => set({ graceDays })} error={errors.graceDays} />
          {kind === "fixed" ? null : <MoneyInput label="Highest fee (optional)" value={draft.cap} onValueChange={(cap) => set({ cap })} error={errors.cap} />}
        </div>
      )}
      {isReady && example ? (
        <p className="text-sm text-muted">
          For example, {formatEgp(example)} paid {days} days late costs {formatEgp(exampleLateFee(toLateFee(draft), example, days))} more.
        </p>
      ) : null}
    </>
  );
}
