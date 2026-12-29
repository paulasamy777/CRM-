"use client";

import { useQuery } from "@tanstack/react-query";
import { useQueryState } from "nuqs";
import { EmptyState, ErrorState, Loading, Skeleton } from "@/components/feedback";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { TripPicker } from "@/components/TripPicker";
import { api } from "@/lib/api";
import type { BoardKind } from "@/lib/api/schemas/logistics";
import { cairoDate } from "@/lib/dates";
import { queryKeys } from "@/lib/query/keys";
import { BoardView } from "./BoardView";
import { COPY } from "./copy";

/** Rooms and buses share this screen (OFF-04, design 10.3). */
export function BoardScreen({ kind }: { kind: BoardKind }) {
  const [tripId, setTripId] = useQueryState("trip", { history: "push" });
  const options = useQuery({ queryKey: queryKeys.bookings.options, queryFn: ({ signal }) => api.bookings.options(signal), staleTime: 300_000 });
  const trips = options.data?.trips;
  // The next trip to leave is the one people come here for.
  const current = tripId ?? trips?.find((trip) => trip.endDate >= cairoDate())?.id ?? null;
  const board = useQuery({ queryKey: queryKeys.board(kind, current ?? ""), queryFn: ({ signal }) => api.logistics.board(kind, current!, signal), enabled: current !== null, refetchInterval: 60_000 });
  return (
    <>
      <PageHeader title={COPY[kind].title} description={<TripPicker trips={trips} value={current} onChange={(id) => setTripId(id)} />} />
      <PageBody>
        {options.isError ? (
          <ErrorState error={options.error} onRetry={() => options.refetch()} what="the trips" />
        ) : options.isSuccess && !current ? (
          <EmptyState title="No trips yet" description="Publish a trip first. Then you can plan it here." />
        ) : board.isError ? (
          <ErrorState error={board.error} onRetry={() => board.refetch()} what={kind === "rooms" ? "the rooms" : "the buses"} />
        ) : board.data ? (
          <BoardView key={board.data.tripId} board={board.data} />
        ) : (
          <Loading className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
            <Skeleton className="h-96" />
            <Skeleton className="h-96" />
          </Loading>
        )}
      </PageBody>
    </>
  );
}
