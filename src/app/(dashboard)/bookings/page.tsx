import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Bookings" };

export default async function BookingsPage() {
  await requirePermission("bookings.view");
  return <PageHeader title="Bookings" />;
}
