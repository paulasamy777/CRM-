"use client";

import { Check, Minus } from "lucide-react";
import { Checkbox as CheckboxPrimitive, RadioGroup as RadioPrimitive, Switch as SwitchPrimitive } from "radix-ui";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Spinner } from "./Spinner";

type Checked = boolean | "indeterminate";

interface CheckboxProps {
  checked: Checked;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  /** Use in tables, where the row already names the item. */
  hideLabel?: boolean;
  description?: ReactNode;
  disabled?: boolean;
  className?: string;
}

export function Checkbox({ checked, onCheckedChange, label, hideLabel, description, disabled, className }: CheckboxProps) {
  const id = useId();
  return (
    <div className={cn("flex min-w-0 items-start gap-3", className)}>
      <CheckboxPrimitive.Root
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        aria-label={hideLabel ? label : undefined}
        aria-describedby={description ? `${id}-note` : undefined}
        // The ::after area keeps the target at 44px on touch screens.
        className="relative flex size-5 shrink-0 items-center justify-center rounded-md border-2 border-control-line bg-canvas transition-colors duration-150 after:absolute after:-inset-3 after:hidden disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-strong data-[state=checked]:bg-strong data-[state=indeterminate]:border-strong data-[state=indeterminate]:bg-strong pointer-coarse:after:block"
      >
        <CheckboxPrimitive.Indicator className="text-on-strong">
          {checked === "indeterminate" ? <Minus className="size-3.5" strokeWidth={3} /> : <Check className="size-3.5" strokeWidth={3} />}
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      {hideLabel ? null : (
        <div className="-mt-px min-w-0">
          <label htmlFor={id} className={cn("cursor-pointer", disabled && "cursor-not-allowed text-muted")}>
            {label}
          </label>
          {description ? (
            <p id={`${id}-note`} className="text-sm text-muted">
              {description}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  /** While the server decides, the switch keeps its place and shows progress. */
  pending?: boolean;
  disabled?: boolean;
  describedBy?: string;
}

export function Switch({ checked, onCheckedChange, label, pending = false, disabled, describedBy }: SwitchProps) {
  return (
    <SwitchPrimitive.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled || pending}
      aria-label={label}
      aria-busy={pending || undefined}
      aria-describedby={describedBy}
      className="relative inline-flex h-6 w-10 shrink-0 items-center rounded-full bg-control-line p-0.5 transition-colors duration-150 after:absolute after:-inset-2.5 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-strong"
    >
      <SwitchPrimitive.Thumb className="flex size-5 items-center justify-center rounded-full bg-canvas text-text transition-transform duration-150 data-[state=checked]:translate-x-4">
        {pending ? <Spinner className="size-3" /> : null}
      </SwitchPrimitive.Thumb>
    </SwitchPrimitive.Root>
  );
}

export interface RadioCardOption<T extends string> {
  value: T;
  label: string;
  description?: string;
  disabled?: boolean;
}

export function RadioCards<T extends string>({
  label,
  hideLabel,
  value,
  onValueChange,
  options,
  columns = 1,
}: {
  label: string;
  hideLabel?: boolean;
  value: T | null;
  onValueChange: (value: T) => void;
  options: readonly RadioCardOption<T>[];
  columns?: 1 | 2 | 3;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span id={id} className={cn("text-sm font-medium", hideLabel && "sr-only")}>
        {label}
      </span>
      <RadioPrimitive.Root
        aria-labelledby={id}
        value={value ?? ""}
        onValueChange={(next) => onValueChange(next as T)}
        className={cn("grid gap-2", columns === 2 && "sm:grid-cols-2", columns === 3 && "sm:grid-cols-3")}
      >
        {options.map((option) => (
          <RadioPrimitive.Item
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            className="flex min-h-11 items-start gap-3 rounded-control border border-input-line bg-canvas px-3 py-2.5 text-left transition-colors duration-150 enabled:hover:border-control-line disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-strong data-[state=checked]:bg-subtle"
          >
            <span aria-hidden="true" className="mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full border-2 border-control-line">
              <RadioPrimitive.Indicator className="size-2 rounded-full bg-strong" />
            </span>
            <span className="min-w-0">
              <span className="block">{option.label}</span>
              {option.description ? <span className="block text-sm text-muted">{option.description}</span> : null}
            </span>
          </RadioPrimitive.Item>
        ))}
      </RadioPrimitive.Root>
    </div>
  );
}
