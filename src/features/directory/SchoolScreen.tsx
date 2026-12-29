"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CopyButton } from "@/components/CopyButton";
import { DetailList } from "@/components/DetailList";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { StatusChip } from "@/components/status/StatusChip";
import { Button, Card, CardHeader, toast } from "@/components/ui";
import { api } from "@/lib/api";
import type { SchoolDetail, SchoolInput } from "@/lib/api/schemas/directory";
import { useCan } from "@/lib/auth/Can";
import { formatDateRange } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { BookingsCard } from "./BookingsCard";
import { CoordinatorDialog, SchoolDialog } from "./SchoolDialog";

const back = { href: routes.schools, label: "Schools" };

export function SchoolScreen({ id }: { id: string }) {
  const query = useQuery({ queryKey: queryKeys.directory.school(id), queryFn: ({ signal }) => api.directory.school(id, signal), staleTime: 60_000 });
  if (query.isPending || query.isError)
    return (
      <>
        <PageHeader title="School" back={back} />
        <PageBody>
          {query.isError ? (
            <ErrorState error={query.error} onRetry={() => query.refetch()} what="this school" />
          ) : (
            <Loading>
              <Skeleton className="h-96" />
            </Loading>
          )}
        </PageBody>
      </>
    );
  return <Loaded school={query.data} />;
}

/** The index of a coordinator, or -1 for a new one. */
type Open = "details" | { coordinator: number } | null;

function Loaded({ school }: { school: SchoolDetail }) {
  const { id, name, code, coordinators, trips, canEdit, version } = school;
  const queryClient = useQueryClient();
  const canOpenTrip = useCan("trips.view");
  const [open, setOpen] = useState<Open>(null);
  const save = useMutation({
    mutationFn: (values: Partial<SchoolInput>) => api.directory.saveSchool(id, { version, ...values }),
    onSuccess: (next) => {
      queryClient.setQueryData(queryKeys.directory.school(id), next);
      void queryClient.invalidateQueries({ queryKey: queryKeys.directory.all, predicate: ({ queryKey }) => queryKey[1] === "schools" });
      for (const queryKey of [queryKeys.trips.all, queryKeys.bookings.all]) void queryClient.invalidateQueries({ queryKey });
      toast.success("Saved");
      setOpen(null);
    },
  });
  const close = () => {
    save.reset();
    setOpen(null);
  };
  const index = open && typeof open === "object" ? open.coordinator : null;

  return (
    <>
      <PageHeader
        title={name}
        back={back}
        actions={
          canEdit ? (
            <Button onClick={() => setOpen("details")}>
              Edit<span className="sr-only"> school details</span>
            </Button>
          ) : null
        }
      />
      <PageBody className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <aside className="flex min-w-0 flex-col gap-6 lg:order-2">
          <Card className="p-4 sm:p-5">
            <h2 className="sr-only">Details</h2>
            <p className="text-muted">School code</p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-xl font-medium break-all">{code}</span>
              <CopyButton text={code} label="Copy code" />
            </div>
          </Card>
          <Card>
            <CardHeader
              title="Coordinators"
              actions={
                canEdit ? (
                  <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => setOpen({ coordinator: -1 })}>
                    Add<span className="sr-only"> coordinator</span>
                  </Button>
                ) : null
              }
            />
            {coordinators.length ? (
              <ul className="divide-y divide-line">
                {coordinators.map((person, i) => (
                  <li key={person.email} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{person.name}</p>
                      <p className="text-sm break-words text-muted">
                        <a href={`mailto:${person.email}`} className="hover:underline">
                          {person.email}
                        </a>
                      </p>
                      <p className="text-sm text-muted">
                        <a href={`tel:${person.phone}`} className="hover:underline">
                          {formatPhone(person.phone)}
                        </a>
                      </p>
                    </div>
                    {canEdit ? (
                      <Button size="sm" variant="ghost" onClick={() => setOpen({ coordinator: i })}>
                        Edit<span className="sr-only"> {person.name}</span>
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-4 text-muted sm:px-5">Nobody yet.</p>
            )}
          </Card>
        </aside>
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader title={`Trips (${trips.length})`} />
            {trips.length ? (
              <ul className="divide-y divide-line">
                {trips.map((trip) => (
                  <li key={trip.id} className="px-4 py-3.5 sm:px-5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {canOpenTrip ? (
                        <Link href={routes.trip(trip.id)} prefetch={false} className="font-medium hover:underline">
                          {trip.name}
                        </Link>
                      ) : (
                        <span className="font-medium">{trip.name}</span>
                      )}
                      <StatusChip kind="trip" status={trip.status} />
                    </div>
                    <DetailList
                      className="mt-1 text-sm [&>div]:border-0 [&>div]:py-1"
                      narrow
                      rows={[
                        { label: "Dates", value: formatDateRange(trip.startDate, trip.endDate) },
                        { label: "Seats", value: trip.seats ? `${trip.seatsBooked} of ${trip.seats} booked` : null },
                        {
                          label: "Private link",
                          value: trip.privateLink ? (
                            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span className="min-w-0 break-all">{trip.privateLink}</span>
                              <CopyButton text={trip.privateLink} label="Copy link" />
                            </span>
                          ) : null,
                        },
                      ]}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-4 text-muted sm:px-5">No trips for this school yet. Pick the school under Who can book in a trip.</p>
            )}
          </Card>
          <BookingsCard filters={{ school: [id] }} allHref={`${routes.bookings}?school=${id}`} />
        </div>
      </PageBody>
      {open === "details" ? <SchoolDialog title="School details" confirmLabel="Save" values={{ name, code }} pending={save.isPending} error={save.error} onClose={close} onSave={(values) => save.mutate(values)} /> : null}
      {index !== null ? (
        <CoordinatorDialog
          key={index}
          coordinator={coordinators[index] ?? null}
          pending={save.isPending}
          error={save.error}
          onClose={close}
          onSave={(person) => save.mutate({ coordinators: index < 0 ? [...coordinators, person] : coordinators.map((item, i) => (i === index ? person : item)) })}
          onRemove={index < 0 ? undefined : () => save.mutate({ coordinators: coordinators.filter((_, i) => i !== index) })}
        />
      ) : null}
    </>
  );
}
