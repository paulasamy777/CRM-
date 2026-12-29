"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { UnsavedGuard } from "@/components/UnsavedGuard";
import { Card } from "@/components/ui";
import { leave } from "@/lib/leave";

interface Rows {
  open: string | null;
  /** Asks first when the open row has changes that are not saved. */
  setOpen: (id: string | null) => void;
  /** After a save, when there is nothing left to lose. */
  close: () => void;
  setDirty: (dirty: boolean) => void;
  readOnly: boolean;
}

const RowsContext = createContext<Rows>({ open: null, setOpen: () => {}, close: () => {}, setDirty: () => {}, readOnly: true });
export const useSettingRows = () => useContext(RowsContext);

/** Holds a page of setting rows. Only one row is open at a time (design 9.5). */
export function SettingsPage({ readOnly = false, children }: { readOnly?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const value = useMemo<Rows>(
    () => ({
      open,
      readOnly,
      setDirty,
      setOpen: (id) =>
        leave(() => {
          setDirty(false);
          setOpen(id);
        }),
      close: () => {
        setDirty(false);
        setOpen(null);
      },
    }),
    [open, readOnly],
  );
  return (
    <RowsContext value={value}>
      <UnsavedGuard when={dirty} />
      <div className="flex min-w-0 flex-col gap-8">{children}</div>
    </RowsContext>
  );
}

export function SettingGroup({ title, description, actions, children }: { title: string; description?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <h2>{title}</h2>
          {description ? <p className="text-sm text-muted">{description}</p> : null}
        </div>
        {actions}
      </div>
      <Card className="divide-y divide-line overflow-hidden">{children}</Card>
    </section>
  );
}
