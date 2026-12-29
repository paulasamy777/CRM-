"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DetailList } from "@/components/DetailList";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { FieldsDialog, required } from "@/components/FieldsDialog";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { Button, Card, CardHeader, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { FamilyDetail } from "@/lib/api/schemas/directory";
import { formatDate } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import { formatPhone, parseEgyptianMobile } from "@/lib/phone";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { BookingsCard } from "./BookingsCard";

const back = { href: routes.families, label: "Families" };

export function FamilyScreen({ id }: { id: string }) {
  const query = useQuery({ queryKey: queryKeys.directory.family(id), queryFn: ({ signal }) => api.directory.family(id, signal), staleTime: 60_000 });
  if (query.isPending || query.isError)
    return (
      <>
        <PageHeader title="Family" back={back} />
        <PageBody>
          {query.isError ? (
            <ErrorState error={query.error} onRetry={() => query.refetch()} what="this family" />
          ) : (
            <Loading>
              <Skeleton className="h-96" />
            </Loading>
          )}
        </PageBody>
      </>
    );
  return <Loaded family={query.data} />;
}

function Loaded({ family }: { family: FamilyDetail }) {
  const { id, name, email, phone, createdAt, travellers, paid, outstanding } = family;
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const save = useMutation({
    mutationFn: ({ values, reason }: { values: Record<string, string>; reason: string }) => api.directory.saveFamily(id, { version: family.version, name: values.name, phone: parseEgyptianMobile(values.phone)!, reason }),
    onSuccess: (next) => {
      queryClient.setQueryData(queryKeys.directory.family(id), next);
      void queryClient.invalidateQueries({ queryKey: queryKeys.directory.all, predicate: ({ queryKey }) => queryKey[1] === "families" });
      void queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all });
      toast.success("Saved");
      setEditing(false);
    },
  });
  return (
    <>
      <PageHeader title={name} back={back} description={`With TripIt since ${formatDate(createdAt.slice(0, 10))}`} />
      <PageBody className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <aside className="flex min-w-0 flex-col gap-6 lg:order-2">
          <Card>
            <CardHeader
              title="Account"
              actions={
                family.canEdit ? (
                  <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
                    Edit<span className="sr-only"> account</span>
                  </Button>
                ) : null
              }
            />
            <DetailList
              narrow
              className="px-4 sm:px-5"
              rows={[
                { label: "Name", value: name },
                { label: "Mobile", value: <a href={`tel:${phone}`} className="hover:underline">{formatPhone(phone)}</a> },
                { label: "Email", value: <a href={`mailto:${email}`} className="hover:underline">{email}</a> },
                { label: "Paid", value: formatEgp(paid) },
                { label: "Left to pay", value: outstanding ? formatEgp(outstanding) : "Nothing" },
              ]}
            />
          </Card>
        </aside>
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader title={`Travellers (${travellers.length})`} />
            {travellers.length ? (
              <ul className="divide-y divide-line">
                {travellers.map((person) => (
                  <li key={`${person.name}-${person.dateOfBirth}`} className="px-4 py-3 sm:px-5">
                    <p className="font-medium">{person.name}</p>
                    <p className="text-sm text-muted">
                      {[`Born ${formatDate(person.dateOfBirth)}`, person.gender === "female" ? "Female" : "Male", person.nationality, person.grade, person.schoolName].filter(Boolean).join(" · ")}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-4 text-muted sm:px-5">Nobody has been booked yet.</p>
            )}
          </Card>
          <BookingsCard filters={{ family: [id] }} />
        </div>
      </PageBody>
      {editing ? (
        <FieldsDialog
          title="Account"
          fields={[
            { name: "name", label: "Name", check: required("Write the name") },
            { name: "phone", label: "Mobile", type: "tel", check: (value) => (parseEgyptianMobile(value) ? undefined : "Enter an Egyptian mobile number, such as 0100 123 4567") },
          ]}
          values={{ name, phone: formatPhone(phone) }}
          pending={save.isPending}
          error={save.isError ? getErrorMessage(save.error) : undefined}
          onClose={() => {
            save.reset();
            setEditing(false);
          }}
          onSave={(values, reason) => save.mutate({ values, reason })}
        />
      ) : null}
    </>
  );
}
