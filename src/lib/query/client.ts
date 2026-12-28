import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { isApiError } from "../api/errors";

/** `onSignedOut` runs once per lost session, for any call that answers 401 (design 5.1). */
export function createQueryClient(onSignedOut: () => void): QueryClient {
  const onError = (error: unknown) => {
    if (isApiError(error) && error.status === 401) onSignedOut();
  };
  return new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Asking again does not help with a missing record or a missing permission.
        retry: (failures, error) => !(isApiError(error) && error.status < 500) && failures < 1,
      },
      // A write is never repeated on its own.
      mutations: { retry: false },
    },
  });
}
