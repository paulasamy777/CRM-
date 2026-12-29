import type { Metadata } from "next";
import { AuditScreen } from "@/features/audit/AuditScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Audit log" };

export default async function AuditPage() {
  await requirePermission("audit.view");
  return <AuditScreen />;
}
