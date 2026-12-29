"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { SaveError } from "@/components/SaveError";
import { Button, Switch, toast } from "@/components/ui";
import { getErrorMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useSettingRows } from "./SettingsPage";

function Line({ label, value, detail, muted, action }: { label: ReactNode; value: ReactNode; detail?: ReactNode; muted?: boolean; action?: ReactNode }) {
  return (
    <div className="flex min-h-14 items-center gap-3 px-4 py-3">
      <div className="grid min-w-0 flex-1 gap-x-4 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
        <div className="text-muted">{label}</div>
        <div className="min-w-0 break-words whitespace-pre-line">
          <div className={cn(muted && "text-muted")}>{value}</div>
          {detail ? <div className="text-sm text-muted">{detail}</div> : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/** Label, value and Edit. `children` is the form that replaces the line while the row is open. */
export function SettingRow({ label, title = label, value, empty = "Not set", detail, editLabel = "Edit", action, children }: { label: string; /** The heading of the open row, when it says more than the label. */ title?: string; value?: ReactNode; empty?: string; detail?: ReactNode; editLabel?: string; /** Instead of Edit. */ action?: ReactNode; children?: ReactNode }) {
  const id = useId();
  const { open, setOpen, readOnly } = useSettingRows();
  const isOpen = open === id && !readOnly;
  const edit = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    // Closing the form gives the keyboard back to the button that opened it.
    if (wasOpen.current && !isOpen && (document.activeElement === document.body || !document.activeElement)) edit.current?.focus();
    wasOpen.current = isOpen;
  }, [isOpen]);

  if (isOpen)
    return (
      <div className="border-l-3 border-l-primary bg-panel px-4 py-4">
        <h3 className="mb-3 font-medium">{title}</h3>
        {children}
      </div>
    );
  const isEmpty = value === undefined || value === null || value === "";
  return (
    <Line
      label={label}
      value={isEmpty ? empty : value}
      muted={isEmpty}
      detail={detail}
      action={
        action ??
        (children && !readOnly ? (
          <Button ref={edit} variant="ghost" size="sm" onClick={() => setOpen(id)}>
            {editLabel}
            <span className="sr-only"> {label}</span>
          </Button>
        ) : null)
      }
    />
  );
}

type Errors<T> = Partial<Record<keyof T | "form", string | undefined>>;

/** The open part of a row: fields, a note, Cancel and a dark Save. */
export function SettingForm<T extends object>({ initial, check, note, canSave = true, onSave, onReload, children }: { initial: T; /** Every problem by field. "form" is for one that belongs to no field. */ check?: (draft: T) => Errors<T>; note?: ReactNode | ((draft: T) => ReactNode); canSave?: boolean; onSave: (draft: T) => Promise<unknown>; onReload?: () => void; children: (form: { draft: T; set: (patch: Partial<T>) => void; errors: Errors<T> }) => ReactNode }) {
  const { setOpen, close, setDirty } = useSettingRows();
  const [draft, setDraft] = useState(initial);
  const [checked, setChecked] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const form = useRef<HTMLFormElement>(null);
  const [start] = useState(() => JSON.stringify(initial));
  const isChanged = JSON.stringify(draft) !== start;
  const errors = check?.(draft) ?? {};
  const shown: Errors<T> = checked ? errors : {};

  useEffect(() => setDirty(isChanged), [isChanged, setDirty]);
  useEffect(() => form.current?.querySelector<HTMLElement>("input, textarea, select, [role=radio]")?.focus(), []);

  const save = async () => {
    setChecked(true);
    if (Object.values(errors).some(Boolean)) return;
    if (!isChanged) return close();
    setPending(true);
    setError(null);
    try {
      await onSave(draft);
      close();
    } catch (reason) {
      setError(reason);
      setPending(false);
    }
  };

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void save();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented || pending) return;
        event.preventDefault();
        setOpen(null);
      }}
    >
      {children({ draft, set: (patch) => setDraft((now) => ({ ...now, ...patch })), errors: shown })}
      {shown.form ? (
        <p role="alert" className="text-sm text-danger">
          {shown.form}
        </p>
      ) : null}
      <SaveError
        error={error}
        onReload={
          onReload &&
          (() => {
            close();
            onReload();
          })
        }
      />
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-52 text-sm text-muted">{typeof note === "function" ? note(draft) : note}</div>
        <div className="flex gap-2">
          <Button variant="ghost" disabled={pending} onClick={() => setOpen(null)}>
            Cancel
          </Button>
          <Button type="submit" variant="strong" loading={pending} disabled={!canSave}>
            Save
          </Button>
        </div>
      </div>
    </form>
  );
}

/** A row that is only on or off. It saves at once, and moves only when the server agrees. */
export function SettingSwitch({ label, checked, value, detail, disabled, onChange }: { label: string; checked: boolean; value?: ReactNode; detail?: ReactNode; disabled?: boolean; onChange: (on: boolean) => Promise<unknown> }) {
  const { readOnly } = useSettingRows();
  const [pending, setPending] = useState(false);
  const change = async (on: boolean) => {
    setPending(true);
    try {
      await onChange(on);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setPending(false);
    }
  };
  return <Line label={label} value={value ?? (checked ? "On" : "Off")} detail={detail} action={<Switch label={label} checked={checked} pending={pending} disabled={disabled || readOnly} onCheckedChange={change} />} />;
}
