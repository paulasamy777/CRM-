"use client";

import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";
import { SaveError } from "@/components/SaveError";
import { Button, Dialog, Input, MoneyInput, NumberInput, Segmented, toast } from "@/components/ui";
import { api } from "@/lib/api";
import type { EstimateRule } from "@/lib/api/schemas/settings";
import { overlap } from "@/lib/estimate";
import { describeSize } from "./rules";

const blank = { destination: "", days: 1 as number | null, minSize: null as number | null, maxSize: null as number | null, price: null as number | null };

export function RuleDialog({ rule, rules, onClose, onSaved }: { rule: EstimateRule | null; /** The rules in use. */ rules: EstimateRule[]; onClose: () => void; onSaved: (rule: EstimateRule) => void }) {
  const [draft, setDraft] = useState(rule ?? blank);
  const [anySize, setAnySize] = useState(!rule || (rule.minSize === null && rule.maxSize === null));
  const [checked, setChecked] = useState(false);
  const formId = useId();
  const listId = useId();
  const { destination, days, price } = draft;
  const minSize = anySize ? null : draft.minSize;
  const maxSize = anySize ? null : draft.maxSize;
  const errors = {
    destination: destination.trim() ? undefined : "Write the destination",
    days: days && days <= 30 ? undefined : "Enter 1 to 30 days",
    minSize: anySize || minSize ? undefined : "Enter the smallest group",
    maxSize: minSize && maxSize !== null && maxSize < minSize ? "This is smaller than the first number" : undefined,
    price: price ? undefined : "Enter a price",
  };
  const show: Partial<typeof errors> = checked ? errors : {};
  const clash = days && !Object.values(errors).some(Boolean) ? rules.find((other) => other.id !== rule?.id && overlap(other, { destination, days, minSize, maxSize })) : undefined;
  const save = useMutation({
    mutationFn: () => {
      const input = { destination: destination.trim(), days: days!, minSize, maxSize, price: price! };
      return rule ? api.settings.saveRule(rule.id, { ...input, version: rule.version }) : api.settings.createRule(input);
    },
    onSuccess: (next) => {
      onSaved(next);
      toast.success(rule ? "Saved" : "Rule added");
      onClose();
    },
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !save.isPending && onClose()}
      title={rule ? "Edit rule" : "Add rule"}
      footer={
        <>
          <Button disabled={save.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="strong" loading={save.isPending}>
            {rule ? "Save" : "Add rule"}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          setChecked(true);
          if (!Object.values(errors).some(Boolean)) save.mutate();
        }}
      >
        <Input label="Destination" list={listId} autoComplete="off" value={destination} onChange={(event) => setDraft({ ...draft, destination: event.target.value })} error={show.destination} />
        <datalist id={listId}>
          {[...new Set(rules.map((item) => item.destination))].map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <NumberInput label="Length" suffix="days" value={days} onValueChange={(value) => setDraft({ ...draft, days: value })} error={show.days} />
        <div>
          <p className="mb-1.5 font-medium">Group size</p>
          <Segmented
            label="Group size"
            value={anySize ? "any" : "range"}
            onValueChange={(value) => setAnySize(value === "any")}
            options={[
              { value: "any", label: "Any size" },
              { value: "range", label: "From and to" },
            ]}
          />
          {anySize ? null : (
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <NumberInput label="From" suffix="students" value={draft.minSize} onValueChange={(value) => setDraft({ ...draft, minSize: value })} error={show.minSize} />
              <NumberInput label="To" hint="Empty for no limit" suffix="students" value={draft.maxSize} onValueChange={(value) => setDraft({ ...draft, maxSize: value })} error={show.maxSize} />
            </div>
          )}
        </div>
        <MoneyInput label="Base price for one student" value={price} onValueChange={(value) => setDraft({ ...draft, price: value })} error={show.price} />
        {clash ? (
          <p role="status" className="rounded-control border border-warning-line bg-warning-bg p-3 text-sm">
            The rule for {clash.destination}, {describeSize(clash).toLowerCase()}, covers some of the same trips. You can still save this one.
          </p>
        ) : null}
        <SaveError error={save.error} />
      </form>
    </Dialog>
  );
}
