"use client";

import { useId, useState, type ReactNode } from "react";
import { Button, DateInput, Dialog, Input } from "@/components/ui";
import { addDays, cairoDate, daysBetween } from "@/lib/dates";

export interface NewTripValues {
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
}

/** Name, destination and dates are all a draft needs (design 10.3). `length` is the number of days, when it is known. */
export function NewTripDialog({
  title,
  description,
  confirmLabel,
  defaults,
  length = 1,
  fixedDestination,
  destinations = [],
  pending,
  error,
  onClose,
  onSubmit,
}: {
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  defaults?: Partial<NewTripValues>;
  length?: number;
  fixedDestination?: boolean;
  destinations?: readonly string[];
  pending: boolean;
  error?: string;
  onClose: () => void;
  onSubmit: (values: NewTripValues) => void;
}) {
  const [values, setValues] = useState({ name: defaults?.name ?? "", destination: defaults?.destination ?? "", startDate: defaults?.startDate ?? null, endDate: defaults?.endDate ?? null });
  const [checked, setChecked] = useState(false);
  const formId = useId();
  const { name, destination, startDate, endDate } = values;
  const errors = {
    name: name.trim() ? undefined : "Give the trip a name",
    destination: destination.trim() ? undefined : "Write where it goes",
    startDate: !startDate ? "Pick the first day" : startDate < cairoDate() ? "This day has passed" : undefined,
    endDate: !endDate ? "Pick the last day" : startDate && endDate < startDate ? "The last day is before the first" : undefined,
  };
  const show: Partial<typeof errors> = checked ? errors : {};
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title={title}
      description={description}
      footer={
        <>
          <Button disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={pending}>
            {confirmLabel}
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
          event.stopPropagation();
          setChecked(true);
          if (Object.values(errors).some(Boolean)) return;
          onSubmit({ name: name.trim(), destination: destination.trim(), startDate: startDate!, endDate: endDate! });
        }}
      >
        <Input label="Trip name" value={name} onChange={(event) => setValues({ ...values, name: event.target.value })} error={show.name} />
        {fixedDestination ? null : (
          <>
            <Input label="Destination" list={`${formId}-places`} value={destination} onChange={(event) => setValues({ ...values, destination: event.target.value })} error={show.destination} />
            <datalist id={`${formId}-places`}>
              {destinations.map((place) => (
                <option key={place} value={place} />
              ))}
            </datalist>
          </>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <DateInput
            label="First day"
            value={startDate}
            min={cairoDate()}
            onValueChange={(next) => setValues({ ...values, startDate: next, endDate: next ? addDays(next, startDate && endDate && endDate >= startDate ? daysBetween(startDate, endDate) : length - 1) : endDate })}
            error={show.startDate}
          />
          <DateInput label="Last day" value={endDate} min={startDate ?? undefined} onValueChange={(next) => setValues({ ...values, endDate: next })} error={show.endDate} />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}
