"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useId } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { SaveError } from "@/components/SaveError";
import { Button, Dialog, Input, MoneyInput, NumberInput, Select, Textarea } from "@/components/ui";
import { api } from "@/lib/api";
import type { RequestOptions } from "@/lib/api/schemas/request";
import { useSession } from "@/lib/auth/SessionProvider";
import { cairoDate } from "@/lib/dates";
import { parseEgyptianMobile } from "@/lib/phone";
import { SOURCES } from "@/lib/requestText";

const count = (message: string) => z.number({ error: message }).int().min(1, message);

const schema = z
  .object({
    schoolName: z.string().trim().min(1, "Write the school's name"),
    contactName: z.string().trim().min(1, "Write who to talk to"),
    role: z.string().trim(),
    phone: z.string().trim(),
    email: z.union([z.literal(""), z.email("This email does not look right")]),
    source: z.enum(["phone", "whatsapp", "email", "referral"]),
    destination: z.string().trim().min(1, "Write where they want to go"),
    month: z.string().regex(/^\d{4}-\d{2}$/, "Pick a month"),
    days: count("Enter the days"),
    students: count("Enter how many students"),
    teachers: z.number().int().nullable(),
    grades: z.string().trim(),
    min: z.number().int().nullable(),
    max: z.number().int().nullable(),
    notes: z.string().trim(),
    ownerId: z.string(),
  })
  .superRefine((values, context) => {
    const issue = (path: string, message: string) => context.addIssue({ code: "custom", path: [path], message });
    if (values.phone && !parseEgyptianMobile(values.phone)) issue("phone", "Enter an Egyptian mobile number, such as 0100 123 4567");
    if (!values.phone && !values.email) issue("phone", "Add a phone or an email");
    if (values.month < cairoDate().slice(0, 7)) issue("month", "This month has passed");
    if (values.min !== null && values.max !== null && values.max < values.min) issue("max", "This is less than the first amount");
  });
type Values = z.input<typeof schema>;

/** For schools that called, wrote or came by (DSH-30). */
export function LeadDialog({ options, onClose, onCreated }: { options: RequestOptions | undefined; onClose: () => void; onCreated: (id: string) => void }) {
  const { user } = useSession();
  const formId = useId();
  const form = useForm<Values, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      schoolName: "",
      contactName: "",
      role: "",
      phone: "",
      email: "",
      source: "phone",
      destination: "",
      month: "",
      days: 3,
      students: undefined,
      teachers: null,
      grades: "",
      min: null,
      max: null,
      notes: "",
      ownerId: user.id,
    },
  });
  const { errors, isDirty } = form.formState;
  const create = useMutation({
    mutationFn: ({ contactName, role, phone, email, month, min, max, teachers, ownerId, ...rest }: z.output<typeof schema>) =>
      api.requests.create({
        ...rest,
        contact: { name: contactName, role, email, phone: parseEgyptianMobile(phone) ?? "" },
        month: `${month}-01`,
        teachers: teachers ?? 0,
        budget: min !== null || max !== null ? { min: min ?? max!, max: max ?? min! } : null,
        ownerId: ownerId || null,
      }),
    onSuccess: ({ id }) => onCreated(id),
  });
  const number = (name: "days" | "students" | "teachers", label: string) => (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => (
        // `undefined` shows the message of the rule, because the field is required.
        <NumberInput label={label} value={field.value ?? null} onValueChange={(value) => field.onChange(name === "teachers" ? value : (value ?? undefined))} onBlur={field.onBlur} error={errors[name]?.message} />
      )}
    />
  );
  const money = (name: "min" | "max", label: string) => (
    <Controller control={form.control} name={name} render={({ field }) => <MoneyInput label={label} value={field.value} onValueChange={field.onChange} onBlur={field.onBlur} error={errors[name]?.message} />} />
  );

  return (
    <Dialog
      open
      // A click outside must not throw away a half-written form. Cancel still closes it.
      keepOpen={isDirty}
      onOpenChange={(open) => !open && !create.isPending && onClose()}
      title="New lead"
      description="A school that called, wrote or came by."
      footer={
        <>
          <Button onClick={onClose} disabled={create.isPending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={create.isPending}>
            Add lead
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={form.handleSubmit((values) => create.mutate(values))} className="grid gap-4 sm:grid-cols-2">
        <Input label="School" list={`${formId}-schools`} className="sm:col-span-2" error={errors.schoolName?.message} {...form.register("schoolName")} />
        <datalist id={`${formId}-schools`}>{options?.schools.map((school) => <option key={school.id} value={school.name} />)}</datalist>
        <Input label="Contact name" error={errors.contactName?.message} {...form.register("contactName")} />
        <Input label="Role" placeholder="Activities coordinator" {...form.register("role")} />
        <Input label="Mobile" type="tel" inputMode="tel" error={errors.phone?.message} {...form.register("phone")} />
        <Input label="Email" type="email" error={errors.email?.message} {...form.register("email")} />
        <Select label="How they reached us" options={SOURCES.filter((source) => source.value !== "website")} {...form.register("source")} />
        <Select label="Owner" options={[{ value: "", label: "Nobody yet" }, ...(options?.owners ?? [{ id: user.id, name: user.name }]).map(({ id, name }) => ({ value: id, label: name }))]} {...form.register("ownerId")} />
        <Input label="Destination" list={`${formId}-places`} error={errors.destination?.message} {...form.register("destination")} />
        <datalist id={`${formId}-places`}>{options?.destinations.map((place) => <option key={place} value={place} />)}</datalist>
        <Input label="Month" type="month" min={cairoDate().slice(0, 7)} error={errors.month?.message} {...form.register("month")} />
        {number("days", "Days")}
        {number("students", "Students")}
        {number("teachers", "Teachers")}
        <Input label="Grades" placeholder="Grades 10 to 11" {...form.register("grades")} />
        {money("min", "Budget per student, from")}
        {money("max", "Budget per student, to")}
        <Textarea label="Notes" rows={3} className="sm:col-span-2" {...form.register("notes")} />
        <div className="sm:col-span-2">
          <SaveError error={create.error} />
        </div>
      </form>
    </Dialog>
  );
}
