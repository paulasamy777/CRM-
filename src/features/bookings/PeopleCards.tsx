"use client";

import { useMutation } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { DetailList } from "@/components/DetailList";
import { FieldsDialog, required, type FieldSpec } from "@/components/FieldsDialog";
import { useBookingSaved } from "@/components/payments/useBookingSaved";
import { Button, Card, CardHeader, toast } from "@/components/ui";
import { api, getErrorMessage, isApiError } from "@/lib/api";
import type { BookingDetail, BookingEdit } from "@/lib/api/schemas/booking";
import { useCan } from "@/lib/auth/Can";
import { cn } from "@/lib/cn";
import { cairoDate, formatDate } from "@/lib/dates";
import { formatPhone, parseEgyptianMobile } from "@/lib/phone";
import { routes } from "@/lib/routes";

type Section = "traveller" | "emergency" | "guardian" | "health";

/** The Edit button of a card, with its dialog. */
function EditButton({ booking, section, title, fields, values, onReload }: { booking: BookingDetail; section: Section; title: string; fields: readonly FieldSpec[]; values: Record<string, string>; onReload?: () => void }) {
  const [open, setOpen] = useState(false);
  const saved = useBookingSaved();
  const save = useMutation({
    mutationFn: ({ changes, reason }: { changes: Record<string, string>; reason: string }) => {
      const phone = changes.phone ? { phone: parseEgyptianMobile(changes.phone) ?? changes.phone } : {};
      return api.bookings.edit(booking.id, { version: booking.version, reason, [section]: { ...changes, ...phone } } as BookingEdit);
    },
    onSuccess: (next) => {
      saved(next);
      toast.success("Saved");
      setOpen(false);
    },
    onError: (error) => isApiError(error) && error.status === 409 && onReload?.(),
  });
  if (!booking.allowedActions.includes("edit")) return null;
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        Edit<span className="sr-only"> {title.toLowerCase()}</span>
      </Button>
      {open ? (
        <FieldsDialog
          title={title}
          fields={fields}
          values={values}
          pending={save.isPending}
          error={save.isError ? getErrorMessage(save.error) : undefined}
          onClose={() => {
            save.reset();
            setOpen(false);
          }}
          onSave={(changes, reason) => save.mutate({ changes, reason })}
        />
      ) : null}
    </>
  );
}

const phoneField: FieldSpec = { name: "phone", label: "Mobile", type: "tel", check: (value) => (parseEgyptianMobile(value) ? undefined : "Enter an Egyptian mobile number, such as 0100 123 4567") };
const nameField: FieldSpec = { name: "name", label: "Name", check: required("Write the name") };

const PhoneLink = ({ phone }: { phone: string }) => (
  <a href={`tel:${phone}`} className="hover:underline">
    {formatPhone(phone)}
  </a>
);

export function TravellerCard({ booking, onReload }: { booking: BookingDetail; onReload: () => void }) {
  const { traveller } = booking;
  return (
    <Card>
      <CardHeader
        title="Traveller"
        actions={
          <EditButton
            booking={booking}
            section="traveller"
            title="Traveller details"
            onReload={onReload}
            values={{ name: traveller.name, dateOfBirth: traveller.dateOfBirth, gender: traveller.gender, nationality: traveller.nationality, idNumber: traveller.idNumber, grade: traveller.grade ?? "", email: traveller.email }}
            fields={[
              nameField,
              { name: "dateOfBirth", label: "Date of birth", type: "date", check: (value) => (!value ? "Pick the date" : value > cairoDate() ? "This day has not come yet" : undefined) },
              { name: "gender", label: "Gender", options: [{ value: "female", label: "Female" }, { value: "male", label: "Male" }] },
              { name: "nationality", label: "Nationality", check: required("Write the nationality") },
              { name: "idNumber", label: "ID or passport number", check: required("Write the number") },
              { name: "grade", label: "Grade" },
              { name: "email", label: "Email", type: "email" },
            ]}
          />
        }
      />
      <DetailList
        narrow
        className="px-4 sm:px-5"
        rows={[
          { label: "Name", value: traveller.name },
          { label: "Date of birth", value: formatDate(traveller.dateOfBirth) },
          { label: "Gender", value: traveller.gender === "female" ? "Female" : "Male" },
          { label: "Nationality", value: traveller.nationality },
          { label: "ID number", value: traveller.idNumber },
          { label: "Grade", value: traveller.grade },
          { label: "Email", value: traveller.email },
        ]}
      />
    </Card>
  );
}

const Person = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <div className="px-4 py-3.5 sm:px-5">
    <div className="flex min-h-8 items-center justify-between gap-3">
      <h3 className="text-sm text-muted">{title}</h3>
      {action}
    </div>
    {children}
  </div>
);

export function PeopleCard({ booking, onReload }: { booking: BookingDetail; onReload: () => void }) {
  const { booker, guardian, emergency } = booking;
  const canOpenFamily = useCan("families.view");
  return (
    <Card>
      <CardHeader title="Booker and guardian" />
      <div className="divide-y divide-line">
        <Person title="Booked by">
          <p className="font-medium">
            {canOpenFamily ? (
              <Link href={routes.family(booker.familyId)} prefetch={false} className="hover:underline">
                {booker.name}
              </Link>
            ) : (
              booker.name
            )}
          </p>
          <p>
            <PhoneLink phone={booker.phone} />
          </p>
          <p className="break-all text-muted">{booker.email}</p>
        </Person>
        {guardian ? (
          <Person title="Guardian" action={<EditButton booking={booking} section="guardian" title="Guardian" values={{ ...guardian }} fields={[nameField, phoneField]} onReload={onReload} />}>
            <p className="font-medium">{guardian.name}</p>
            <PhoneLink phone={guardian.phone} />
          </Person>
        ) : null}
        <Person title="Emergency contact" action={<EditButton booking={booking} section="emergency" title="Emergency contact" values={{ ...emergency }} fields={[nameField, phoneField]} onReload={onReload} />}>
          <p className="font-medium">{emergency.name}</p>
          <PhoneLink phone={emergency.phone} />
        </Person>
      </div>
    </Card>
  );
}

/** Closed at first, so nobody passing the screen reads it (design 10.1). */
export function HealthCard({ booking }: { booking: BookingDetail }) {
  const [open, setOpen] = useState(false);
  const { health } = booking;
  const id = `health-${booking.id}`;
  return (
    <Card>
      <h2>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="-outline-offset-2 flex min-h-14 w-full items-center justify-between gap-3 rounded-card px-4 text-left hover:bg-panel sm:px-5">
          Health and food needs
          <span className="flex items-center gap-1.5 text-sm font-normal text-muted">
            Private
            <ChevronRight aria-hidden="true" className={cn("size-4 transition-transform duration-150", open && "rotate-90")} />
          </span>
        </button>
      </h2>
      {open ? (
        <div id={id} className="border-t border-line px-4 pb-3 sm:px-5">
          <DetailList
            rows={[
              { label: "Medical notes", value: health.medical || "None" },
              { label: "Food needs", value: health.dietary || "None" },
              { label: "Special requests", value: health.requests || "None" },
            ]}
          />
          <EditButton
            booking={booking}
            section="health"
            title="Health and food needs"
            values={{ ...health }}
            fields={[
              { name: "medical", label: "Medical notes", type: "textarea" },
              { name: "dietary", label: "Food needs" },
              { name: "requests", label: "Special requests", type: "textarea" },
            ]}
          />
        </div>
      ) : null}
    </Card>
  );
}
