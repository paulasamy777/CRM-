"use client";

import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { createQueryClient } from "@/lib/query/client";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState((): QueryClient => {
    let leaving = false;
    const created = createQueryClient(() => {
      if (leaving) return;
      leaving = true;
      created.clear();
      const here = window.location.pathname + window.location.search;
      // A full page load, so nothing private stays in memory.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/sign-in?next=${encodeURIComponent(here)}`);
    });
    return created;
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
