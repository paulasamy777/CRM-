"use client";

import { useId, useState } from "react";
import { SaveError } from "@/components/SaveError";
import { Button, ConfirmDialog, Dialog, Input, NumberInput } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { Board, Unit } from "@/lib/api/schemas/logistics";
import { COPY } from "./copy";
import { useBoardChange } from "./useBoard";

const MOST = 60;

/** Several at once, because nobody wants to add 20 rooms one by one. */
export function AddUnitsDialog({ board, onClose }: { board: Board; onClose: () => void }) {
  const { kind, tripId, units } = board;
  const copy = COPY[kind];
  const formId = useId();
  const [prefix, setPrefix] = useState(copy.prefix);
  const [first, setFirst] = useState<number | null>(units.length + 1);
  const [count, setCount] = useState<number | null>(1);
  const [capacity, setCapacity] = useState<number | null>(units.at(-1)?.capacity ?? copy.capacityDefault);
  const [checked, setChecked] = useState(false);
  const add = useBoardChange(board, (input: { names: string[]; capacity: number }) => api.logistics.addUnits(kind, tripId, input), onClose);
  const names = count && first !== null ? Array.from({ length: Math.min(count, MOST) }, (_, index) => `${prefix.trim()} ${first + index}`.trim()) : [];
  const errors = {
    first: first === null ? "Enter a number" : undefined,
    count: !count ? "Add at least 1" : count > MOST ? `Up to ${MOST} at once` : undefined,
    capacity: capacity ? undefined : "At least 1",
  };
  const show: Partial<typeof errors> = checked ? errors : {};
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !add.isPending && onClose()}
      title={copy.add}
      footer={
        <>
          <Button disabled={add.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={add.isPending}>
            Add {names.length > 1 ? `${names.length} ${copy.many}` : copy.one}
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
          if (!Object.values(errors).some(Boolean)) add.mutate({ names, capacity: capacity! });
        }}
      >
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <NumberInput label={`How many ${copy.many}`} value={count} onValueChange={setCount} error={show.count} />
          <NumberInput label={copy.capacity} value={capacity} onValueChange={setCapacity} error={show.capacity} />
          <Input label="Name" value={prefix} onChange={(event) => setPrefix(event.target.value)} />
          <NumberInput label="First number" value={first} onValueChange={setFirst} error={show.first} />
        </div>
        {names.length ? <p className="text-sm text-muted">{names.length > 1 ? `${names[0]} to ${names.at(-1)}` : names[0]}. You can rename each one later.</p> : null}
        <SaveError error={add.error} />
      </form>
    </Dialog>
  );
}

export function EditUnitDialog({ board, unit, onClose }: { board: Board; unit: Unit; onClose: () => void }) {
  const { kind, tripId } = board;
  const copy = COPY[kind];
  const formId = useId();
  const [name, setName] = useState(unit.name);
  const [capacity, setCapacity] = useState<number | null>(unit.capacity);
  const [checked, setChecked] = useState(false);
  const [removing, setRemoving] = useState(false);
  const save = useBoardChange(board, (input: { name: string; capacity: number }) => api.logistics.updateUnit(kind, tripId, unit.id, input), onClose);
  const remove = useBoardChange(board, () => api.logistics.removeUnit(kind, tripId, unit.id), onClose);
  const inside = board.travellers.filter((item) => item.unitId === unit.id).length;
  if (removing)
    return (
      <ConfirmDialog
        open
        onOpenChange={(open) => !open && setRemoving(false)}
        title={`Remove ${unit.name}?`}
        description={remove.isError ? getErrorMessage(remove.error) : inside ? `The ${inside === 1 ? "student" : `${inside} students`} in it will be without a ${copy.one}.` : "It is empty."}
        confirmLabel="Remove"
        danger
        pending={remove.isPending}
        onConfirm={() => remove.mutate(undefined)}
      />
    );
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !save.isPending && onClose()}
      title={`Edit ${unit.name}`}
      footer={
        <>
          <Button variant="ghost" className="text-danger sm:mr-auto" disabled={save.isPending} onClick={() => setRemoving(true)}>
            Remove {copy.one}
          </Button>
          <Button disabled={save.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="strong" loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="grid items-start gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          setChecked(true);
          if (name.trim() && capacity) save.mutate({ name: name.trim(), capacity });
        }}
      >
        <Input label="Name" value={name} onChange={(event) => setName(event.target.value)} error={checked && !name.trim() ? "Write a name" : undefined} />
        <NumberInput label={kind === "rooms" ? "Beds" : "Seats"} value={capacity} onValueChange={setCapacity} error={checked && !capacity ? "At least 1" : undefined} />
        <div className="sm:col-span-2">
          <SaveError error={save.error} />
        </div>
      </form>
    </Dialog>
  );
}
