"use client";

import { useId, useState, type ReactNode } from "react";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { Textarea } from "./Input";

/** A change that needs a written reason. The reason goes into the history (RBAC-06). */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  suggestions,
  hint,
  confirmLabel,
  danger,
  disabled,
  pending,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  /** Other fields, above the reason. */
  children?: ReactNode;
  /** Common reasons that fill the box with one tap. */
  suggestions?: readonly string[];
  hint?: string;
  confirmLabel: string;
  danger?: boolean;
  disabled?: boolean;
  pending: boolean;
  error?: string;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [isMissing, setMissing] = useState(false);
  const formId = useId();
  const change = (next: boolean) => {
    if (pending) return;
    if (!next) {
      setReason("");
      setMissing(false);
    }
    onOpenChange(next);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={change}
      title={title}
      description={description}
      footer={
        <>
          <Button onClick={() => change(false)} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant={danger ? "danger" : "strong"} loading={pending} disabled={disabled}>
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
          // React sends events through the tree, so a form around this dialog would hear it too.
          event.stopPropagation();
          setMissing(!reason.trim());
          if (reason.trim()) onConfirm(reason.trim());
        }}
      >
        {children}
        <div>
          {suggestions ? (
            <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Common reasons">
              {suggestions.map((text) => (
                <Button key={text} size="sm" className="h-auto min-h-9 max-w-full py-1.5 text-left font-normal whitespace-normal" onClick={() => setReason(text)}>
                  {text}
                </Button>
              ))}
            </div>
          ) : null}
          <Textarea
            label="Reason"
            rows={3}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setMissing(false);
            }}
            hint={hint ?? "Saved in the history with your name."}
            error={isMissing ? "Write a reason" : undefined}
          />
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
