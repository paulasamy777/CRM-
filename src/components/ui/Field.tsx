"use client";

import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface FieldProps {
  label: string;
  /** Hidden from view, still read by screen readers. Every input has a label (UX-13). */
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: string;
  className?: string;
}

export interface ControlProps {
  id: string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
}

export const controlClasses =
  "block h-11 w-full min-w-0 rounded-control border border-input-line bg-canvas px-3 text-base text-text placeholder:text-muted transition-colors duration-150 hover:border-control-line disabled:cursor-not-allowed disabled:bg-subtle disabled:text-muted aria-invalid:border-danger";

/** Label, control, then the error or the hint, all linked for screen readers. */
export function Field({
  label,
  hideLabel,
  hint,
  error,
  className,
  id: givenId,
  children,
}: FieldProps & { id?: string; children: (control: ControlProps) => ReactNode }) {
  const autoId = useId();
  const id = givenId ?? autoId;
  const noteId = error || hint ? `${id}-note` : undefined;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className={cn("text-sm font-medium", hideLabel && "sr-only")}>
        {label}
      </label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": noteId })}
      {error ? (
        <p id={noteId} className="text-sm wrap-anywhere text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={noteId} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
