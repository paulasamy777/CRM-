"use client";

import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";
import { SaveError } from "@/components/SaveError";
import { Button, DateInput, Dialog, MoneyInput, RadioCards, Textarea, toast } from "@/components/ui";
import { api } from "@/lib/api";
import type { Installment, PaymentInput } from "@/lib/api/schemas/booking";
import { cairoDate } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { useBookingSaved } from "./useBookingSaved";

const METHODS = [
  { value: "instapay", label: "InstaPay" },
  { value: "cash", label: "Cash" },
  { value: "manual", label: "Manual correction" },
] as const;

export type PayableInstallment = Pick<Installment, "id" | "label" | "amount" | "lateFee">;

/** Card payments never come from here. Only Paymob's own confirmation marks those as paid (PAY-05, PAY-09). */
export function RecordPaymentDialog({ bookingId, name, installment, onClose }: { bookingId: string; name: string; /** The next unpaid one. */ installment: PayableInstallment; onClose: () => void }) {
  const saved = useBookingSaved();
  const formId = useId();
  // One key per opened dialog, so a double tap or a retry never records it twice.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const due = installment.amount + installment.lateFee;
  const [method, setMethod] = useState<PaymentInput["method"]>("instapay");
  const [amount, setAmount] = useState<number | null>(due);
  const [receivedOn, setReceivedOn] = useState<string | null>(cairoDate());
  const [note, setNote] = useState("");
  const [checked, setChecked] = useState(false);
  const record = useMutation({
    mutationFn: () => api.payments.record(bookingId, { installmentId: installment.id, method, amount: amount!, receivedOn: receivedOn!, note: note.trim() }, idempotencyKey),
    onSuccess: (booking) => {
      saved(booking);
      toast.success(`${formatEgp(amount!)} recorded for ${name}`);
      onClose();
    },
  });
  const isOther = amount !== null && amount !== due;
  const errors = {
    amount: !amount ? "Enter the amount" : isOther && method !== "manual" ? `This installment is ${formatEgp(due)}. For another amount, choose Manual correction.` : undefined,
    receivedOn: !receivedOn ? "Pick the day" : receivedOn > cairoDate() ? "This day has not come yet" : undefined,
    note: method === "manual" && !note.trim() ? "Say why this is a correction" : undefined,
  };
  const show: Partial<typeof errors> = checked ? errors : {};

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !record.isPending && onClose()}
      title="Record payment"
      description={
        <>
          {installment.label} for {name}: {formatEgp(installment.amount)}
          {installment.lateFee ? ` and a late fee of ${formatEgp(installment.lateFee)}` : ""}.
        </>
      }
      footer={
        <>
          <Button disabled={record.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={record.isPending}>
            Record {amount ? formatEgp(amount) : "payment"}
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
          event.stopPropagation();
          setChecked(true);
          if (!Object.values(errors).some(Boolean)) record.mutate();
        }}
      >
        <RadioCards label="How it was paid" columns={3} value={method} onValueChange={setMethod} options={METHODS} />
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyInput label="Amount received" value={amount} onValueChange={setAmount} error={show.amount} />
          <DateInput label="Date received" max={cairoDate()} value={receivedOn} onValueChange={setReceivedOn} error={show.receivedOn} />
        </div>
        <Textarea label={method === "manual" ? "Note" : "Note (optional)"} rows={2} value={note} onChange={(event) => setNote(event.target.value)} error={show.note} hint="For example the InstaPay reference." />
        <SaveError error={record.error} />
      </form>
    </Dialog>
  );
}
