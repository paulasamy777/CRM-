import type { Metadata } from "next";
import { DocumentScreen } from "@/features/documents/DocumentScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "ID review" };

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("documents.review");
  const { id } = await params;
  return <DocumentScreen key={id} id={id} />;
}
