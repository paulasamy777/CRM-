"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { SettingForm, SettingGroup, SettingRow, SettingsPage } from "@/components/settings";
import { Button, Dialog, IconButton, Input, MoneyInput, NumberInput, PercentInput, Switch, toast } from "@/components/ui";
import { getErrorMessage } from "@/lib/api";
import type { Addon, RefundTier } from "@/lib/api/schemas/trip";
import { formatEgp } from "@/lib/money";
import { followPrice, planProblem } from "@/lib/plan";
import { describeTiers } from "@/lib/tiers";
import { useTrip } from "../useTrip";

/** Until the owner decides otherwise, a new price only counts for new bookings (design 9.5). */
export const NEW_BOOKINGS_ONLY = "Counts for new bookings only. Families who booked keep their price and dates.";

export function PricingSection() {
  const { trip, save, canEdit, reload } = useTrip();
  const { pricing, payments, basics, seatsBooked } = trip;

  const planNote = (price: number | null) => {
    if (!price || !payments.deposit || !payments.installments.length || price === pricing.price) return null;
    const next = followPrice(price, payments.installments);
    if (planProblem({ price, installments: next, startDate: basics.startDate })) return "The installments no longer add up. Fix them in Payments after you save.";
    const index = next.findIndex((item, i) => item.value !== payments.installments[i].value);
    return index < 0 ? null : `${next[index].label} becomes ${formatEgp(next[index].value)}, so the plan still adds up.`;
  };

  return (
    <SettingsPage readOnly={!canEdit}>
      <SettingGroup title="Price">
        <SettingRow label="Per student" value={pricing.price ? formatEgp(pricing.price) : null}>
          <SettingForm
            initial={{ price: (pricing.price || null) as number | null }}
            check={({ price }) => ({ price: price ? undefined : "Enter a price above zero" })}
            note={({ price }) => [planNote(price), seatsBooked ? NEW_BOOKINGS_ONLY : null].filter(Boolean).join(" ")}
            onSave={({ price }) => save("pricing", { price: price! })}
            onReload={reload}
          >
            {({ draft, set, errors }) => <MoneyInput label="Price per student" value={draft.price} onValueChange={(price) => set({ price })} error={errors.price} />}
          </SettingForm>
        </SettingRow>
        <SettingRow label="Free teacher seats" value={String(pricing.freeTeacherSeats)}>
          <SettingForm initial={{ seats: pricing.freeTeacherSeats as number | null }} check={({ seats }) => ({ seats: seats === null ? "Enter a number, or 0" : undefined })} onSave={({ seats }) => save("pricing", { freeTeacherSeats: seats! })} onReload={reload}>
            {({ draft, set, errors }) => <NumberInput label="Free teacher seats" hideLabel value={draft.seats} onValueChange={(seats) => set({ seats })} error={errors.seats} />}
          </SettingForm>
        </SettingRow>
      </SettingGroup>
      <Extras />
      <SettingGroup title="Cancellation refunds" description="What a family gets back, by how long before departure they cancel.">
        <SettingRow
          label="Refund tiers"
          value={pricing.refundTiers.length ? describeTiers(pricing.refundTiers).map(({ tier }) => (tier.percent ? `${tier.percent}%` : "nothing")).join(" · ") : null}
          detail={describeTiers(pricing.refundTiers).map(({ label }) => label).join(" · ") || null}
        >
          <SettingForm
            initial={{ tiers: toDraft(pricing.refundTiers) }}
            check={({ tiers }) => ({ tiers: tierProblem(tiers) })}
            note={seatsBooked ? NEW_BOOKINGS_ONLY : null}
            onSave={({ tiers }) => save("pricing", { refundTiers: tiers.map((tier) => ({ minDays: tier.minDays!, percent: tier.percent! })).toSorted((a, b) => b.minDays - a.minDays) })}
            onReload={reload}
          >
            {({ draft, set, errors }) => <TierFields tiers={draft.tiers} onChange={(tiers) => set({ tiers })} error={errors.tiers} />}
          </SettingForm>
        </SettingRow>
      </SettingGroup>
    </SettingsPage>
  );
}

export type TierDraft = { minDays: number | null; percent: number | null };

const toDraft = (tiers: readonly RefundTier[]): TierDraft[] => (tiers.length ? tiers.toSorted((a, b) => b.minDays - a.minDays) : [{ minDays: 0, percent: 0 }]);

/** The last tier always starts at day 0, so together they cover every day, and equal days are refused, so none overlap. */
export function tierProblem(tiers: readonly TierDraft[]): string | undefined {
  if (tiers.some((tier) => tier.minDays === null || tier.percent === null)) return "Fill in every number.";
  if (new Set(tiers.map((tier) => tier.minDays)).size < tiers.length) return "Two tiers start on the same day.";
  const sorted = tiers.toSorted((a, b) => b.minDays! - a.minDays!);
  if (sorted.some((tier, index) => index > 0 && tier.percent! > sorted[index - 1].percent!)) return "A later cancellation cannot give back more than an earlier one.";
  return undefined;
}

export function TierFields({ tiers, onChange, error }: { tiers: TierDraft[]; onChange: (tiers: TierDraft[]) => void; error?: string }) {
  const change = (index: number, patch: Partial<TierDraft>) => onChange(tiers.map((tier, i) => (i === index ? { ...tier, ...patch } : tier)));
  const isValid = !tierProblem(tiers);
  const labels = isValid ? new Map(describeTiers(tiers as RefundTier[]).map(({ tier, label }) => [tier.minDays, label])) : null;
  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-4">
        {tiers.map((tier, index) => {
          const isLast = index === tiers.length - 1;
          return (
            <li key={index} className="flex items-start gap-2">
              <div className="grid min-w-0 flex-1 grid-cols-2 gap-3">
                <NumberInput label="Days before, or more" value={tier.minDays} disabled={isLast} onValueChange={(minDays) => change(index, { minDays })} hint={labels?.get(tier.minDays ?? -1)} />
                <PercentInput label="Refund" value={tier.percent} onValueChange={(percent) => change(index, { percent })} />
              </div>
              <span className="mt-7 w-9 shrink-0">
                {isLast ? null : (
                  <IconButton label={`Remove tier ${index + 1}`} onClick={() => onChange(tiers.filter((_, i) => i !== index))}>
                    <Trash2 />
                  </IconButton>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      <Button size="sm" variant="ghost" icon={<Plus />} className="-ml-2 self-start" onClick={() => onChange([...tiers.slice(0, -1), { minDays: null, percent: null }, tiers.at(-1)!])}>
        Add tier
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Extras() {
  const { trip, save, canEdit } = useTrip();
  const { addons } = trip.pricing;
  const [open, setOpen] = useState<Addon | "new" | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const store = async (id: string, next: Addon[]) => {
    setPending(id);
    try {
      await save("pricing", { addons: next });
      setOpen(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setPending(null);
    }
  };
  const isNew = open === "new";
  return (
    <SettingGroup
      title="Extras"
      description="Optional, paid with the first installment."
      actions={
        canEdit ? (
          <Button icon={<Plus />} onClick={() => setOpen("new")}>
            Add extra
          </Button>
        ) : null
      }
    >
      {addons.length ? (
        addons.map((addon) => (
          <SettingRow
            key={addon.id}
            label={addon.name}
            value={formatEgp(addon.price)}
            detail={addon.limit === null ? null : `Up to ${addon.limit} students`}
            action={
              <span className="flex items-center gap-3">
                {canEdit ? (
                  <Button variant="ghost" size="sm" onClick={() => setOpen(addon)}>
                    Edit<span className="sr-only"> {addon.name}</span>
                  </Button>
                ) : null}
                <Switch label={`Offer ${addon.name}`} checked={addon.enabled} disabled={!canEdit} pending={pending === addon.id && open === null} onCheckedChange={(enabled) => void store(addon.id, addons.map((item) => (item.id === addon.id ? { ...item, enabled } : item)))} />
              </span>
            }
          />
        ))
      ) : (
        <p className="px-4 py-3 text-muted">No extras yet.</p>
      )}
      {open ? (
        <ExtraDialog
          key={isNew ? "new" : open.id}
          addon={isNew ? null : open}
          pending={pending !== null}
          onClose={() => setOpen(null)}
          onSave={(values) => {
            const addon = isNew ? { id: crypto.randomUUID(), enabled: true, ...values } : { ...open, ...values };
            void store(addon.id, isNew ? [...addons, addon] : addons.map((item) => (item.id === addon.id ? addon : item)));
          }}
          onRemove={isNew ? undefined : () => void store(open.id, addons.filter((item) => item.id !== open.id))}
        />
      ) : null}
    </SettingGroup>
  );
}

function ExtraDialog({ addon, pending, onClose, onSave, onRemove }: { addon: Addon | null; pending: boolean; onClose: () => void; onSave: (values: Pick<Addon, "name" | "price" | "limit">) => void; onRemove?: () => void }) {
  const [name, setName] = useState(addon?.name ?? "");
  const [price, setPrice] = useState<number | null>(addon?.price ?? null);
  const [limit, setLimit] = useState<number | null>(addon?.limit ?? null);
  const [checked, setChecked] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={(next) => !next && !pending && onClose()}
      title={addon ? "Edit extra" : "Add extra"}
      footer={
        <>
          {onRemove ? (
            <Button variant="ghost" className="text-danger sm:mr-auto" disabled={pending} onClick={onRemove}>
              Remove extra
            </Button>
          ) : null}
          <Button disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="extra-form" variant="strong" loading={pending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id="extra-form"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setChecked(true);
          if (name.trim() && price) onSave({ name: name.trim(), price, limit: limit || null });
        }}
      >
        <Input label="Name" value={name} onChange={(event) => setName(event.target.value)} error={checked && !name.trim() ? "Name the extra" : undefined} />
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyInput label="Price" value={price} onValueChange={setPrice} error={checked && !price ? "Enter a price above zero" : undefined} />
          <NumberInput label="Student limit" hint="Leave it empty for no limit." value={limit} onValueChange={setLimit} />
        </div>
      </form>
    </Dialog>
  );
}
