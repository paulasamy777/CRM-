"use client";

import { Check } from "lucide-react";
import { StatusChip } from "@/components/status/StatusChip";
import { Button, Card, CardHeader } from "@/components/ui";
import type { BookingDetail, Installment, PaymentMethod } from "@/lib/api/schemas/booking";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatEgp } from "@/lib/money";

export const METHOD_NAMES: Record<PaymentMethod, string> = { card: "card", instapay: "InstaPay", cash: "cash", manual: "manual correction" };

function describePayment({ method, receivedAt, recordedBy }: NonNullable<Installment["payment"]>) {
  return `Paid by ${METHOD_NAMES[method]}, ${formatDateTime(receivedAt)}${recordedBy ? `, recorded by ${recordedBy}` : ""}`;
}

export function InstallmentsCard({ booking, onWaive }: { booking: BookingDetail; onWaive?: (installment: Installment) => void }) {
  const isActive = booking.status === "held" || booking.status === "confirmed";
  return (
    <Card>
      <CardHeader title="Payments" />
      <ol>
        {booking.installments.map((item, index) => {
          const { payment } = item;
          return (
            <li key={item.id} className="relative flex gap-4 px-4 pt-4 pb-5 sm:px-5">
              {index < booking.installments.length - 1 ? <span aria-hidden="true" className="absolute top-10 bottom-[-1rem] left-[1.72rem] w-px bg-line sm:left-[1.97rem]" /> : null}
              <span
                aria-hidden="true"
                className={cn(
                  "relative z-1 mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs",
                  item.status === "paid" ? "border-success-line bg-success-bg text-success" : "border-line bg-canvas text-muted",
                )}
              >
                {item.status === "paid" ? <Check className="size-3.5" /> : index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="font-medium">{item.label}</h3>
                  {isActive || item.status === "paid" ? <StatusChip kind="installment" status={item.status} /> : null}
                  <span className="ml-auto font-medium tabular-nums">{formatEgp(item.amount)}</span>
                </div>
                <p className="text-sm text-muted">{payment ? describePayment(payment) : index === 0 ? "Due at booking" : `Due ${formatDate(item.dueDate)}`}</p>
                {payment?.note ? <p className="text-sm break-words text-muted">Note: {payment.note}</p> : null}
                {payment && payment.amount !== item.amount ? <p className="text-sm text-muted">Received {formatEgp(payment.amount)} with the late fee</p> : null}
                {payment?.cardFee ? (
                  <p className="text-sm text-muted">
                    Card fee {formatEgp(payment.cardFee)}, charged {formatEgp(payment.amount + payment.cardFee)}
                  </p>
                ) : null}
                {item.lateFee > 0 ? (
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-control border border-danger-line bg-danger-bg px-3 py-2 text-sm">
                    <span className="text-danger">Late fee {formatEgp(item.lateFee)}</span>
                    <span>{formatEgp(item.amount + item.lateFee)} to pay now</span>
                    {onWaive ? (
                      <Button size="sm" className="ml-auto" onClick={() => onWaive(item)}>
                        Waive
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                {item.waived ? (
                  <p className="mt-1 text-sm break-words text-muted">
                    Late fee of {formatEgp(item.waived.amount)} waived by {item.waived.by}: “{item.waived.reason}”
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
