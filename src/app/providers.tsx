"use client";

import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { useState, type ReactNode } from "react";
import { loadPage, signInHref } from "@/lib/auth/next";
import { createQueryClient } from "@/lib/query/client";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState((): QueryClient => {
    let leaving = false;
    const created = createQueryClient(() => {
      if (leaving) return;
      leaving = true;
      created.clear();
      loadPage(signInHref(window.location.pathname + window.location.search));
    });
    return created;
  });
  return (
    <QueryClientProvider client={client}>
      <NuqsAdapter>{children}</NuqsAdapter>
    </QueryClientProvider>
  );
}
