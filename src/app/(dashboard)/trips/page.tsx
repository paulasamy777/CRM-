import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Trips" };

export default async function TripsPage() {
  await requirePermission("trips.view");
  return <PageHeader title="Trips" />;
}
