import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "../api";
import type { Preferences } from "../api/schemas/session";
import { queryKeys } from "../query/keys";
import { useSession } from "./SessionProvider";

/** Personal choices. They show at once and are saved to the account (design 6.1). */
export function usePreferences() {
  const { preferences: loaded } = useSession();
  const queryClient = useQueryClient();
  const { data: preferences } = useQuery({
    queryKey: queryKeys.preferences,
    queryFn: () => loaded,
    initialData: loaded,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const { mutate } = useMutation({
    mutationFn: (patch: Partial<Preferences>) => api.session.savePreferences(patch),
    onError: () => toast.error("Your change works here, but it was not saved to your account."),
  });
  const save = (patch: Partial<Preferences>) => {
    queryClient.setQueryData<Preferences>(queryKeys.preferences, (current = loaded) => ({
      ...current,
      ...patch,
      tables: { ...current.tables, ...patch.tables },
    }));
    mutate(patch);
  };
  return { preferences, save };
}
