"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { Segmented } from "@/components/ui";
import { api } from "@/lib/api";
import type { TripPairs } from "@/lib/api/schemas/trip";
import { useCan } from "@/lib/auth/Can";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";

/** Who shares with whom (DSH-88). */
export function Pairs({ tripId }: { tripId: string }) {
  const [tab, setTab] = useState<keyof TripPairs>("matched");
  const query = useQuery({ queryKey: queryKeys.trips.pairs(tripId), queryFn: ({ signal }) => api.trips.pairs(tripId, signal) });
  const canOpen = useCan("bookings.view");
  if (query.isPending)
    return (
      <Loading>
        <Skeleton className="h-40" />
      </Loading>
    );
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} what="the pairs" />;

  const { matched, waiting, none } = query.data;
  const name = (id: string, text: string) =>
    canOpen ? (
      <Link href={routes.booking(id)} prefetch={false} className="font-medium hover:underline">
        {text}
      </Link>
    ) : (
      <span className="font-medium">{text}</span>
    );
  const rows: Record<keyof TripPairs, { id: string; content: ReactNode }[]> = {
    matched: matched.map(({ id, names }) => ({ id, content: <>{name(id, names[0])} and <span className="font-medium">{names[1]}</span></> })),
    waiting: waiting.map((item) => ({ id: item.id, content: <>{name(item.id, item.name)} picked {item.friend}</> })),
    none: none.map((item) => ({ id: item.id, content: name(item.id, item.name) })),
  };
  return (
    <section className="min-w-0">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4">
        <h2>Pairs</h2>
        <p className="text-sm text-muted">
          {matched.length * 2} of {matched.length * 2 + waiting.length + none.length} matched
        </p>
      </div>
      <div className="overflow-x-auto pb-1">
        <Segmented
          label="Pairs"
          value={tab}
          onValueChange={setTab}
          options={[
            { value: "matched", label: `Matched · ${matched.length}` },
            { value: "waiting", label: `Waiting · ${waiting.length}` },
            { value: "none", label: `No pick · ${none.length}` },
          ]}
        />
      </div>
      <ul className="mt-2 divide-y divide-line">
        {rows[tab].map(({ id, content }) => (
          <li key={id} className="py-3">
            {content}
          </li>
        ))}
        {rows[tab].length ? null : <li className="py-3 text-muted">Nobody here.</li>}
      </ul>
    </section>
  );
}
