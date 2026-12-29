"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { BarPlot, ChartCard, Legend, StatCard } from "@/components/charts";
import { BarList } from "@/components/charts/BarList";
import { ExportMenu } from "@/components/data-table";
import { DateRangeChip, useDateRange } from "@/components/date-range";
import { EmptyState, ErrorState, Loading, Skeleton } from "@/components/feedback";
import { Card } from "@/components/ui";
import { api } from "@/lib/api";
import type { Report, ReportKind } from "@/lib/api/schemas/report";
import { useCan } from "@/lib/auth/Can";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { queryKeys } from "@/lib/query/keys";
import { rangeLabel } from "@/lib/range";
import { REPORTS, share, type Figure, type ReportSpec } from "@/lib/reports";

const month = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
const formatMonth = (date: string) => month.format(new Date(date));
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const counts = new Intl.NumberFormat("en-US");
const formatterOf = ({ format }: Figure) => (format === "egp" ? formatEgp : counts.format);
const nameOf = (row: Report["rows"][number]) => row.name ?? formatMonth(row.id);

const COLORS = [
  { fill: "var(--chart-1)", dot: "bg-chart-1" },
  { fill: "var(--chart-2)", dot: "bg-chart-2" },
];

export function ReportScreen({ kind }: { kind: ReportKind }) {
  const spec = REPORTS[kind];
  const { range, params } = useDateRange();
  const canExport = useCan("exports.run");
  const query = useQuery({ queryKey: queryKeys.reports(kind, params), queryFn: ({ signal }) => api.reports.get(kind, params, signal), placeholderData: keepPreviousData });
  const period = range ? rangeLabel(range).toLowerCase() : "all time";
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h2>{spec.label}</h2>
            <DateRangeChip />
          </div>
          <p className="text-sm text-muted">{spec.about}</p>
        </div>
        {canExport ? <ExportMenu input={{ kind: `report-${kind}`, params }} /> : null}
      </div>
      {query.isPending ? (
        <Loading className="flex flex-col gap-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-80" />
        </Loading>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} what="this report" />
      ) : query.data.rows.length === 0 ? (
        <Card>
          <EmptyState title="Nothing in this period" description="Pick a longer period to see earlier numbers." />
        </Card>
      ) : (
        <Loaded key={kind} spec={spec} report={query.data} period={period} />
      )}
    </div>
  );
}

function Loaded({ spec, report, period }: { spec: ReportSpec; report: Report; period: string }) {
  const { totals, rows } = report;
  const shown = (figure: Figure) => !figure.optional || figure.key in totals;
  const cards = spec.totals.filter(shown);
  const columns = spec.columns.filter(shown);
  const charted = spec.chart.keys.map((key) => columns.find((column) => column.key === key)!);
  const [first, second] = charted;
  const format = formatterOf(first);
  const valueOf = (row: Report["rows"][number], { key }: Figure) => row.values[key] ?? 0;
  const top = rows.reduce((best, row) => (valueOf(row, first) > valueOf(best, first) ? row : best), rows[0]);
  const total = totals[first.key] ?? 0;
  const summary =
    spec.by === "stage"
      ? `${share(totals.won ?? 0, totals.received ?? 0) ?? "None"} of the requests became a trip, ${period}.`
      : second
        ? `${format(total)} ${first.label.toLowerCase()} and ${format(totals[second.key] ?? 0)} ${second.label.toLowerCase()}, ${period}.`
        : total
          ? `${nameOf(top)} has the most: ${format(valueOf(top, first))}, ${share(valueOf(top, first), total)} of the total.`
          : `None, ${period}.`;
  const numbers = columns.map((column) => ({ column, format: formatterOf(column) }));

  return (
    <>
      <div className={cn("grid gap-3 sm:grid-cols-2", cards.length === 3 ? "xl:grid-cols-3" : "xl:grid-cols-4")}>
        {cards.map((figure) => (
          <StatCard key={figure.key} label={figure.label} value={totals[figure.key] ?? 0} format={formatterOf(figure)} note={noteFor(spec, figure, totals)} />
        ))}
      </div>
      <ChartCard
        title={spec.chart.title}
        summary={summary}
        legend={second ? <Legend items={charted.map((figure, index) => ({ label: figure.label, color: COLORS[index].dot }))} /> : undefined}
        table={{ columns: [spec.first, ...charted.map((figure) => figure.label)], rows: rows.map((row) => [nameOf(row), ...charted.map((figure) => format(valueOf(row, figure)))]) }}
      >
        {spec.by === "month" ? (
          <BarPlot
            data={rows.map((row) => ({ month: row.id, ...Object.fromEntries(charted.map((figure) => [figure.key, valueOf(row, figure)])) }))}
            x="month"
            series={charted.map((figure, index) => ({ key: figure.key, label: figure.label, color: COLORS[index].fill }))}
            formatX={formatMonth}
            formatValue={format}
            formatAxis={(value) => compact.format(first.format === "egp" ? value / 100 : value)}
            height={260}
          />
        ) : (
          <BarList items={rows.map((row) => ({ id: row.id, name: nameOf(row), value: valueOf(row, first) }))} format={format} />
        )}
      </ChartCard>
      <Card className="overflow-hidden">
        {/* A phone scrolls inside this box, never the page. */}
        <div tabIndex={0} role="region" aria-label={`${spec.label}, all numbers`} className="relative overflow-x-auto -outline-offset-2">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-line text-sm text-muted">
                <th scope="col" className="sticky left-0 bg-canvas px-4 py-3 font-normal sm:px-5">
                  {spec.first}
                </th>
                {columns.map((column) => (
                  <th key={column.key} scope="col" className="px-4 py-3 text-right font-normal whitespace-nowrap sm:px-5">
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const href = spec.href?.(row.id);
                return (
                  <tr key={row.id} className="border-b border-line last:border-0">
                    <th scope="row" className="sticky left-0 max-w-44 min-w-32 bg-canvas px-4 py-3 font-medium sm:max-w-none sm:px-5">
                      {href ? (
                        <Link href={href} prefetch={false} className="hover:underline">
                          {nameOf(row)}
                        </Link>
                      ) : (
                        nameOf(row)
                      )}
                    </th>
                    {numbers.map(({ column, format: write }) => (
                      <td key={column.key} className="px-4 py-3 text-right whitespace-nowrap tabular-nums sm:px-5">
                        {write(valueOf(row, column))}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
            {spec.by === "stage" || rows.length < 2 ? null : (
              <tfoot>
                <tr className="border-t border-line font-medium">
                  <th scope="row" className="sticky left-0 bg-canvas px-4 py-3 font-medium sm:px-5">
                    Total
                  </th>
                  {numbers.map(({ column, format: write }) => (
                    <td key={column.key} className="px-4 py-3 text-right whitespace-nowrap tabular-nums sm:px-5">
                      {column.noTotal ? <span className="sr-only">Not added up</span> : write(totals[column.key] ?? 0)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Card>
      <p className="text-sm text-muted">Live numbers, read at {formatTime(report.updatedAt)} Cairo time.</p>
    </>
  );
}

/** The share that makes a total mean something. */
function noteFor(spec: ReportSpec, { key }: Figure, totals: Report["totals"]): string | undefined {
  const of = (whole: string, words: string) => {
    const part = share(totals[key] ?? 0, totals[whole] ?? 0);
    return part ? `${part} ${words}` : undefined;
  };
  if (key === "paid") return of("due", "of what is due");
  if (key === "outstanding" && spec.by !== "month") return "value" in totals ? of("value", "of the total worth") : undefined;
  if (key === "overdue") return of("due", "of what is due");
  if (key === "waived") return of("charged", "of what was charged");
  if (key === "discounted") return of("bookings", "of all bookings");
  if (key === "quoted" || key === "won" || key === "lost") return of("received", "of the requests");
  return undefined;
}
