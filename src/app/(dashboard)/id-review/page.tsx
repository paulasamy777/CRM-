import type { Metadata } from "next";
import { DocumentsScreen } from "@/features/documents/DocumentsScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "ID review" };

export default async function IdReviewPage() {
  await requirePermission("documents.review");
  return <DocumentsScreen />;
}
