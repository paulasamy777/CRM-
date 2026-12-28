import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Content" };

export default async function ContentPage() {
  await requirePermission("content.manage");
  return <PageHeader title="Content" />;
}
