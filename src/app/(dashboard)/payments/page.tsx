import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage() {
  await requirePermission("payments.view");
  return <PageHeader title="Payments" />;
}
