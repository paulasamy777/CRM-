import type { Metadata } from "next";
import { RolesScreen } from "@/features/roles/RolesScreen";
import { requirePermission } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Roles" };

export default async function RolesPage() {
  await requirePermission("roles.manage");
  return <RolesScreen />;
}
