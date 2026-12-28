import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Buses" };

export default async function BusesPage() {
  await requirePermission("logistics.view");
  return <PageHeader title="Buses" />;
}
