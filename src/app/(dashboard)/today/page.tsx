import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage() {
  await requirePermission("today.view");
  return <PageHeader title="Today" />;
}
