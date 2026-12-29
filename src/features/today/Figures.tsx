"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CircleAlert, HandCoins, Ticket, Wallet } from "lucide-react";
import { AreaPlot, BarPlot, ChartCard, Legend, StatCard } from "@/components/charts";
import { useDateRange } from "@/components/date-range";
import { ErrorState, Skeleton } from "@/components/feedback";
import { api } from "@/lib/api";
import type { Overview } from "@/lib/api/schemas/overview";
import { formatDate, formatShortDate } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { queryKeys } from "@/lib/query/keys";
import { rangeLabel } from "@/lib/range";
import { routes } from "@/lib/routes";

function useFigures() {
  const { params } = useDateRange();
  return useQuery({
    queryKey: queryKeys.overview.figures(params),
    queryFn: ({ signal }) => api.overview.get(params, signal),
    placeholderData: keepPreviousData,
  });
}

/** Above the tasks. All of them follow the date filter except what needs attention now (DSH-23). */
export function Kpis() {
  const { data, isError } = useFigures();
  // The charts below show the error and the way to try again.
  if (isError) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Bookings" icon={<Ticket />} value={data?.bookings} href={routes.bookings} />
      <StatCard label="Collected" icon={<HandCoins />} value={data?.collected} format={formatEgp} href={routes.payments} />
      <StatCard label="Outstanding" icon={<Wallet />} value={data?.outstanding} format={formatEgp} href={routes.payments} />
      <StatCard label="Needs attention" icon={<CircleAlert />} value={data?.needsAttention} />
    </div>
  );
}

const STATUSES = [
  { key: "confirmed", label: "Confirmed", color: "bg-chart-good" },
  { key: "held", label: "Held", color: "bg-chart-warning" },
  { key: "cancelled", label: "Cancelled", color: "bg-chart-2" },
  { key: "expired", label: "Expired", color: "bg-chart-off" },
] as const;

const month = new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
const formatMonth = (date: string) => month.format(new Date(date));
const pounds = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const formatPounds = (amount: number) => pounds.format(amount / 100);

export function Charts() {
  const { range } = useDateRange();
  const query = useFigures();
  if (query.isPending) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-80" />
        <Skeleton className="h-80" />
      </div>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} what="the numbers" />;
  return <ChartGrid data={query.data} period={range ? rangeLabel(range).toLowerCase() : "all time"} />;
}

function ChartGrid({ data, period }: { data: Overview; period: string }) {
  const best = data.bookingsOverTime.reduce((top, point) => (point.count > (top?.count ?? 0) ? point : top), data.bookingsOverTime[0]);
  const total = STATUSES.reduce((sum, status) => sum + data.statuses[status.key], 0);
  const collected = data.moneyByMonth.reduce((sum, item) => sum + item.collected, 0);
  const due = collected + data.moneyByMonth.reduce((sum, item) => sum + item.outstanding, 0);
  const unit = data.bucket === "week" ? "week" : "day";
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard
        title="Bookings over time"
        summary={best?.count ? `${data.bookings} bookings, ${period}. Busiest ${unit}: ${formatDate(best.date)} with ${best.count}.` : `No bookings, ${period}.`}
        table={{ columns: [data.bucket === "week" ? "Week of" : "Day", "Bookings"], rows: data.bookingsOverTime.map((point) => [formatDate(point.date), point.count]) }}
      >
        <AreaPlot data={data.bookingsOverTime} x="date" series={[{ key: "count", label: "Bookings", color: "var(--chart-1)" }]} formatX={formatShortDate} formatValue={String} />
      </ChartCard>
      <ChartCard
        title="Collected and outstanding"
        summary={due ? `${Math.round((collected / due) * 100)}% of the installments due is paid. By month due.` : `Nothing is due, ${period}.`}
        legend={
          <Legend
            items={[
              { label: "Collected", color: "bg-chart-1" },
              { label: "Outstanding", color: "bg-chart-2" },
            ]}
          />
        }
        table={{ columns: ["Month due", "Collected", "Outstanding"], rows: data.moneyByMonth.map((item) => [formatMonth(item.month), formatEgp(item.collected), formatEgp(item.outstanding)]) }}
      >
        <BarPlot
          data={data.moneyByMonth}
          x="month"
          series={[
            { key: "collected", label: "Collected", color: "var(--chart-1)" },
            { key: "outstanding", label: "Outstanding", color: "var(--chart-2)" },
          ]}
          formatX={formatMonth}
          formatValue={formatEgp}
          formatAxis={formatPounds}
        />
      </ChartCard>
      <ChartCard
        title="Booking status"
        className="lg:col-span-2"
        summary={total ? `${Math.round((data.statuses.confirmed / total) * 100)}% of ${total} bookings are confirmed.` : `No bookings, ${period}.`}
        legend={<Legend items={STATUSES.map((status) => ({ label: status.label, color: status.color, value: data.statuses[status.key] }))} />}
        table={{ columns: ["Status", "Bookings"], rows: STATUSES.map((status) => [status.label, data.statuses[status.key]]) }}
      >
        <div className="flex h-3 gap-0.5 overflow-hidden rounded bg-subtle">
          {STATUSES.map((status) =>
            data.statuses[status.key] ? <div key={status.key} title={`${status.label}: ${data.statuses[status.key]}`} className={`min-w-1 ${status.color}`} style={{ flexGrow: data.statuses[status.key], flexBasis: 0 }} /> : null,
          )}
        </div>
      </ChartCard>
    </div>
  );
}
