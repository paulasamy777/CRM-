import type { Metadata } from "next";
import { BookingsScreen } from "@/features/bookings/BookingsScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Bookings" };

export default async function BookingsPage() {
  await requirePermission("bookings.view");
  return <BookingsScreen />;
}
