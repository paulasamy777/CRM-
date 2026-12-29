import type { Metadata } from "next";
import { SchoolScreen } from "@/features/directory/SchoolScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "School" };

export default async function SchoolPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("schools.view");
  return <SchoolScreen id={(await params).id} />;
}
