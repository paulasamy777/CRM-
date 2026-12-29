"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, ExternalLink, Eye } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { StatusChip } from "@/components/status/StatusChip";
import { Button, Menu, MenuItem, Sheet } from "@/components/ui";
import { buttonClasses } from "@/components/ui/Button";
import { api } from "@/lib/api";
import type { TripDetail, TripSection } from "@/lib/api/schemas/trip";
import { cn } from "@/lib/cn";
import { formatDateRange } from "@/lib/dates";
import { leave } from "@/lib/leave";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { SECTIONS, sectionLabel } from "./sections";
import { MissingList } from "./MissingList";
import { TripPreview } from "./TripPreview";
import { TripStatusActions } from "./TripStatusActions";
import { TripContext } from "./useTrip";

const back = { href: routes.trips, label: "Trips" };

/** Everything around a section: title, steps and the preview. It stays in place while the section changes. */
export function TripShell({ id, children }: { id: string; children: ReactNode }) {
  const query = useQuery({ queryKey: queryKeys.trips.detail(id), queryFn: ({ signal }) => api.trips.get(id, signal), staleTime: 60_000 });
  if (query.isPending || query.isError) {
    return (
      <>
        <PageHeader title="Trip" back={back} />
        <PageBody>
          {query.isError ? (
            <ErrorState error={query.error} onRetry={() => query.refetch()} what="this trip" />
          ) : (
            <Loading className="grid gap-8 lg:grid-cols-[11rem_minmax(0,1fr)]">
              <Skeleton className="h-72 max-lg:hidden" />
              <Skeleton className="h-96" />
            </Loading>
          )}
        </PageBody>
      </>
    );
  }
  return (
    <Loaded trip={query.data} reload={() => query.refetch()}>
      {children}
    </Loaded>
  );
}

function Loaded({ trip, reload, children }: { trip: TripDetail; reload: () => void; children: ReactNode }) {
  const { section } = useParams<{ section: TripSection }>();
  const [previewing, setPreviewing] = useState(false);
  const { basics, status, visibility, missing, siteUrl } = trip;
  return (
    <TripContext value={{ trip, reload }}>
      <PageHeader
        back={back}
        title={basics.name}
        badge={<StatusChip kind="trip" status={status} />}
        description={[formatDateRange(basics.startDate, basics.endDate), visibility.school?.name].filter(Boolean).join(" · ")}
        actions={
          <>
            <Button className="xl:hidden" icon={<Eye />} onClick={() => setPreviewing(true)}>
              Preview
            </Button>
            {siteUrl ? (
              <a href={siteUrl} target="_blank" rel="noopener noreferrer" className={cn(buttonClasses(), "hover:bg-subtle")}>
                <ExternalLink aria-hidden="true" />
                View on site
              </a>
            ) : null}
            <TripStatusActions trip={trip} />
          </>
        }
      />
      <PageBody>
        {status === "published" && missing.length ? (
          <div role="alert" className="mb-6 rounded-control border border-warning-line bg-warning-bg p-3">
            <p className="font-medium text-warning">This trip is on the site, but something no longer fits</p>
            <MissingList trip={trip} />
          </div>
        ) : null}
        <div className="grid items-start gap-x-8 gap-y-5 lg:grid-cols-[11.5rem_minmax(0,1fr)] xl:grid-cols-[11.5rem_minmax(0,1fr)_17rem]">
          <SectionMenu trip={trip} active={section} />
          <nav aria-label="Trip sections" className="sticky top-6 max-lg:hidden">
            <ol className="flex flex-col gap-1">
              {SECTIONS.map(({ key, label }, index) => {
                const isActive = key === section;
                const isDone = !missing.some((item) => item.section === key);
                return (
                  <li key={key}>
                    <Link href={routes.trip(trip.id, key)} aria-current={isActive ? "page" : undefined} className="flex min-h-10 items-center gap-3 rounded-control px-2.5 text-muted hover:bg-panel aria-[current=page]:bg-subtle aria-[current=page]:font-medium aria-[current=page]:text-text">
                      <Step index={index} isActive={isActive} isDone={isDone} />
                      {label}
                      <span className="sr-only">{isDone ? ", complete" : ", not finished"}</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </nav>
          <div className="max-w-3xl min-w-0">{children}</div>
          <aside aria-label="Preview" className="sticky top-6 max-xl:hidden">
            <TripPreview trip={trip} />
          </aside>
        </div>
      </PageBody>
      <Sheet open={previewing} onOpenChange={setPreviewing} title="Preview">
        <TripPreview trip={trip} />
      </Sheet>
    </TripContext>
  );
}

function Step({ index, isActive, isDone }: { index: number; isActive: boolean; isDone: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-medium",
        isActive ? "bg-strong text-on-strong" : isDone ? "bg-success-bg text-success" : "border border-control-line text-muted",
      )}
    >
      {isDone && !isActive ? <Check className="size-3" strokeWidth={3} /> : index + 1}
    </span>
  );
}

/** Under 1024 px the steps become a menu (design 9.5). */
function SectionMenu({ trip, active }: { trip: TripDetail; active: TripSection }) {
  const router = useRouter();
  return (
    <div className="lg:hidden">
      <Menu
        align="start"
        trigger={
          <Button className="w-full justify-between sm:w-72">
            {`${SECTIONS.findIndex((item) => item.key === active) + 1}. ${sectionLabel(active)}`}
            <ChevronDown aria-hidden="true" />
          </Button>
        }
      >
        {SECTIONS.map(({ key, label }, index) => (
          <MenuItem key={key} onSelect={() => leave(() => router.push(routes.trip(trip.id, key)))}>
            <Step index={index} isActive={key === active} isDone={!trip.missing.some((item) => item.section === key)} />
            {label}
          </MenuItem>
        ))}
      </Menu>
    </div>
  );
}
