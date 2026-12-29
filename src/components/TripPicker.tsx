"use client";

import { Check, ChevronDown } from "lucide-react";
import { Button, Panel } from "@/components/ui";
import type { BookingOptions } from "@/lib/api/schemas/booking";
import { cn } from "@/lib/cn";
import { formatDateRange } from "@/lib/dates";

type Trip = BookingOptions["trips"][number];

/** The control under the title of Bookings, Rooms and Buses. */
export function TripPicker({ trips, value, onChange, allLabel }: { trips: readonly Trip[] | undefined; value: string | null; onChange: (id: string | null) => void; /** Adds a first choice for no single trip. */ allLabel?: string }) {
  const trip = trips?.find((item) => item.id === value);
  return (
    <div className="flex max-w-full flex-wrap items-center gap-x-3 gap-y-1">
      <Panel
        title="Choose a trip"
        align="start"
        className="w-96"
        trigger={
          <Button className="max-w-full min-w-0" disabled={!trips}>
            <span className="truncate">{trip ? `${trip.name} · ${formatDateRange(trip.startDate, trip.endDate)}` : (allLabel ?? "Choose a trip")}</span>
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted" />
          </Button>
        }
      >
        {(close) => (
          <ul className="-mx-1 flex max-h-[60dvh] flex-col overflow-y-auto">
            {[...(allLabel ? [null] : []), ...(trips ?? [])].map((item) => {
              const isCurrent = (item?.id ?? null) === (trip?.id ?? null);
              return (
                <li key={item?.id ?? "all"}>
                  <button
                    type="button"
                    aria-pressed={isCurrent}
                    onClick={() => {
                      onChange(item?.id ?? null);
                      close();
                    }}
                    className={cn("flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-subtle", isCurrent && "bg-subtle")}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{item ? item.name : allLabel}</span>
                      {item ? (
                        <span className="block text-sm text-muted">
                          {formatDateRange(item.startDate, item.endDate)} · {item.booked} of {item.seats}
                        </span>
                      ) : null}
                    </span>
                    {isCurrent ? <Check aria-hidden="true" className="size-4 shrink-0" /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      {trip ? (
        <span className="text-text tabular-nums">
          {trip.booked} booked of {trip.seats} seats
        </span>
      ) : null}
    </div>
  );
}
