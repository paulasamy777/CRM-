import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  await requirePermission("team.manage");
  return <PageHeader title="Team" />;
}
