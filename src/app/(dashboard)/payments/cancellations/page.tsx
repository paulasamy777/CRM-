import type { Metadata } from "next";
import { CancellationsScreen } from "@/features/payments/CancellationsScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Cancellations" };

export default async function CancellationsPage() {
  await requirePermission("payments.view");
  return <CancellationsScreen />;
}
