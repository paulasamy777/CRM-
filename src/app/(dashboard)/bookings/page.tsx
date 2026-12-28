import type { Metadata } from "next";
import { DateRangeChip } from "@/components/date-range";
import { PageBody, PageHeader } from "@/components/shell/PageHeader";
import { BookingsTable } from "@/features/bookings/BookingsTable";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Bookings" };

export default async function BookingsPage() {
  await requirePermission("bookings.view");
  return (
    <>
      <PageHeader title="Bookings" badge={<DateRangeChip />} />
      <PageBody>
        <BookingsTable />
      </PageBody>
    </>
  );
}
