import type { Metadata } from "next";
import { SchoolsScreen } from "@/features/directory/SchoolsScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Schools" };

export default async function SchoolsPage() {
  await requirePermission("schools.view");
  return <SchoolsScreen />;
}
