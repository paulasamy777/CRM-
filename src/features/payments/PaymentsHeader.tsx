"use client";

import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/shell/PageHeader";
import { TabLinks } from "@/components/ui";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";

/** The title and the four tabs (design 10.2). The numbers are what still waits for a person. */
export function PaymentsHeader({ active, badge }: { active: "installments" | "receipts" | "issues" | "cancellations"; badge?: ReactNode }) {
  const { data } = useQuery({ queryKey: queryKeys.payments.counts, queryFn: ({ signal }) => api.payments.counts(signal), refetchInterval: 60_000 });
  return (
    <>
      <PageHeader title="Payments" badge={badge} />
      <TabLinks
        label="Payments"
        active={active}
        className="mx-4 mt-3 border-b border-line sm:mx-6 lg:mx-10"
        tabs={[
          { key: "installments", label: "Installments", href: routes.payments },
          { key: "receipts", label: "InstaPay receipts", href: routes.receipts, count: data?.receipts },
          { key: "issues", label: "Issues", href: routes.issues, count: data?.issues },
          { key: "cancellations", label: "Cancellations", href: routes.cancellations, count: data?.cancellations },
        ]}
      />
    </>
  );
}
