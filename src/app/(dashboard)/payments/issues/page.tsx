import type { Metadata } from "next";
import { IssuesScreen } from "@/features/payments/IssuesScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Payment issues" };

export default async function IssuesPage() {
  await requirePermission("payments.view");
  return <IssuesScreen />;
}
