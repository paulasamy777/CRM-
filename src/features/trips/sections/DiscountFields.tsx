"use client";

import { MoneyInput, PercentInput, Select, Switch } from "@/components/ui";
import type { Discount } from "@/lib/api/schemas/trip";
import { formatEgp } from "@/lib/money";

interface DiscountDraft {
  on: boolean;
  kind: Discount["kind"];
  value: number | null;
}

export const describeDiscount = (discount: Discount | null) => (discount ? (discount.kind === "percent" ? `${discount.value}% off` : `${formatEgp(discount.value)} off`) : "No discount");
export const discountDraft = (discount: Discount | null): DiscountDraft => ({ on: discount !== null, kind: discount?.kind ?? "percent", value: discount?.value ?? null });
export const toDiscount = ({ on, kind, value }: DiscountDraft): Discount | null => (on && value ? { kind, value } : null);
export const checkDiscount = ({ on, kind, value }: DiscountDraft, price: number) => ({
  value: !on ? undefined : !value ? "Enter the discount" : (kind === "percent" ? value >= 100 : price > 0 && value >= price) ? "This is the whole price" : undefined,
});

export function DiscountFields({ draft, set, error }: { draft: DiscountDraft; set: (patch: Partial<DiscountDraft>) => void; error?: string }) {
  return (
    <>
      <div className="flex min-h-9 items-center gap-3">
        <Switch label="Give this discount" checked={draft.on} onCheckedChange={(on) => set({ on })} />
        <span aria-hidden="true">Give this discount</span>
      </div>
      {draft.on ? (
        <div className="grid grid-cols-[minmax(0,1fr)_6rem] items-start gap-3 sm:max-w-sm">
          {draft.kind === "percent" ? (
            <PercentInput key="percent" label="Discount" value={draft.value} onValueChange={(value) => set({ value })} error={error} />
          ) : (
            <MoneyInput key="fixed" label="Discount" value={draft.value} onValueChange={(value) => set({ value })} error={error} />
          )}
          <Select
            label="In"
            value={draft.kind}
            onChange={(event) => set({ kind: event.target.value as Discount["kind"], value: null })}
            options={[
              { value: "percent", label: "%" },
              { value: "fixed", label: "EGP" },
            ]}
          />
        </div>
      ) : null}
    </>
  );
}
