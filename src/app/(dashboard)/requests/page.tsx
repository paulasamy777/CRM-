import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Requests" };

export default async function RequestsPage() {
  await requirePermission("requests.view");
  return <PageHeader title="Requests" />;
}
