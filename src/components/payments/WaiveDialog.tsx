"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { DetailList } from "@/components/DetailList";
import { ReasonDialog, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import { formatEgp } from "@/lib/money";
import type { PayableInstallment } from "./RecordPaymentDialog";
import { useBookingSaved } from "./useBookingSaved";

export function WaiveDialog({ bookingId, name, installment, onClose }: { bookingId: string; name: string; installment: PayableInstallment; onClose: () => void }) {
  const saved = useBookingSaved();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const waive = useMutation({
    mutationFn: (reason: string) => api.payments.waiveLateFee(bookingId, installment.id, { reason }, idempotencyKey),
    onSuccess: (booking) => {
      saved(booking);
      toast.success("Late fee waived");
      onClose();
    },
  });
  return (
    <ReasonDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Waive late fee"
      description={`${installment.label} for ${name}`}
      confirmLabel={`Waive ${formatEgp(installment.lateFee)}`}
      pending={waive.isPending}
      error={waive.isError ? getErrorMessage(waive.error) : undefined}
      onConfirm={(reason) => waive.mutate(reason)}
    >
      <DetailList
        className="border-y border-line"
        rows={[
          { label: "To pay now", value: formatEgp(installment.amount + installment.lateFee) },
          { label: "After waiving", value: formatEgp(installment.amount) },
        ]}
      />
    </ReasonDialog>
  );
}
