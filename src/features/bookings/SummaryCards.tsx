"use client";

import Link from "next/link";
import { DetailList } from "@/components/DetailList";
import { Button, Card } from "@/components/ui";
import type { BookingDetail } from "@/lib/api/schemas/booking";
import { useCan } from "@/lib/auth/Can";
import { formatDate, formatDateTime, formatRelative } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { routes } from "@/lib/routes";
import { useNow } from "@/lib/useNow";

export function SummaryCard({ booking, onExtend }: { booking: BookingDetail; onExtend?: () => void }) {
  const { money, holdExpiresAt, installments, status, cancellationId } = booking;
  const now = useNow();
  const canDecide = useCan("payments.view");
  const next = status === "held" || status === "confirmed" ? installments.find((item) => item.status !== "paid") : undefined;
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="sr-only">Summary</h2>
      {holdExpiresAt ? (
        <div className="mb-4 rounded-control border border-warning-line bg-warning-bg p-3">
          <p className="font-medium text-warning">Hold ends {formatRelative(holdExpiresAt, now)}</p>
          <p className="text-sm">{formatDateTime(holdExpiresAt)}. Then the seat goes back on sale.</p>
          {onExtend ? (
            <Button size="sm" className="mt-2" onClick={onExtend}>
              Extend
            </Button>
          ) : null}
        </div>
      ) : null}
      {cancellationId ? (
        <div className="mb-4 rounded-control border border-warning-line bg-warning-bg p-3">
          <p className="font-medium text-warning">The family asked to cancel</p>
          {canDecide ? (
            <Link href={routes.cancellation(cancellationId)} className="text-sm underline">
              Review the request
            </Link>
          ) : null}
        </div>
      ) : null}
      <p className="text-muted">Left to pay</p>
      <p className="text-3xl font-semibold tracking-tight tabular-nums">{formatEgp(money.outstanding + money.lateFees)}</p>
      <DetailList
        narrow
        className="mt-3 border-t border-line"
        rows={[
          { label: "Total", value: formatEgp(money.total) },
          { label: "Discount", value: money.discount ? formatEgp(money.discount) : null },
          { label: "Paid", value: formatEgp(money.paid) },
          { label: "Late fees", value: money.lateFees ? formatEgp(money.lateFees) : null },
          { label: "Next due", value: next ? formatDate(next.dueDate) : null },
        ]}
      />
    </Card>
  );
}

export function TripDayCard({ booking }: { booking: BookingDetail }) {
  const { room } = booking;
  const friend = room.state === "matched" ? `Shares with ${room.friend}` : room.state === "waiting" ? `Waiting for ${room.friend}` : room.state === "none" ? "No friend picked" : null;
  return (
    <Card className="p-4 sm:p-5">
      <h2>Trip day</h2>
      <DetailList
        narrow
        rows={[
          { label: "Room", value: [booking.roomName ?? "Not assigned yet", friend].filter(Boolean).join("\n") },
          { label: "Bus and seat", value: booking.busSeat ?? "Not assigned yet" },
          { label: "Extras", value: booking.addons.length ? booking.addons.map((addon) => `${addon.name}, ${formatEgp(addon.price)}`).join("\n") : "None" },
          { label: "Boarding code", value: booking.boardingCode ? <span className="font-mono">{booking.boardingCode}</span> : booking.status === "held" ? "After the first payment" : "None" },
        ]}
      />
    </Card>
  );
}
