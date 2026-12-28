import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = { title: "Bookings" };

export default function BookingsPage() {
  return <PageHeader title="Bookings" />;
}
