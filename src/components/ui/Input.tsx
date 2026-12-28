"use client";

import { ChevronDown } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { controlClasses, Field, type FieldProps } from "./Field";

type InputProps = Omit<ComponentProps<"input">, "size" | "className" | "prefix"> &
  FieldProps & {
    /** Short text inside the box, for example "EGP" or "%". */
    prefix?: ReactNode;
    suffix?: ReactNode;
    inputClassName?: string;
  };

export function Input({ label, hideLabel, hint, error, className, id, prefix, suffix, inputClassName, ...props }: InputProps) {
  return (
    <Field {...{ label, hideLabel, hint, error, className, id }}>
      {(control) => (
        <div className="relative">
          {prefix ? (
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted [&_svg]:size-4">
              {prefix}
            </span>
          ) : null}
          <input
            {...control}
            {...props}
            className={cn(controlClasses, prefix && (typeof prefix === "string" ? "pl-13" : "pl-9"), suffix && "pr-14", inputClassName)}
          />
          {suffix ? (
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">
              {suffix}
            </span>
          ) : null}
        </div>
      )}
    </Field>
  );
}

export function Textarea({
  label,
  hideLabel,
  hint,
  error,
  className,
  id,
  rows = 4,
  ...props
}: Omit<ComponentProps<"textarea">, "className"> & FieldProps) {
  return (
    <Field {...{ label, hideLabel, hint, error, className, id }}>
      {(control) => <textarea {...control} rows={rows} {...props} className={cn(controlClasses, "h-auto py-2.5")} />}
    </Field>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/** The native select: it opens the phone's own picker and works with every assistive tool. */
export function Select({
  label,
  hideLabel,
  hint,
  error,
  className,
  id,
  options,
  placeholder,
  selectClassName,
  ...props
}: Omit<ComponentProps<"select">, "className"> &
  FieldProps & { options: readonly SelectOption[]; placeholder?: string; selectClassName?: string }) {
  return (
    <Field {...{ label, hideLabel, hint, error, className, id }}>
      {(control) => (
        <div className="relative">
          <select {...control} {...props} className={cn(controlClasses, "appearance-none truncate pr-9", selectClassName)}>
            {placeholder ? <option value="">{placeholder}</option> : null}
            {options.map((option) => (
              <option key={option.value} value={option.value} disabled={option.disabled}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" />
        </div>
      )}
    </Field>
  );
}
