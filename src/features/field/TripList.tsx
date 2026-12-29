"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, MapPin } from "lucide-react";
import { useEffect } from "react";
import { EmptyState, ErrorState, SkeletonRows } from "@/components/feedback";
import { Card, Chip } from "@/components/ui";
import { api } from "@/lib/api";
import type { FieldTrip } from "@/lib/api/schemas/field";
import { addDays, cairoDate, formatDateRange } from "@/lib/dates";
import { queryKeys } from "@/lib/query/keys";
import { kept } from "@/lib/field/store";
import { useKept } from "./useKept";

/** Trips of the next week are downloaded by themselves, so nobody has to remember it before the bus leaves (OFF-10). */
const SAVE_DAYS = 7;

export function TripList({ onOpen }: { onOpen: (id: string) => void }) {
  const trips = useKept<FieldTrip[]>(queryKeys.field.trips, "trips", (signal) => api.field.trips(signal));
  const saved = useSaved(trips.data);
  if (trips.isPending) return <SkeletonRows rows={3} />;
  if (!trips.data) return <ErrorState error={trips.error} what="your trips" onRetry={trips.retry} />;
  if (!trips.data.length) return <EmptyState icon={<MapPin />} title="No trips now" description="Trips you run show here from the day they are published until three days after they end." />;
  return (
    <ul className="flex flex-col gap-3">
      {trips.data.map((trip) => (
        <li key={trip.id}>
          <Card className="relative p-4 transition-colors duration-150 hover:bg-subtle">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="text-[17px]">
                  <button type="button" onClick={() => onOpen(trip.id)} className="text-left break-words after:absolute after:inset-0 after:rounded-card">
                    {trip.name}
                  </button>
                </h2>
                <p className="mt-0.5 text-sm text-muted">
                  {formatDateRange(trip.startDate, trip.endDate)}
                  {trip.departureTime ? `, leaves at ${trip.departureTime}` : ""}
                </p>
                <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                  {trip.travellers} {trip.travellers === 1 ? "traveller" : "travellers"}
                  {saved?.has(trip.id) ? <Chip tone="success">On this phone</Chip> : null}
                </p>
              </div>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted" />
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}

/** The trips whose people and sheet are on the phone. It saves the next ones, and removes the ones that are over. */
function useSaved(trips: FieldTrip[] | undefined): Set<string> | undefined {
  const queryClient = useQueryClient();
  const ids = trips?.map((trip) => trip.id).join();
  const soon = trips?.filter((trip) => trip.startDate <= addDays(cairoDate(), SAVE_DAYS)).map((trip) => trip.id).join();
  const saved = useQuery({
    queryKey: ["field", "kept"],
    queryFn: async () => {
      const keys = await kept.keys();
      return keys.filter((key) => key.startsWith("roster:") && keys.includes(key.replace("roster:", "sheet:"))).map((key) => key.slice("roster:".length));
    },
    networkMode: "always",
    staleTime: 0,
  });
  useEffect(() => {
    if (ids === undefined || soon === undefined) return;
    let stopped = false;
    void (async () => {
      const wanted = new Set(ids.split(","));
      for (const key of await kept.keys()) if (/^(roster|sheet):/.test(key) && !wanted.has(key.split(":")[1])) await kept.remove(key);
      for (const id of soon.split(",").filter(Boolean)) {
        if (stopped) return;
        await kept.set(`roster:${id}`, await api.field.roster(id));
        await kept.set(`sheet:${id}`, await api.field.sheet(id));
        await queryClient.invalidateQueries({ queryKey: ["field", "kept"] });
      }
    })().catch(() => {});
    return () => {
      stopped = true;
    };
  }, [ids, soon, queryClient]);
  return saved.data && new Set(saved.data);
}
