import type { Metadata } from "next";
import { BookingScreen } from "@/features/bookings/BookingScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Booking" };

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("bookings.view");
  const { id } = await params;
  return <BookingScreen key={id} id={id} />;
}
