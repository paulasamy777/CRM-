import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Settings, SettingsPatch } from "@/lib/api/schemas/settings";
import { queryKeys } from "@/lib/query/keys";

export const useSettings = () => useQuery({ queryKey: queryKeys.settings.main, queryFn: ({ signal }) => api.settings.get(signal), staleTime: 60_000 });

export function useSaveSettings(version: number) {
  const queryClient = useQueryClient();
  const { mutateAsync } = useMutation({
    mutationFn: (patch: SettingsPatch) => api.settings.save({ ...patch, version }),
    onSuccess: (next: Settings) => queryClient.setQueryData(queryKeys.settings.main, next),
  });
  return mutateAsync;
}
