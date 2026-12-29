"use client";

import { useState } from "react";
import { fromCairoInput, toCairoInput, type IsoDate, type IsoDateTime } from "@/lib/dates";
import { formatAmount, parseEgp, type Piastres } from "@/lib/money";
import type { FieldProps } from "./Field";
import { Input } from "./Input";

interface ValueProps<T> extends FieldProps {
  value: T | null;
  /** null when the box is empty or does not hold a valid value. */
  onValueChange: (value: T | null) => void;
  disabled?: boolean;
  autoFocus?: boolean;
  name?: string;
  onBlur?: () => void;
}

/**
 * Keeps the text a person is typing, and shows the tidy form when they leave the box.
 * Not type="number": scrolling over that changes its value.
 */
function TextValueInput<T>({
  value,
  onValueChange,
  parse,
  format,
  invalidMessage,
  error,
  onBlur,
  ...props
}: ValueProps<T> & {
  parse: (text: string) => T | null;
  format: (value: T) => string;
  invalidMessage: string;
  prefix?: string;
  suffix?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  return (
    <Input
      {...props}
      inputMode="decimal"
      autoComplete="off"
      error={error ?? (invalid ? invalidMessage : undefined)}
      value={draft ?? (value === null ? "" : format(value))}
      onChange={(event) => {
        setDraft(event.target.value);
        setInvalid(false);
        onValueChange(parse(event.target.value));
      }}
      onBlur={() => {
        const bad = draft !== null && draft.trim() !== "" && parse(draft) === null;
        setInvalid(bad);
        if (!bad) setDraft(null);
        onBlur?.();
      }}
    />
  );
}

/** Shows pounds, gives piastres. */
export function MoneyInput(props: ValueProps<Piastres>) {
  return (
    <TextValueInput {...props} prefix="EGP" parse={parseEgp} format={formatAmount} invalidMessage="Enter an amount, such as 14,500 or 669.50" />
  );
}

const parsePercent = (text: string) => {
  const value = Number(text);
  return /^\d{1,3}(\.\d{1,2})?$/.test(text.trim()) && value <= 100 ? value : null;
};

/** "+12", "12" and "-6". A real minus sign works too. */
const parseSigned = (text: string) => {
  const match = /^([+\-−]?)(\d.*)$/.exec(text.trim());
  const value = match ? parsePercent(match[2]) : null;
  return value === null ? null : match![1] && match![1] !== "+" ? -value : value;
};
export const formatSignedPercent = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0");

/** `signed` is for a change that can go up or down. */
export function PercentInput({ signed, ...props }: ValueProps<number> & { signed?: boolean }) {
  if (signed) return <TextValueInput {...props} suffix="%" parse={parseSigned} format={formatSignedPercent} invalidMessage="Enter a number from −100 to 100" />;
  return <TextValueInput {...props} suffix="%" parse={parsePercent} format={String} invalidMessage="Enter a number from 0 to 100" />;
}

const parseCount = (text: string) => (/^\d{1,6}$/.test(text.trim()) ? Number(text) : null);

export function NumberInput(props: ValueProps<number> & { suffix?: string }) {
  return <TextValueInput {...props} parse={parseCount} format={String} invalidMessage="Enter a whole number" />;
}

/** The phone's own date picker. The value is a calendar date and is never moved between time zones. */
export function DateInput({ value, onValueChange, min, max, ...props }: ValueProps<IsoDate> & { min?: IsoDate; max?: IsoDate }) {
  return <Input {...props} type="date" min={min} max={max} value={value ?? ""} onChange={(event) => onValueChange(event.target.value || null)} />;
}

/** Date and time on the Cairo clock, whatever the time zone of the computer. */
export function DateTimeInput({ value, onValueChange, hint = "Cairo time", ...props }: ValueProps<IsoDateTime>) {
  return (
    <Input
      {...props}
      hint={hint}
      type="datetime-local"
      value={value ? toCairoInput(value) : ""}
      onChange={(event) => onValueChange(event.target.value ? fromCairoInput(event.target.value) : null)}
    />
  );
}
