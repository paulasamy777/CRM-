import type { Metadata } from "next";
import { FamilyScreen } from "@/features/directory/FamilyScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Family" };

export default async function FamilyPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("families.view");
  return <FamilyScreen id={(await params).id} />;
}
