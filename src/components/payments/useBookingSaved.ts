import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import type { BookingDetail } from "@/lib/api/schemas/booking";
import { queryKeys } from "@/lib/query/keys";

/** After money moves: every screen that shows it reloads. */
export function useMoneyChanged() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    for (const queryKey of [queryKeys.bookings.all, queryKeys.payments.all, queryKeys.overview.all, queryKeys.navCounts]) void queryClient.invalidateQueries({ queryKey });
  }, [queryClient]);
}

/** After any change to a booking: the page gets the new version, and every list that shows it reloads. */
export function useBookingSaved() {
  const queryClient = useQueryClient();
  return (booking: BookingDetail) => {
    queryClient.setQueryData(queryKeys.bookings.detail(booking.id), booking);
    void queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all, predicate: ({ queryKey }) => queryKey[1] !== "detail" });
    void queryClient.invalidateQueries({ queryKey: queryKeys.payments.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.overview.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.navCounts });
  };
}
