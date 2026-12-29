import type { Metadata } from "next";
import { FamiliesScreen } from "@/features/directory/FamiliesScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Families" };

export default async function FamiliesPage() {
  await requirePermission("families.view");
  return <FamiliesScreen />;
}
