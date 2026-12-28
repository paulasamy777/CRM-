import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Schools" };

export default async function SchoolsPage() {
  await requirePermission("schools.view");
  return <PageHeader title="Schools" />;
}
