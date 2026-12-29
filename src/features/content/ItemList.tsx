"use client";

import { Plus } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { SortableList } from "@/components/SortableList";
import { SaveError } from "@/components/SaveError";
import { Button, Card, Dialog, toast } from "@/components/ui";
import { getErrorMessage } from "@/lib/api";

type Errors<T> = Partial<Record<keyof T, string>>;

interface ItemListProps<T extends { id: string }> {
  title: string;
  description: ReactNode;
  /** One of them, in lower case: "film". */
  noun: string;
  items: T[];
  blank: Omit<T, "id">;
  labelOf: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  renderFields: (form: { draft: T; set: (patch: Partial<T>) => void; errors: Errors<T> }) => ReactNode;
  check: (draft: T) => Errors<T>;
  onSave: (items: T[]) => Promise<unknown>;
}

/** A list on the website: add, edit, reorder and remove. Every change is saved at once. */
export function ItemList<T extends { id: string }>({ title, description, noun, items, blank, labelOf, renderItem, renderFields, check, onSave }: ItemListProps<T>) {
  const [open, setOpen] = useState<T | null>(null);
  /** Shown while an order is being saved, and dropped when the server refuses it. */
  const [moved, setMoved] = useState<T[] | null>(null);
  const isNew = open !== null && !items.some((item) => item.id === open.id);
  const reorder = async (next: T[]) => {
    setMoved(next);
    try {
      await onSave(next);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setMoved(null);
    }
  };
  return (
    <section className="min-w-0">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-56">
          <h2>{title}</h2>
          <p className="text-sm text-muted">{description}</p>
        </div>
        {/* The server only sees the whole list, so the id only has to be new in it. */}
        <Button icon={<Plus />} onClick={() => setOpen({ ...blank, id: `new-${crypto.randomUUID()}` } as T)}>
          Add {noun}
        </Button>
      </div>
      <Card>
        {items.length ? (
          <SortableList
            items={moved ?? items}
            labelOf={labelOf}
            disabled={moved !== null}
            onReorder={(next) => void reorder(next)}
            className="divide-y divide-line"
            renderItem={(item, handle) => (
              <div className="flex min-h-16 items-center gap-3 px-3 py-3 sm:px-4">
                {handle}
                <div className="min-w-0 flex-1">{renderItem(item)}</div>
                <Button size="sm" variant="ghost" onClick={() => setOpen(item)}>
                  Edit<span className="sr-only"> {labelOf(item)}</span>
                </Button>
              </div>
            )}
          />
        ) : (
          <p className="p-5 text-muted">Nothing here yet, so the site leaves this part out.</p>
        )}
      </Card>
      {open ? (
        <ItemDialog
          key={open.id}
          title={isNew ? `Add ${noun}` : `Edit ${noun}`}
          item={open}
          noun={noun}
          check={check}
          renderFields={renderFields}
          onClose={() => setOpen(null)}
          onSave={(item) => onSave(isNew ? [...items, item] : items.map((old) => (old.id === item.id ? item : old)))}
          onRemove={isNew ? undefined : () => onSave(items.filter((item) => item.id !== open.id))}
        />
      ) : null}
    </section>
  );
}

function ItemDialog<T extends { id: string }>({ title, item, noun, check, renderFields, onClose, onSave, onRemove }: Pick<ItemListProps<T>, "noun" | "check" | "renderFields"> & { title: string; item: T; onClose: () => void; onSave: (item: T) => Promise<unknown>; onRemove?: () => Promise<unknown> }) {
  const [draft, setDraft] = useState(item);
  const [checked, setChecked] = useState(false);
  const [pending, setPending] = useState<"save" | "remove" | null>(null);
  const [error, setError] = useState<unknown>(null);
  const formId = useId();
  const errors = check(draft);
  const run = async (kind: "save" | "remove", work: () => Promise<unknown>) => {
    setPending(kind);
    setError(null);
    try {
      await work();
      toast.success(kind === "save" ? "Saved" : "Removed");
      onClose();
    } catch (reason) {
      setError(reason);
      setPending(null);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title={title}
      footer={
        <>
          {onRemove ? (
            <Button variant="ghost" className="text-danger sm:mr-auto" loading={pending === "remove"} disabled={pending !== null} onClick={() => void run("remove", onRemove)}>
              Remove {noun}
            </Button>
          ) : null}
          <Button disabled={pending !== null} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="strong" loading={pending === "save"} disabled={pending !== null}>
            Save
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
          if (!Object.values(errors).some(Boolean)) void run("save", () => onSave(draft));
        }}
      >
        {renderFields({ draft, set: (patch) => setDraft((now) => ({ ...now, ...patch })), errors: checked ? errors : {} })}
        <SaveError error={error} />
      </form>
    </Dialog>
  );
}
