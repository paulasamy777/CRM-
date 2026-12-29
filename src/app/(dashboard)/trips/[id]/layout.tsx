import type { ReactNode } from "react";
import { TripShell } from "@/features/trips/TripShell";
import { requirePermission } from "@/lib/auth/guard";

export default async function TripLayout({ params, children }: { params: Promise<{ id: string }>; children: ReactNode }) {
  await requirePermission("trips.view");
  return <TripShell id={(await params).id}>{children}</TripShell>;
}
