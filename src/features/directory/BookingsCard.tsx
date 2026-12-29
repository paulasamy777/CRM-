"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { StatusChip } from "@/components/status/StatusChip";
import { bookingStatus, paymentStatus } from "@/components/status/statuses";
import { Card, CardHeader, Chip } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { api, type ListParams } from "@/lib/api";
import { useCan } from "@/lib/auth/Can";
import { formatDate } from "@/lib/dates";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";

const SHOWN = 10;

/** The newest bookings of one school or family. `allHref` opens the full list. */
export function BookingsCard({ filters, allHref }: { filters: Record<string, string[]>; allHref?: string }) {
  const canView = useCan("bookings.view");
  const params: ListParams = { filters, sort: "-created", page: 1, pageSize: allHref ? SHOWN : 50 };
  const query = useQuery({ queryKey: queryKeys.bookings.list(params), queryFn: ({ signal }) => api.bookings.list(params, signal), enabled: canView });
  if (!canView) return null;
  const { rows = [], rowCount = 0 } = query.data ?? {};
  return (
    <Card>
      <CardHeader
        title={query.data ? `Bookings (${rowCount})` : "Bookings"}
        actions={
          allHref && rowCount > SHOWN ? (
            <Link href={allHref} className={buttonClasses("ghost", "sm")}>
              See all {rowCount}
            </Link>
          ) : null
        }
      />
      {query.isPending ? (
        <Loading className="p-4">
          <Skeleton className="h-32" />
        </Loading>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} what="the bookings" />
      ) : rows.length === 0 ? (
        <p className="p-4 text-muted sm:px-5">No bookings yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((row) => {
            const isActive = row.status === "held" || row.status === "confirmed";
            const payment = paymentStatus(row.installments);
            return (
              <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
                <div className="min-w-0 flex-1 basis-48">
                  <Link href={routes.booking(row.id)} prefetch={false} className="font-medium hover:underline">
                    {row.travellerName}
                  </Link>
                  <p className="text-sm text-muted">
                    {row.tripName} · booked {formatDate(row.createdAt.slice(0, 10))}
                  </p>
                </div>
                <span className="flex flex-wrap gap-2">
                  <StatusChip kind="booking" status={bookingStatus(row.status, row.permission)} />
                  {isActive ? <Chip tone={payment.tone}>{payment.label}</Chip> : null}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
