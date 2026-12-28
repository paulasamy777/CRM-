import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = { title: "Families" };

export default function FamiliesPage() {
  return <PageHeader title="Families" />;
}
