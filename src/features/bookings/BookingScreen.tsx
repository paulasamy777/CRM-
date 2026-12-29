"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Ellipsis, Link2, Send, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useExport } from "@/components/data-table";
import { ErrorState, Loading, Skeleton } from "@/components/feedback";
import { RecordPaymentDialog } from "@/components/payments/RecordPaymentDialog";
import { WaiveDialog } from "@/components/payments/WaiveDialog";
import { useBookingSaved, useMoneyChanged } from "@/components/payments/useBookingSaved";
import { ReminderDialog } from "@/components/reminders/ReminderDialog";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { StatusChip } from "@/components/status/StatusChip";
import { bookingStatus } from "@/lib/statuses";
import { Button, IconButton, Menu, MenuItem, ReasonDialog, Select, toast } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { BookingAction, BookingDetail, Installment } from "@/lib/api/schemas/booking";
import type { ReminderInput } from "@/lib/api/schemas/reminder";
import { useCan } from "@/lib/auth/Can";
import { formatDateRange, formatDateTime } from "@/lib/dates";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { DocumentsCard } from "./DocumentsCard";
import { InstallmentsCard } from "./InstallmentsCard";
import { NotesCard } from "./NotesCard";
import { HealthCard, PeopleCard, TravellerCard } from "./PeopleCards";
import { SummaryCard, TripDayCard } from "./SummaryCards";

const back = { href: routes.bookings, label: "Bookings" };

export function BookingScreen({ id }: { id: string }) {
  const query = useQuery({ queryKey: queryKeys.bookings.detail(id), queryFn: ({ signal }) => api.bookings.get(id, signal), staleTime: 60_000 });
  if (query.isPending || query.isError) {
    return (
      <>
        <PageHeader title="Booking" back={back} />
        <PageBody>
          {query.isError ? (
            <ErrorState error={query.error} onRetry={() => query.refetch()} what="this booking" />
          ) : (
            <Loading className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <Skeleton className="h-96" />
              <Skeleton className="h-72" />
            </Loading>
          )}
        </PageBody>
      </>
    );
  }
  return <Loaded booking={query.data} onReload={() => query.refetch()} />;
}

type Open = "record" | "hold" | "cancel" | { waive: Installment } | { remind: ReminderInput["kind"] } | null;

function Loaded({ booking, onReload }: { booking: BookingDetail; onReload: () => void }) {
  const [open, setOpen] = useState<Open>(null);
  const canExport = useCan("exports.run");
  const canSeeTrip = useCan("trips.view");
  const canSeePayments = useCan("payments.view");
  const runExport = useExport();
  const { id, code, trip, traveller, slip } = booking;
  const can = (action: BookingAction) => booking.allowedActions.includes(action);
  const next = booking.installments.find((item) => item.status !== "paid");
  const close = () => setOpen(null);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(slip.guardianLink!);
      toast.success("Guardian link copied");
    } catch {
      toast.error("The browser did not allow copying.");
    }
  };

  return (
    <>
      <PageHeader
        back={back}
        title={
          <>
            {traveller.name} <span className="font-normal text-muted">· {code}</span>
          </>
        }
        badge={
          <>
            <StatusChip kind="booking" status={bookingStatus(booking.status, booking.permission)} />
            {next?.status === "overdue" && booking.status === "confirmed" ? <StatusChip kind="installment" status="overdue" /> : null}
          </>
        }
        description={
          <>
            {canSeeTrip ? (
              <Link href={routes.trip(trip.id)} prefetch={false} className="underline decoration-line underline-offset-4 hover:decoration-current">
                {trip.name}
              </Link>
            ) : (
              trip.name
            )}
            {` · ${formatDateRange(trip.startDate, trip.endDate)}`}
            {trip.schoolName ? ` · ${trip.schoolName}` : ""}
          </>
        }
        actions={
          <>
            {can("record_payment") && next ? (
              <Button variant="primary" icon={<Wallet />} onClick={() => setOpen("record")}>
                Record payment
              </Button>
            ) : null}
            {slip.guardianLink || canExport || can("remind_payment") || can("extend_hold") || can("cancel") ? (
              <Menu
                trigger={
                  <IconButton label="More actions" variant="outline" size="md">
                    <Ellipsis />
                  </IconButton>
                }
              >
                {can("remind_payment") ? (
                  <MenuItem onSelect={() => setOpen({ remind: "payment" })}>
                    <Send />
                    Send payment reminder
                  </MenuItem>
                ) : null}
                {slip.guardianLink ? (
                  <MenuItem onSelect={copyLink}>
                    <Link2 />
                    Copy guardian link
                  </MenuItem>
                ) : null}
                {can("extend_hold") ? <MenuItem onSelect={() => setOpen("hold")}>Extend the hold</MenuItem> : null}
                {canExport ? <MenuItem onSelect={() => runExport.mutate({ kind: "bookings", format: "pdf", params: {}, target: { ids: [id] } })}>Export as PDF</MenuItem> : null}
                {canExport && canSeePayments && booking.installments.some((item) => item.status === "paid") ? <MenuItem onSelect={() => runExport.mutate({ kind: "receipt", format: "pdf", params: {}, target: { ids: [id] } })}>Receipt</MenuItem> : null}
                {can("cancel") && !booking.cancellationId ? (
                  <MenuItem danger onSelect={() => setOpen("cancel")}>
                    Cancel booking
                  </MenuItem>
                ) : null}
              </Menu>
            ) : null}
          </>
        }
      />
      <PageBody className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {/* On a phone the summary comes right under the header (design 10.1). */}
        <aside className="flex min-w-0 flex-col gap-6 lg:order-2">
          <SummaryCard booking={booking} onExtend={can("extend_hold") ? () => setOpen("hold") : undefined} />
          <div className="max-lg:hidden">
            <TripDayCard booking={booking} />
          </div>
        </aside>
        <div className="flex min-w-0 flex-col gap-6">
          <InstallmentsCard booking={booking} onWaive={can("waive_late_fee") ? (item) => setOpen({ waive: item }) : undefined} />
          <DocumentsCard booking={booking} onRemind={can("remind_document") ? () => setOpen({ remind: "document" }) : undefined} />
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <TravellerCard booking={booking} onReload={onReload} />
            <PeopleCard booking={booking} onReload={onReload} />
          </div>
          <HealthCard booking={booking} />
          <div className="lg:hidden">
            <TripDayCard booking={booking} />
          </div>
          <NotesCard booking={booking} />
        </div>
      </PageBody>

      {open === "record" && next ? <RecordPaymentDialog bookingId={id} name={traveller.name} installment={next} onClose={close} /> : null}
      {open === "hold" ? <HoldDialog booking={booking} onClose={close} /> : null}
      {open === "cancel" ? <CancelDialog booking={booking} onClose={close} /> : null}
      {open && typeof open === "object" && "waive" in open ? <WaiveDialog bookingId={id} name={traveller.name} installment={open.waive} onClose={close} /> : null}
      <ReminderDialog input={open && typeof open === "object" && "remind" in open ? { kind: open.remind, target: { ids: [id] } } : null} onClose={close} />
    </>
  );
}

/** Opens the same request a family opens, so every refund goes through one review (design 10.4). */
function CancelDialog({ booking, onClose }: { booking: BookingDetail; onClose: () => void }) {
  const router = useRouter();
  const changed = useMoneyChanged();
  const start = useMutation({
    mutationFn: (reason: string) => api.cancellations.open(booking.id, reason),
    onSuccess: ({ id }) => {
      changed();
      router.push(routes.cancellation(id));
    },
  });
  return (
    <ReasonDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Cancel this booking"
      description="Next you see what was paid and pick the refund. Nothing is cancelled before that."
      confirmLabel="Continue"
      pending={start.isPending || start.isSuccess}
      error={start.isError ? getErrorMessage(start.error) : undefined}
      onConfirm={(reason) => start.mutate(reason)}
    />
  );
}

function HoldDialog({ booking, onClose }: { booking: BookingDetail; onClose: () => void }) {
  const saved = useBookingSaved();
  const [hours, setHours] = useState("24");
  const extend = useMutation({
    mutationFn: (reason: string) => api.bookings.extendHold(booking.id, { version: booking.version, hours: Number(hours), reason }),
    onSuccess: (next) => {
      saved(next);
      toast.success("Hold extended");
      onClose();
    },
  });
  return (
    <ReasonDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Extend the hold"
      description={booking.holdExpiresAt ? `The seat is kept until ${formatDateTime(booking.holdExpiresAt)}.` : undefined}
      confirmLabel="Extend"
      pending={extend.isPending}
      error={extend.isError ? getErrorMessage(extend.error) : undefined}
      onConfirm={(reason) => extend.mutate(reason)}
    >
      <Select
        label="Add"
        value={hours}
        onChange={(event) => setHours(event.target.value)}
        options={[
          { value: "12", label: "12 hours" },
          { value: "24", label: "24 hours" },
          { value: "48", label: "48 hours" },
        ]}
      />
    </ReasonDialog>
  );
}
