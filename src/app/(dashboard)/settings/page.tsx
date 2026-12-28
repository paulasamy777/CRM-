import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requirePermission("settings.manage");
  return <PageHeader title="Settings" />;
}
