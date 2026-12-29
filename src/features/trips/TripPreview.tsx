"use client";

import { Check, ImageOff } from "lucide-react";
import { Card, Spinner } from "@/components/ui";
import type { TripDetail } from "@/lib/api/schemas/trip";
import { daysBetween, formatDateRange, formatShortDate } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { describeToBook } from "@/lib/plan";
import { useNow } from "@/lib/useNow";
import { useIsSaving } from "./useTrip";

const shortDay = (moment: string) => formatShortDate(moment.slice(0, 10));

function roomPicks({ enabled, opensAt, closesAt, closedByStaff }: TripDetail["room"], now: Date) {
  if (!enabled || !opensAt || !closesAt) return null;
  if (closedByStaff || new Date(closesAt) < now) return "Closed";
  return new Date(opensAt) > now ? `Open on ${shortDay(opensAt)}` : `Open until ${shortDay(closesAt)}`;
}

/** What families see on the booking page, from the data the server has saved. */
export function TripPreview({ trip }: { trip: TripDetail }) {
  const { basics, pricing, visibility, seatsBooked, room } = trip;
  const isSaving = useIsSaving();
  const now = useNow();
  const cover = basics.photos[0];
  const length = daysBetween(basics.startDate, basics.endDate) + 1;
  const left = Math.max(0, visibility.seats - seatsBooked);
  const rows = [
    ["Price", pricing.price ? `${formatEgp(pricing.price)} per student` : "Not set"],
    ["To book", pricing.price ? describeToBook(trip) : null],
    ["Seats", visibility.seats ? `${left} of ${visibility.seats} left${visibility.showSpotsLeft ? "" : " (hidden)"}` : "Not set"],
    ["Booking closes", visibility.bookingClosesAt ? shortDay(visibility.bookingClosesAt) : "Not set"],
    ["Room picks", roomPicks(room, now)],
  ];
  return (
    <Card className="overflow-hidden">
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cover.url} alt={cover.alt} className="aspect-[16/9] w-full object-cover" />
      ) : (
        <div className="flex aspect-[16/9] items-center justify-center gap-2 bg-subtle text-muted">
          <ImageOff aria-hidden="true" className="size-4" /> No photo yet
        </div>
      )}
      <div className="p-4">
        <p className="text-xs tracking-wide text-muted uppercase">On the booking page</p>
        <p className="mt-1 text-lg font-medium break-words">{basics.name}</p>
        <p className="text-sm text-muted">
          {formatDateRange(basics.startDate, basics.endDate)} · {length === 1 ? "1 day" : `${length} days`}
        </p>
        <dl className="mt-3 text-sm">
          {rows.map(([label, value]) =>
            value ? (
              <div key={label} className="flex justify-between gap-4 py-1.5">
                <dt className="shrink-0 text-muted">{label}</dt>
                <dd className="text-right">{value}</dd>
              </div>
            ) : null,
          )}
        </dl>
        <p aria-live="polite" className="mt-3 flex items-center gap-2 border-t border-line pt-3 text-sm text-muted">
          {isSaving ? <Spinner /> : <Check aria-hidden="true" className="size-4 text-success" />}
          {isSaving ? "Saving" : "All changes saved"}
        </p>
      </div>
    </Card>
  );
}
