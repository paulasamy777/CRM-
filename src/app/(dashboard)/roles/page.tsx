import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = { title: "Roles" };

export default function RolesPage() {
  return <PageHeader title="Roles" />;
}
