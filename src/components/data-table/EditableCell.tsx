"use client";

import { useMutation } from "@tanstack/react-query";
import { Check, Pencil, X } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { IconButton, toast } from "@/components/ui";
import { getErrorMessage } from "@/lib/api";
import { formatAmount, parseEgp } from "@/lib/money";

export type CellEdit<T> = { label: (row: T) => string; canEdit?: (row: T) => boolean } & (
  | { kind: "text"; value: (row: T) => string; save: (row: T, value: string) => Promise<unknown> }
  | { kind: "money"; value: (row: T) => number; save: (row: T, value: number) => Promise<unknown> }
);

/** Click or Enter to edit, Enter to save, Esc to cancel (design 8.3). The value changes once the server agrees. */
export function EditableCell<T>({ row, edit, children }: { row: T; edit: CellEdit<T>; children: ReactNode }) {
  const [draft, setDraft] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const label = edit.label(row);
  const start = edit.kind === "money" ? formatAmount(edit.value(row)) : edit.value(row);
  const close = () => {
    setDraft(null);
    // Focus goes back to where it was, once the button is on the page again.
    requestAnimationFrame(() => button.current?.focus());
  };
  const save = useMutation({
    mutationFn: async (text: string) => {
      if (edit.kind === "text") return edit.save(row, text.trim());
      return edit.save(row, parseEgp(text)!);
    },
    onSuccess: close,
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  if (draft === null) {
    return (
      <button
        ref={button}
        type="button"
        onClick={() => setDraft(start)}
        className="group/edit -mx-2 flex min-h-9 max-w-full items-center gap-1.5 rounded-lg px-2 text-left hover:bg-subtle"
      >
        <span className="truncate">{children}</span>
        <Pencil aria-hidden="true" className="size-3.5 shrink-0 text-muted opacity-0 group-hover/edit:opacity-100 group-focus-visible/edit:opacity-100 pointer-coarse:opacity-100" />
        <span className="sr-only">Edit {label}</span>
      </button>
    );
  }
  const invalid = edit.kind === "money" && parseEgp(draft) === null;
  const submit = () => {
    if (invalid || save.isPending) return;
    if (draft.trim() === start) close();
    else save.mutate(draft);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter") submit();
    if (event.key === "Escape") close();
  };
  return (
    <span className="-mx-2 flex items-center gap-0.5">
      <input
        autoFocus
        aria-label={label}
        aria-invalid={invalid || undefined}
        inputMode={edit.kind === "money" ? "decimal" : undefined}
        value={draft}
        disabled={save.isPending}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => draft === start && setDraft(null)}
        className="h-9 w-full min-w-0 rounded-lg border border-input-line bg-canvas px-2 text-base aria-invalid:border-danger"
      />
      <IconButton label="Save" size="sm" className="size-8" loading={save.isPending} disabled={invalid} onClick={submit}>
        {save.isPending ? null : <Check />}
      </IconButton>
      <IconButton label="Cancel" size="sm" className="size-8" disabled={save.isPending} onClick={close}>
        <X />
      </IconButton>
    </span>
  );
}
