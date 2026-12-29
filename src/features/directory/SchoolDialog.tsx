"use client";

import { useId, useState } from "react";
import { SaveError } from "@/components/SaveError";
import { Button, Dialog, Input } from "@/components/ui";
import type { Coordinator } from "@/lib/api/schemas/directory";
import { parseEgyptianMobile, formatPhone } from "@/lib/phone";

const CODE = /^[A-Z0-9-]{4,20}$/;
const EMAIL = /^\S+@\S+\.\S+$/;

export function SchoolDialog({ title, confirmLabel, values: initial = { name: "", code: "" }, pending, error, onClose, onSave }: { title: string; confirmLabel: string; values?: { name: string; code: string }; pending: boolean; error: unknown; onClose: () => void; onSave: (values: { name: string; code: string }) => void }) {
  const [values, setValues] = useState(initial);
  const [checked, setChecked] = useState(false);
  const formId = useId();
  const errors = { name: values.name.trim() ? undefined : "Write the name of the school", code: CODE.test(values.code) ? undefined : "Use 4 to 20 letters, numbers or dashes" };
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title={title}
      footer={
        <>
          <Button disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="strong" loading={pending}>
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
          setChecked(true);
          if (!errors.name && !errors.code) onSave({ name: values.name.trim(), code: values.code });
        }}
      >
        <Input label="School name" value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} error={checked ? errors.name : undefined} />
        <Input label="School code" autoComplete="off" autoCapitalize="characters" hint="Families type it to open a trip that is only for their school." value={values.code} onChange={(event) => setValues({ ...values, code: event.target.value.toUpperCase().replace(/\s/g, "") })} error={checked ? errors.code : undefined} />
        <SaveError error={error} />
      </form>
    </Dialog>
  );
}

export function CoordinatorDialog({ coordinator, pending, error, onClose, onSave, onRemove }: { coordinator: Coordinator | null; pending: boolean; error: unknown; onClose: () => void; onSave: (values: Coordinator) => void; onRemove?: () => void }) {
  const [values, setValues] = useState(coordinator ? { ...coordinator, phone: formatPhone(coordinator.phone) } : { name: "", email: "", phone: "" });
  const [checked, setChecked] = useState(false);
  const formId = useId();
  const phone = parseEgyptianMobile(values.phone);
  const errors = {
    name: values.name.trim() ? undefined : "Write the name",
    email: EMAIL.test(values.email.trim()) ? undefined : "Write an email, such as name@school.com",
    phone: phone ? undefined : "Enter an Egyptian mobile number, such as 0100 123 4567",
  };
  const show: Partial<typeof errors> = checked ? errors : {};
  const field = (name: keyof Coordinator) => ({ value: values[name], error: show[name], onChange: (event: { target: { value: string } }) => setValues({ ...values, [name]: event.target.value }) });
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title={coordinator ? "Edit coordinator" : "Add coordinator"}
      footer={
        <>
          {onRemove ? (
            <Button variant="ghost" className="text-danger sm:mr-auto" disabled={pending} onClick={onRemove}>
              Remove
            </Button>
          ) : null}
          <Button disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="strong" loading={pending}>
            Save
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
          setChecked(true);
          if (!Object.values(errors).some(Boolean)) onSave({ name: values.name.trim(), email: values.email.trim(), phone: phone! });
        }}
      >
        <Input label="Name" {...field("name")} />
        <Input label="Email" type="email" {...field("email")} />
        <Input label="Mobile" type="tel" {...field("phone")} />
        <SaveError error={error} />
      </form>
    </Dialog>
  );
}
