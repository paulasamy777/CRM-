"use client";

import { MoreHorizontal, Plus } from "lucide-react";
import { useState } from "react";
import { EmptyState, ErrorState, Loading, Skeleton } from "@/components/feedback";
import { Button, Card, Dialog, IconButton, Input, Menu, MenuItem, MoneyInput, toast } from "@/components/ui";
import { getErrorMessage } from "@/lib/api";
import type { Settings } from "@/lib/api/schemas/settings";
import { formatEgp } from "@/lib/money";
import { useSaveSettings, useSettings } from "./useSettings";

type Extra = Settings["planExtras"][number];

/** What a school can tick in Plan a school trip. A quote starts with the same list. */
export function PlanExtras() {
  const query = useSettings();
  if (query.isPending)
    return (
      <Loading>
        <Skeleton className="h-48" />
      </Loading>
    );
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} what="the extras" />;
  return <Loaded settings={query.data} />;
}

function Loaded({ settings: { version, planExtras } }: { settings: Settings }) {
  const save = useSaveSettings(version);
  const [open, setOpen] = useState<Extra | "new" | null>(null);
  const remove = (extra: Extra) => save({ planExtras: planExtras.filter(({ id }) => id !== extra.id) }).then(() => toast.success(`${extra.name} removed`), (error: unknown) => toast.error(getErrorMessage(error)));
  return (
    <section className="min-w-0">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <h2>Extras</h2>
          <p className="text-sm text-muted">Schools can add these on Plan a school trip. Requests that are already here keep what they asked for.</p>
        </div>
        <Button icon={<Plus />} onClick={() => setOpen("new")}>
          Add extra
        </Button>
      </div>
      <Card>
        {planExtras.length ? (
          <ul aria-label="Extras" className="divide-y divide-line">
            {planExtras.map((extra) => (
              <li key={extra.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                <span className="min-w-0 flex-1 break-words">{extra.name}</span>
                <span className="shrink-0 tabular-nums">{formatEgp(extra.price)}</span>
                <Menu
                  trigger={
                    <IconButton label={`Actions for ${extra.name}`}>
                      <MoreHorizontal />
                    </IconButton>
                  }
                >
                  <MenuItem onSelect={() => setOpen(extra)}>Edit extra</MenuItem>
                  <MenuItem danger onSelect={() => void remove(extra)}>
                    Remove
                  </MenuItem>
                </Menu>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No extras" description="Schools can add nothing until you add one." />
        )}
      </Card>
      {open ? (
        <ExtraDialog
          extra={open === "new" ? null : open}
          taken={planExtras.filter((item) => item !== open).map((item) => item.name.toLowerCase())}
          onClose={() => setOpen(null)}
          onSave={(next) => save({ planExtras: open === "new" ? [...planExtras, next] : planExtras.map((item) => (item.id === next.id ? next : item)) })}
        />
      ) : null}
    </section>
  );
}

function ExtraDialog({ extra, taken, onClose, onSave }: { extra: Extra | null; taken: string[]; onClose: () => void; onSave: (extra: Extra) => Promise<unknown> }) {
  const [name, setName] = useState(extra?.name ?? "");
  const [price, setPrice] = useState<number | null>(extra?.price ?? null);
  const [errors, setErrors] = useState<{ name?: string; price?: string; form?: string }>({});
  const [pending, setPending] = useState(false);
  const save = async () => {
    const clean = name.trim();
    const found = { name: !clean ? "Write a name" : taken.includes(clean.toLowerCase()) ? "This extra is already there" : undefined, price: price ? undefined : "Enter a price" };
    setErrors(found);
    if (found.name || !price) return;
    setPending(true);
    try {
      await onSave({ id: extra?.id ?? crypto.randomUUID(), name: clean, price });
      onClose();
    } catch (error) {
      setErrors({ form: getErrorMessage(error) });
      setPending(false);
    }
  };
  return (
    <Dialog
      open
      keepOpen
      size="sm"
      onOpenChange={onClose}
      title={extra ? "Edit extra" : "Add extra"}
      footer={
        <>
          <Button disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="strong" loading={pending} onClick={() => void save()}>
            {extra ? "Save extra" : "Add extra"}
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Input label="Name" autoFocus autoComplete="off" maxLength={80} value={name} error={errors.name} onChange={(event) => setName(event.target.value)} />
        <MoneyInput label="Price for one student" value={price} error={errors.price} onValueChange={setPrice} />
        {errors.form ? (
          <p role="alert" className="text-sm text-danger">
            {errors.form}
          </p>
        ) : null}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
