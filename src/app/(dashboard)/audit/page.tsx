import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Audit" };

export default async function AuditPage() {
  await requirePermission("audit.view");
  return <PageHeader title="Audit" />;
}
