import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Rooms" };

export default async function RoomsPage() {
  await requirePermission("logistics.view");
  return <PageHeader title="Rooms" />;
}
