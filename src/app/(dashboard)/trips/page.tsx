import type { Metadata } from "next";
import { TripsScreen } from "@/features/trips/TripsScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Trips" };

export default async function TripsPage() {
  await requirePermission("trips.view");
  return <TripsScreen />;
}
