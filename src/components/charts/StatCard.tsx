import Link from "next/link";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/feedback";
import { Card } from "@/components/ui";
import { CountUp } from "./CountUp";

/** One number. The text gets smaller with the card, so a long amount is never cut off (DSH-21). */
export function StatCard({ label, icon, value, format = String, note, href }: { label: string; icon?: ReactNode; value: number | undefined; format?: (value: number) => string; note?: ReactNode; href?: string }) {
  const body = (
    <Card className="@container flex h-full flex-col gap-3 p-4 transition-colors duration-150 group-hover:border-input-line">
      <span className="flex items-center gap-2.5 text-muted">
        {icon ? <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line [&_svg]:size-4">{icon}</span> : null}
        {label}
      </span>
      <span className="text-[clamp(1.25rem,13cqi,2.25rem)] leading-tight font-semibold tracking-tight whitespace-nowrap tabular-nums">
        {value === undefined ? <Skeleton className="h-9 w-3/5" /> : <CountUp value={value} format={format} />}
      </span>
      {note ? <span className="text-sm text-muted">{note}</span> : null}
    </Card>
  );
  return href ? (
    <Link href={href} className="group block rounded-card">
      {body}
    </Link>
  ) : (
    body
  );
}
