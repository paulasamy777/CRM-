import type { Metadata } from "next";
import { InstallmentsScreen } from "@/features/payments/InstallmentsScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage() {
  await requirePermission("payments.view");
  return <InstallmentsScreen />;
}
