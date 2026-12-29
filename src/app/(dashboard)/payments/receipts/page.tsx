import type { Metadata } from "next";
import { ReceiptsScreen } from "@/features/payments/ReceiptsScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "InstaPay receipts" };

export default async function ReceiptsPage() {
  await requirePermission("payments.view");
  return <ReceiptsScreen />;
}
