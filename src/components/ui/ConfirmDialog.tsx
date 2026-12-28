"use client";

import { AlertDialog } from "radix-ui";
import type { ReactNode } from "react";
import { Button } from "./Button";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  /** Says what happens, for example "Refund EGP 7,250". Never "OK". */
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  pending?: boolean;
  error?: string;
  onConfirm: () => void;
  children?: ReactNode;
}

/** For actions that cost money or cannot be undone. It stays open until the server answers. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  danger = false,
  pending = false,
  error,
  onConfirm,
  children,
}: ConfirmDialogProps) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 animate-[fade-in_150ms_ease-out] bg-overlay" />
        <AlertDialog.Content className="fixed inset-x-4 bottom-4 z-50 flex max-h-[calc(100dvh-2rem)] animate-[pop-in_150ms_ease-out] flex-col gap-4 overflow-y-auto rounded-dialog border border-line bg-canvas p-5 shadow-float focus:outline-none sm:inset-auto sm:top-[20dvh] sm:left-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2">
          <div>
            <AlertDialog.Title className="text-[19px]">{title}</AlertDialog.Title>
            <AlertDialog.Description asChild>
              <div className="mt-1.5 text-muted">{description}</div>
            </AlertDialog.Description>
          </div>
          {children}
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel asChild>
              <Button disabled={pending}>{cancelLabel}</Button>
            </AlertDialog.Cancel>
            <Button variant={danger ? "danger" : "strong"} loading={pending} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
