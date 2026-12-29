"use client";

import { useState } from "react";
import { Input, ReasonDialog, Select, Textarea, type SelectOption } from "@/components/ui";

export interface FieldSpec {
  name: string;
  label: string;
  type?: "text" | "tel" | "email" | "date" | "textarea";
  options?: SelectOption[];
  /** Returns what is wrong, or undefined. */
  check?: (value: string) => string | undefined;
}

export const required = (message: string) => (value: string) => (value.trim() ? undefined : message);

/** A few facts edited together, with the reason that goes into the history. */
export function FieldsDialog({ title, fields, values: initial, pending, error, onClose, onSave }: { title: string; fields: readonly FieldSpec[]; values: Record<string, string>; pending: boolean; error?: string; onClose: () => void; onSave: (values: Record<string, string>, reason: string) => void }) {
  const [values, setValues] = useState(initial);
  const [checked, setChecked] = useState(false);
  const problems = Object.fromEntries(fields.map(({ name, check }) => [name, check?.(values[name])]));
  const isChanged = fields.some(({ name }) => values[name].trim() !== initial[name]);
  return (
    <ReasonDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      confirmLabel="Save"
      disabled={!isChanged}
      pending={pending}
      error={error}
      onConfirm={(reason) => {
        setChecked(true);
        if (Object.values(problems).some(Boolean)) return;
        onSave(Object.fromEntries(fields.map(({ name }) => [name, values[name].trim()])), reason);
      }}
    >
      {fields.map(({ name, label, type = "text", options }) => {
        const props = {
          label,
          value: values[name],
          error: checked ? problems[name] : undefined,
          onChange: (event: { target: { value: string } }) => setValues({ ...values, [name]: event.target.value }),
        };
        if (options) return <Select key={name} {...props} options={options} />;
        if (type === "textarea") return <Textarea key={name} {...props} rows={3} />;
        return <Input key={name} {...props} type={type} />;
      })}
    </ReasonDialog>
  );
}
