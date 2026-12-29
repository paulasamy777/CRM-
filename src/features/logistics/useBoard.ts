import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { Board } from "@/lib/api/schemas/logistics";
import { queryKeys } from "@/lib/query/keys";

/** Moves show at once and go back if the server refuses, for example because the room is full (design 10.3). */
export function useMove(board: Board) {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.board(board.kind, board.tripId);
  return useMutation({
    mutationKey: ["board-move", board.kind],
    // One after the other, so quick moves never answer out of order.
    scope: { id: `board-${board.kind}` },
    mutationFn: (input: { bookingIds: string[]; unitId: string | null; seat?: number }) => api.logistics.move(board.kind, board.tripId, input),
    onMutate: async ({ bookingIds, unitId, seat }) => {
      await queryClient.cancelQueries({ queryKey });
      const before = queryClient.getQueryData<Board>(queryKey);
      queryClient.setQueryData<Board>(queryKey, (now) => now && { ...now, travellers: now.travellers.map((item) => (bookingIds.includes(item.id) ? { ...item, unitId, seat: seat ?? null } : item)) });
      return before;
    },
    onSuccess: (next) => {
      // With another move still waiting, its own answer brings the final state.
      if (queryClient.isMutating({ mutationKey: ["board-move", board.kind] }) === 1) queryClient.setQueryData(queryKey, next);
      void queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all });
    },
    onError: (error, _input, before) => {
      queryClient.setQueryData(queryKey, before);
      void queryClient.invalidateQueries({ queryKey });
      toast.error(getErrorMessage(error));
    },
  });
}

/** Adding, changing or removing a room or a bus. */
export function useBoardChange<T>(board: Board, change: (input: T) => Promise<Board>, onDone: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (next) => {
      queryClient.setQueryData(queryKeys.board(board.kind, board.tripId), next);
      void queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all });
      onDone();
    },
  });
}
