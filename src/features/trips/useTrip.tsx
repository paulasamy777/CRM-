"use client";

import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext } from "react";
import { api } from "@/lib/api";
import type { TripDetail, TripPatch, TripSection } from "@/lib/api/schemas/trip";
import { queryKeys } from "@/lib/query/keys";

export const TripContext = createContext<{ trip: TripDetail; reload: () => void } | null>(null);

const SAVING = ["trip-save"];

/** Puts a saved trip in the cache, and reloads every screen that shows trips (DSH-90). */
export function useTripSaved() {
  const queryClient = useQueryClient();
  return useCallback(
    (trip: TripDetail) => {
      queryClient.setQueryData(queryKeys.trips.detail(trip.id), trip);
      void queryClient.invalidateQueries({ queryKey: queryKeys.trips.all, predicate: ({ queryKey }) => queryKey[1] !== "detail" && queryKey[1] !== "options" });
      void queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.overview.all });
    },
    [queryClient],
  );
}

/** The trip of this editor, and a save for one section. `save` rejects when the server refuses. */
export function useTrip() {
  const context = useContext(TripContext);
  if (!context) throw new Error("useTrip needs the trip editor around it");
  const { trip } = context;
  const saved = useTripSaved();
  const { mutateAsync } = useMutation({
    mutationKey: SAVING,
    mutationFn: ({ section, values }: { section: TripSection; values: TripPatch[TripSection] }) => api.trips.save(trip.id, section, { version: trip.version, values }),
    onSuccess: saved,
  });
  const save = <S extends TripSection>(section: S, values: TripPatch[S]) => mutateAsync({ section, values });
  return { ...context, save, canEdit: trip.allowedActions.includes("edit") };
}

export const useIsSaving = () => useMutationState({ filters: { mutationKey: SAVING, status: "pending" } }).length > 0;
