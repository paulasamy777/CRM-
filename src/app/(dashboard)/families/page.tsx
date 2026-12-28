import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Families" };

export default async function FamiliesPage() {
  await requirePermission("families.view");
  return <PageHeader title="Families" />;
}
