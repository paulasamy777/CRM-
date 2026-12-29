"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { kept } from "@/lib/field/store";

/** Opens what the phone kept at once, and asks the server at the same time. Without signal the kept one stays. */
export function useKept<T>(queryKey: readonly string[], name: string, load: (signal: AbortSignal) => Promise<T>) {
  const queryClient = useQueryClient();
  const saved = useQuery({ queryKey: [...queryKey, "saved"], queryFn: async () => (await kept.get<T>(name)) ?? null, networkMode: "always", staleTime: Infinity });
  const live = useQuery({
    queryKey: [...queryKey, "live"],
    queryFn: async ({ signal }) => {
      const answer = await load(signal);
      await kept.set(name, answer);
      queryClient.setQueryData([...queryKey, "saved"], answer);
      return answer;
    },
    networkMode: "always",
    refetchInterval: 60_000,
    refetchOnReconnect: "always",
  });
  const data = live.data ?? saved.data ?? undefined;
  return { data, isPending: data === undefined && (saved.isPending || live.isPending), error: data === undefined ? live.error : null, retry: () => void live.refetch() };
}

const subscribe = (listener: () => void) => {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
};
export const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
