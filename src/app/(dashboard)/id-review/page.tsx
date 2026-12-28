import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "ID review" };

export default async function IdReviewPage() {
  await requirePermission("documents.review");
  return <PageHeader title="ID review" />;
}
