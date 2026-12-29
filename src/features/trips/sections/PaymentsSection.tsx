"use client";

import { SettingForm, SettingGroup, SettingRow, SettingsPage, SettingSwitch } from "@/components/settings";
import type { Trip } from "@/lib/api/schemas/trip";
import { formatWeekday } from "@/lib/dates";
import { describeLateFee } from "@/lib/lateFee";
import { formatEgp } from "@/lib/money";
import { planAmounts, planProblem } from "@/lib/plan";
import { useTrip } from "../useTrip";
import { checkDiscount, describeDiscount, discountDraft, DiscountFields, toDiscount } from "./DiscountFields";
import { checkLateFee, lateFeeDraft, LateFeeFields, toLateFee } from "./LateFeeFields";
import { fromPlanDraft, PlanFields, toPlanDraft } from "./PlanFields";
import { NEW_BOOKINGS_ONLY } from "./PricingSection";

const METHODS: { key: keyof Trip["payments"]["methods"]; label: string; detail: string }[] = [
  { key: "card", label: "Card", detail: "Families pay on the site, through Paymob" },
  { key: "instapay", label: "InstaPay", detail: "Staff check the receipt and record it" },
  { key: "cash", label: "Cash", detail: "Staff record it" },
];

export function PaymentsSection() {
  const { trip, save, canEdit, reload } = useTrip();
  const { payments, pricing, basics, seatsBooked } = trip;
  const { installments } = payments;
  const amounts = planAmounts(pricing.price, installments);
  const onlyOption = payments.payInFull !== payments.deposit;
  const onlyMethod = Object.values(payments.methods).filter(Boolean).length === 1;
  const newOnly = seatsBooked ? NEW_BOOKINGS_ONLY : null;
  const lateFee = describeLateFee(payments.lateFee);

  return (
    <SettingsPage readOnly={!canEdit}>
      <SettingGroup title="Ways to pay" description="At least one stays on.">
        <SettingSwitch label="Pay in full" checked={payments.payInFull} disabled={onlyOption && payments.payInFull} onChange={(payInFull) => save("payments", { payInFull })} />
        <SettingSwitch
          label="Installments"
          checked={payments.deposit}
          detail={payments.deposit || installments.length >= 2 ? null : "Set up the plan below first"}
          disabled={(onlyOption && payments.deposit) || (!payments.deposit && installments.length < 2)}
          onChange={(deposit) => save("payments", { deposit })}
        />
      </SettingGroup>

      <SettingGroup title="Installments" description="They must add up to the trip price.">
        <SettingRow
          label="Plan"
          empty={pricing.price ? "No plan yet" : "Set the price first"}
          value={
            installments.length ? (
              <ol className="flex flex-col gap-2">
                {installments.map((item, index) => (
                  <li key={item.id} className="flex flex-wrap justify-between gap-x-4">
                    <span>
                      {item.label}
                      <span className="block text-sm text-muted">{item.dueDate ? formatWeekday(item.dueDate) : "At booking"}</span>
                    </span>
                    <span className="text-right tabular-nums">
                      {formatEgp(amounts[index])}
                      {item.kind === "percent" ? <span className="block text-sm text-muted">{item.value}%</span> : null}
                    </span>
                  </li>
                ))}
              </ol>
            ) : null
          }
        >
          {pricing.price ? (
            <SettingForm
              initial={{ plan: toPlanDraft(installments) }}
              check={({ plan }) => ({ plan: planProblem({ price: pricing.price, startDate: basics.startDate, installments: fromPlanDraft(plan) }) ?? undefined })}
              note={newOnly}
              onSave={({ plan }) => save("payments", { installments: fromPlanDraft(plan), deposit: true })}
              onReload={reload}
            >
              {({ draft, set, errors }) => <PlanFields plan={draft.plan} onChange={(plan) => set({ plan })} price={pricing.price} startDate={basics.startDate} error={errors.plan} />}
            </SettingForm>
          ) : null}
        </SettingRow>
        <SettingRow label="Late fee" value={lateFee.text} detail={lateFee.detail}>
          <SettingForm initial={lateFeeDraft(payments.lateFee)} check={checkLateFee} note={newOnly} onSave={(draft) => save("payments", { lateFee: toLateFee(draft) })} onReload={reload}>
            {({ draft, set, errors }) => <LateFeeFields draft={draft} set={set} errors={errors} example={amounts[1] ?? pricing.price} />}
          </SettingForm>
        </SettingRow>
      </SettingGroup>

      <SettingGroup title="Discounts">
        <SettingRow label="Pay in full" title="Pay-in-full discount" value={describeDiscount(payments.payInFullDiscount)} detail={payments.payInFullDiscount ? "When the whole price is paid at once" : null}>
          <SettingForm initial={discountDraft(payments.payInFullDiscount)} check={(draft) => checkDiscount(draft, pricing.price)} onSave={(draft) => save("payments", { payInFullDiscount: toDiscount(draft) })} onReload={reload}>
            {({ draft, set, errors }) => <DiscountFields draft={draft} set={set} error={errors.value} />}
          </SettingForm>
        </SettingRow>
        {payments.payInFullDiscount ? (
          <SettingSwitch label="Early payoff" checked={payments.discountOnEarlyPayoff} detail="Also gives this discount when a family pays all of the rest early" onChange={(discountOnEarlyPayoff) => save("payments", { discountOnEarlyPayoff })} />
        ) : null}
        <SettingRow label="Siblings" title="Sibling discount" value={describeDiscount(payments.siblingDiscount)} detail={payments.siblingDiscount ? "From the second traveller in a family" : null}>
          <SettingForm initial={discountDraft(payments.siblingDiscount)} check={(draft) => checkDiscount(draft, pricing.price)} onSave={(draft) => save("payments", { siblingDiscount: toDiscount(draft) })} onReload={reload}>
            {({ draft, set, errors }) => <DiscountFields draft={draft} set={set} error={errors.value} />}
          </SettingForm>
        </SettingRow>
        {payments.siblingDiscount && payments.payInFullDiscount ? (
          <SettingSwitch label="Both together" checked={payments.siblingStacks} detail="A sibling who pays in full gets both discounts" onChange={(siblingStacks) => save("payments", { siblingStacks })} />
        ) : null}
      </SettingGroup>

      <SettingGroup title="How payments are taken">
        {METHODS.map(({ key, label, detail }) => (
          <SettingSwitch key={key} label={label} checked={payments.methods[key]} detail={detail} disabled={onlyMethod && payments.methods[key]} onChange={(on) => save("payments", { methods: { ...payments.methods, [key]: on } })} />
        ))}
      </SettingGroup>
    </SettingsPage>
  );
}
